//! Entry names of ZIP archives that do not say which text encoding they use.
//!
//! The ZIP format knows two encodings for names: UTF-8, marked by a flag, and CP437. In practice
//! many Windows tools wrote names in the code page of the system they ran on (Big5, GBK,
//! Shift_JIS, EUC-KR, CP866) without marking them, so reading those names as CP437 gives garbage.

use chardetng::EncodingDetector;
use encoding_rs::{BIG5, EUC_KR, Encoding, GBK, IBM866, SHIFT_JIS, UTF_8};
use std::io::{Read, Seek};
use zip::ZipArchive;

use crate::RustyRarError;
use crate::model::NameEncoding;

/// Decoded names of all entries, in index order.
pub struct EntryNames {
    pub names: Vec<String>,
    /// How the names without a UTF-8 mark were read. `None` when there are no such names.
    pub encoding: Option<NameEncoding>,
}

/// Decodes the names of all entries.
///
/// Listing and extraction must agree on the names, so both take them from here.
pub fn decode_entry_names<R: Read + Seek>(
    archive: &ZipArchive<R>,
    choice: NameEncoding,
) -> Result<EntryNames, RustyRarError> {
    let mut unmarked = Vec::new();
    for i in 0..archive.len() {
        let entry = archive.by_index_data(i)?;
        if needs_utf8_name(&entry) {
            unmarked.push(entry.name_raw().to_vec());
        }
    }
    let encoding = if unmarked.is_empty() {
        None
    } else if choice != NameEncoding::Auto {
        Some(choice)
    } else {
        Some(detect_encoding(&unmarked))
    };

    let names = (0..archive.len())
        .map(|i| {
            let entry = archive.by_index_data(i)?;
            match encoding {
                Some(encoding) if needs_utf8_name(&entry) => {
                    // Without a choice, each name that is valid UTF-8 is read as such.
                    if choice == NameEncoding::Auto && encoding == NameEncoding::Cp437 {
                        return Ok(entry.name()?.into_owned());
                    }
                    Ok(decode_name(entry.name_raw(), encoding))
                }
                _ => Ok(entry.name()?.into_owned()),
            }
        })
        .collect::<Result<_, RustyRarError>>()?;
    Ok(EntryNames { names, encoding })
}

/// Whether the name is not ASCII and the archive does not say how to read it.
pub fn needs_utf8_name(entry: &zip::read::ZipFileEntry<'_>) -> bool {
    !entry.name_raw().is_ascii() && !is_marked_utf8(entry)
}

fn detect_encoding(names: &[Vec<u8>]) -> NameEncoding {
    match detect_legacy_encoding(names, system_encoding()) {
        Some(enc) if enc == BIG5 => NameEncoding::Big5,
        Some(enc) if enc == GBK => NameEncoding::Gbk,
        Some(enc) if enc == SHIFT_JIS => NameEncoding::ShiftJis,
        Some(enc) if enc == EUC_KR => NameEncoding::EucKr,
        Some(enc) if enc == IBM866 => NameEncoding::Cp866,
        _ if names.iter().all(|name| std::str::from_utf8(name).is_ok()) => NameEncoding::Utf8,
        _ => NameEncoding::Cp437,
    }
}

/// Bytes that are not valid in the encoding become U+FFFD.
fn decode_name(raw: &[u8], encoding: NameEncoding) -> String {
    let encoding = match encoding {
        NameEncoding::Auto | NameEncoding::Utf8 => UTF_8,
        NameEncoding::Big5 => BIG5,
        NameEncoding::Gbk => GBK,
        NameEncoding::ShiftJis => SHIFT_JIS,
        NameEncoding::EucKr => EUC_KR,
        NameEncoding::Cp866 => IBM866,
        NameEncoding::Big5Uao => return decode_big5_uao(raw),
        NameEncoding::Cp437 => return decode_cp437(raw),
    };
    encoding.decode_without_bom_handling(raw).0.into_owned()
}

fn decode_big5_uao(raw: &[u8]) -> String {
    /// See `big5_uao.LICENSE` for the source and the layout.
    static TABLE: &[u8; 126 * 157 * 2] = include_bytes!("big5_uao.bin");
    let mut out = String::with_capacity(raw.len());
    let mut bytes = raw.iter().copied().peekable();
    while let Some(lead) = bytes.next() {
        if lead.is_ascii() {
            out.push(lead as char);
            continue;
        }
        let trail = match bytes.peek() {
            Some(b @ 0x40..=0x7E) => Some(b - 0x40),
            Some(b @ 0xA1..=0xFE) => Some(b - 0xA1 + 63),
            _ => None,
        };
        let (0x81..=0xFE, Some(trail)) = (lead, trail) else {
            out.push(char::REPLACEMENT_CHARACTER);
            continue;
        };
        bytes.next();
        let at = (usize::from(lead - 0x81) * 157 + usize::from(trail)) * 2;
        let unit = u16::from_le_bytes([TABLE[at], TABLE[at + 1]]);
        out.push(char::from_u32(unit.into()).unwrap_or(char::REPLACEMENT_CHARACTER));
    }
    out
}

