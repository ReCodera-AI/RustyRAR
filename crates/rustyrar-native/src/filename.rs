use std::borrow::Cow;

use crate::rtl::display;

/// Keep the extension at the end of the painted filename. In a right-to-left
/// paragraph the neutral dot would otherwise move with the stem.
/// Only split the last path component, keeping compound suffixes such as .tar.gz.
pub fn display_filename(name: &str) -> Cow<'_, str> {
    let Some((stem, ext)) = name.rsplit_once('.') else {
        return display(name);
    };
    let is_ext = |s: &str| !s.is_empty() && s.bytes().all(|b| b.is_ascii_alphanumeric());
    if !is_ext(ext) {
        return display(name);
    }
    let mut stem = stem;
    while let Some((base, part)) = stem.rsplit_once('.') {
        if !is_ext(part) {
            break;
        }
        stem = base;
    }
    let Cow::Owned(mut painted) = display(stem) else {
        return Cow::Borrowed(name);
    };
    painted.push_str(&name[stem.len()..]);
    Cow::Owned(painted)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn filenames_keep_the_extension_after_the_shaped_stem() {
        let stem = "\u{FEE1}\u{FEFC}\u{FEB3}";
        assert_eq!(display_filename("سلام.pdf"), format!("{stem}.pdf"));
        assert_eq!(display_filename("سلام.tar.gz"), format!("{stem}.tar.gz"));
        assert!(display_filename("گزارش 123.zip").ends_with(".zip"));
        assert_eq!(display_filename("گزارش"), display("گزارش"));
        assert_eq!(
            display_filename("v1.2/سلام.txt"),
            format!("{}.txt", display("v1.2/سلام"))
        );
        assert!(matches!(
            display_filename("Łódź.zip"),
            Cow::Borrowed("Łódź.zip")
        ));
    }
}