/// `encoding_rs` has no CP437, and the `zip` crate only uses it for names that are not UTF-8.
fn decode_cp437(raw: &[u8]) -> String {
    const HIGH: &str = "ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐\
                        └┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■\u{A0}";
    let high: Vec<char> = HIGH.chars().collect();
    raw.iter()
        .map(|&b| if b.is_ascii() { b as char } else { high[usize::from(b) - 128] })
        .collect()
}

/// Whether a decoded name is a folder. The `zip` crate looks at the last raw byte instead, which
/// is a backslash in Big5 and Shift_JIS names that end with a character like "功".
pub fn is_dir_name(name: &str) -> bool {
    name.ends_with(['/', '\\'])
}

/// General purpose bit 11: the name is UTF-8. The `zip` crate also sets it when it takes the name
/// from an Info-ZIP Unicode Path field.
fn is_marked_utf8(entry: &zip::read::ZipFileEntry<'_>) -> bool {
    entry.flags().as_u16() & (1 << 11) != 0
}

/// Encoding shared by all unmarked names, or `None` to keep the UTF-8 / CP437 reading.
///
/// One short name says little, so the names are judged together. `system` is the encoding old
/// tools use on this computer; it decides when there is too little text to judge.
fn detect_legacy_encoding(
    names: &[Vec<u8>],
    system: Option<&'static Encoding>,
) -> Option<&'static Encoding> {
    // Some tools write UTF-8 but do not set the flag.
    if names.iter().all(|name| std::str::from_utf8(name).is_ok()) {
        return None;
    }
    let fits = |enc: &'static Encoding| {
        names.iter().all(|name| {
            enc.decode_without_bom_handling_and_without_replacement(name)
                .is_some()
        })
    };

    let high_bytes: usize = names.iter().flatten().filter(|b| !b.is_ascii()).count();
    let system = system.filter(|enc| fits(enc));
    if high_bytes < ENOUGH_HIGH_BYTES {
        if system.is_some() && has_dense_high_bytes(names, 2, 2) {
            return system;
        }
        if !has_dense_high_bytes(names, 1, 2) {
            return None;
        }
    } else if !has_dense_high_bytes(names, 2, 3) {
        // The second bytes of katakana are ASCII, so the bytes need not be neighbours here. Two
        // such bytes also occur in Western names ("g\x82n\x82ralit\x82s"); three rarely do.
        return None;
    }

    let mut detector = EncodingDetector::new();
    for name in names {
        detector.feed(name, false);
        detector.feed(b"\n", false);
    }
    detector.feed(b"", true);
    let guess = detector.guess(None, false);

    // Only encodings that were a Windows code page and that the detector can tell from CP437.
    // For Western names it answers windows-1252, which ZIP tools did not use.
    if [BIG5, GBK, SHIFT_JIS, EUC_KR, IBM866].contains(&guess) && fits(guess) {
        return Some(guess);
    }
    // Every byte is valid in CP866, so fitting it proves nothing.
    system.filter(|enc| *enc != IBM866)
}

/// From this many non-ASCII bytes on, the names alone are enough to recognise the encoding.
const ENOUGH_HIGH_BYTES: usize = 12;

/// Whether most non-ASCII bytes are part of a run, with at most `reach` bytes from one to the next.
/// A run without direct neighbours needs `min_run` of them.
///
/// Accented letters stand alone between ASCII letters ("M\x81ller"); those names are what CP437
/// is right for. CJK and Cyrillic names have the bytes side by side, or every second byte when
/// the second half of a double-byte character is ASCII.
fn has_dense_high_bytes(names: &[Vec<u8>], reach: usize, min_run: usize) -> bool {
    let (mut dense, mut total) = (0usize, 0usize);
    for name in names {
        let at: Vec<usize> = (0..name.len()).filter(|&i| !name[i].is_ascii()).collect();
        for run in at.chunk_by(|a, b| b - a <= reach) {
            total += run.len();
            if run.len() >= min_run || run.windows(2).any(|pair| pair[1] - pair[0] == 1) {
                dense += run.len();
            }
        }
    }
    dense * 2 > total
}

/// The encoding that tools without Unicode support use on this computer, if it is one we detect.
#[cfg(windows)]
fn system_encoding() -> Option<&'static Encoding> {
    // SAFETY: GetOEMCP takes no arguments and only reads a system setting.
    let oem = unsafe { windows_sys::Win32::Globalization::GetOEMCP() };
    encoding_for_code_page(oem, locale_code_page)
}

/// `oem` is the code page that programs get. With the Windows option "Use Unicode UTF-8 for
/// worldwide language support" that is UTF-8, which says nothing about old names, so the code
/// page of the system locale is used instead.
#[cfg(windows)]
fn encoding_for_code_page(
    oem: u32,
    locale: impl FnOnce() -> Option<u32>,
) -> Option<&'static Encoding> {
    use windows_sys::Win32::Globalization::CP_UTF8;
    let code_page = if oem == CP_UTF8 { locale()? } else { oem };
    match code_page {
        950 => Some(BIG5),
        936 => Some(GBK),
        932 => Some(SHIFT_JIS),
        949 => Some(EUC_KR),
        866 => Some(IBM866),
        _ => None,
    }
}

/// OEM code page of the system locale. The UTF-8 option does not change it.
#[cfg(windows)]
fn locale_code_page() -> Option<u32> {
    use windows_sys::Win32::Globalization::{
        GetLocaleInfoEx, LOCALE_IDEFAULTCODEPAGE, LOCALE_NAME_SYSTEM_DEFAULT, LOCALE_RETURN_NUMBER,
    };
    let mut code_page = 0u32;
    // SAFETY: with LOCALE_RETURN_NUMBER the call writes one u32, whose size is given in UTF-16
    // units, and the name is a constant that ends in a null.
    let written = unsafe {
        GetLocaleInfoEx(
            LOCALE_NAME_SYSTEM_DEFAULT,
            LOCALE_IDEFAULTCODEPAGE | LOCALE_RETURN_NUMBER,
            (&raw mut code_page).cast(),
            (size_of::<u32>() / size_of::<u16>()) as i32,
        )
    };
    (written != 0).then_some(code_page)
}

/// The encoding that Windows tools use for the language of this system, if it is one we detect.
#[cfg(not(windows))]
fn system_encoding() -> Option<&'static Encoding> {
    ["LC_ALL", "LC_CTYPE", "LANG"]
        .iter()
        .find_map(|key| std::env::var(key).ok().filter(|value| !value.is_empty()))
        .and_then(|locale| encoding_for_locale(&locale))
}

#[cfg(any(test, not(windows)))]
fn encoding_for_locale(locale: &str) -> Option<&'static Encoding> {
    if ["zh_TW", "zh_HK", "zh_MO"]
        .iter()
        .any(|traditional| locale.starts_with(traditional))
    {
        return Some(BIG5);
    }
    match locale.split(['_', '.', '@']).next()? {
        "zh" => Some(GBK),
        "ja" => Some(SHIFT_JIS),
        "ko" => Some(EUC_KR),
        "ru" | "uk" | "be" => Some(IBM866),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn unicode_at_on_names_need_the_manual_choice() {
        // "会議録", "桜" and "気" in Big5-UAO; "日本" is plain Big5.
        for (raw, name) in UAO_NAMES {
            assert_eq!(decode_name(raw, NameEncoding::Big5Uao), *name);
            assert_ne!(decode_name(raw, NameEncoding::Big5), *name);
        }
        assert_eq!(decode_name(b"\xA4\xE9\xA5\xBB.txt", NameEncoding::Big5Uao), "日本.txt");
        // A cut character and bytes outside the table.
        assert_eq!(decode_name(b"a\xA4", NameEncoding::Big5Uao), "a\u{FFFD}");
        assert_eq!(decode_name(b"\x80\xFF.txt", NameEncoding::Big5Uao), "\u{FFFD}\u{FFFD}.txt");
    }

    const UAO_NAMES: &[(&[u8], &str)] = &[
        (b"\x85\xD1\xC4\xB3\x93\xF7.txt", "会議録.txt"),
        (b"\x92Q\xC7U\x92n\xAB\xF9\xC7H.txt", "桜の気持ち.txt"),
        (b"\x8A\xE9\xCA^\x84\xF2\x86I.txt", "简体测试.txt"),
    ];

    #[test]
    fn cp437_can_be_chosen_for_names_that_are_valid_utf8() {
        assert_eq!(decode_name(b"M\x81ller", NameEncoding::Cp437), "Müller");
        assert_eq!(decode_name(b"\xC3\xA9\xFF", NameEncoding::Cp437), "├⌐\u{A0}");
    }

    fn detect(
        encoding: &'static Encoding,
        names: &[&str],
        system: Option<&'static Encoding>,
    ) -> Option<&'static Encoding> {
        let raw: Vec<Vec<u8>> = names
            .iter()
            .map(|name| encoding.encode(name).0.into_owned())
            .collect();
        detect_legacy_encoding(&raw, system)
    }

    #[test]
    fn recognises_each_encoding_without_help_from_the_system() {
        let cases: [(&'static Encoding, &[&str]); 5] = [
            (BIG5, &["會議紀錄.docx", "報價單.xlsx", "使用說明.txt"]),
            (GBK, &["会议纪要.docx", "报价单.xlsx", "使用说明.txt"]),
            (
                SHIFT_JIS,
                &["会議録.docx", "はじめに.txt", "新しいフォルダー/"],
            ),
            (EUC_KR, &["회의록.docx", "견적서.xlsx", "사용설명서.txt"]),
            (IBM866, &["документ.docx", "приложение.txt", "отчёт.pdf"]),
        ];
        for (encoding, names) in cases {
            assert_eq!(detect(encoding, names, None), Some(encoding));
            // Enough text: a system with another code page does not change the answer.
            assert_eq!(detect(encoding, names, Some(BIG5)), Some(encoding));
            assert_eq!(detect(encoding, names, Some(SHIFT_JIS)), Some(encoding));
        }
    }

    #[test]
    fn short_names_use_the_encoding_of_the_system() {
        // In "許功蓋" the second byte of every character is a backslash.
        for name in ["許功蓋.txt", "台灣.txt", "測試.pdf"] {
            assert_eq!(detect(BIG5, &[name], Some(BIG5)), Some(BIG5), "{name}");
        }
        assert_eq!(
            detect(SHIFT_JIS, &["予算.txt"], Some(SHIFT_JIS)),
            Some(SHIFT_JIS)
        );
    }

    #[test]
    fn long_names_with_ascii_second_bytes_are_recognised() {
        // The second byte of every character is ASCII, so no two high bytes are neighbours.
        for count in [11, 12, 30] {
            let name = "許".repeat(count) + ".txt";
            assert_eq!(detect(BIG5, &[&name], Some(BIG5)), Some(BIG5), "{count}");
        }
        for system in [None, Some(SHIFT_JIS), Some(BIG5)] {
            let names = ["インストールマニュアル.pdf"];
            assert_eq!(detect(SHIFT_JIS, &names, system), Some(SHIFT_JIS));
        }
    }

    #[test]
    fn many_western_names_are_left_alone() {
        // "généralités1.txt" and so on in CP437: 12 high bytes, some of them two apart.
        let names: Vec<Vec<u8>> = (1..=4)
            .map(|i| [&b"g\x82n\x82ralit\x82s"[..], format!("{i}.txt").as_bytes()].concat())
            .collect();
        for system in [None, Some(BIG5), Some(GBK), Some(SHIFT_JIS), Some(EUC_KR)] {
            assert_eq!(detect_legacy_encoding(&names, system), None);
        }
    }

    #[test]
    fn locale_gives_the_windows_encoding_of_the_language() {
        assert_eq!(encoding_for_locale("zh_TW.UTF-8"), Some(BIG5));
        assert_eq!(encoding_for_locale("zh_CN.UTF-8"), Some(GBK));
        assert_eq!(encoding_for_locale("ja_JP"), Some(SHIFT_JIS));
        assert_eq!(encoding_for_locale("de_DE.UTF-8"), None);
        assert_eq!(encoding_for_locale("C"), None);
    }

    #[test]
    #[cfg(windows)]
    fn utf8_code_page_falls_back_to_the_locale() {
        assert_eq!(encoding_for_code_page(65001, || Some(950)), Some(BIG5));
        assert_eq!(encoding_for_code_page(65001, || Some(932)), Some(SHIFT_JIS));
        assert_eq!(encoding_for_code_page(65001, || Some(437)), None);
        assert_eq!(encoding_for_code_page(65001, || None), None);
        // Any other code page is the answer itself.
        assert_eq!(encoding_for_code_page(950, || Some(932)), Some(BIG5));
        assert_eq!(encoding_for_code_page(437, || Some(950)), None);
    }

    #[test]
    #[cfg(windows)]
    fn the_locale_and_the_code_page_agree() {
        assert!(locale_code_page().is_some());
        // SAFETY: as in system_encoding.
        if unsafe { windows_sys::Win32::Globalization::GetOEMCP() } != 65001 {
            let from_locale = encoding_for_code_page(65001, locale_code_page);
            assert_eq!(from_locale, system_encoding());
        }
    }

    #[test]
    fn western_and_utf8_names_are_left_alone() {
        // "Müller", "façade" and "Zürich" in CP437.
        let western: Vec<Vec<u8>> = [&b"M\x81ller.txt"[..], b"fa\x87ade.jpg", b"Z\x81rich.pdf"]
            .map(<[u8]>::to_vec)
            .to_vec();
        let utf8 = vec!["中文檔名.txt".as_bytes().to_vec()];
        for system in [None, Some(BIG5), Some(SHIFT_JIS)] {
            assert_eq!(detect_legacy_encoding(&western, system), None);
            assert_eq!(detect_legacy_encoding(&western[..1], system), None);
            assert_eq!(detect_legacy_encoding(&utf8, system), None);
        }
    }
}
