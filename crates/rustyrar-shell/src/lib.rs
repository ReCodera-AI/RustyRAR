#![cfg(windows)]

use rustyrar_core::archive_folder_stem;

#[allow(dead_code)]
#[path = "../../rustyrar-native/src/i18n.rs"]
mod i18n;
use i18n::Language;

use std::ffi::c_void;
use std::path::Path;
use std::ptr::null_mut;
use std::sync::atomic::{AtomicU32, Ordering};

type HResult = i32;
type Ptr = *mut c_void;
const OK: HResult = 0;
const NO_INTERFACE: HResult = 0x80004002u32 as i32;
const INVALID: HResult = 0x80070057u32 as i32;
const CLASS_UNAVAILABLE: HResult = 0x80040111u32 as i32;
const FAIL: HResult = 0x80004005u32 as i32;

#[repr(C)]
#[derive(Clone, Copy, PartialEq, Eq)]
pub struct Guid {
    a: u32,
    b: u16,
    c: u16,
    d: [u8; 8],
}
const CLSID: Guid = Guid {
    a: 0xc805bce1,
    b: 0x7a91,
    c: 0x4f84,
    d: [0x91, 0x31, 0x6b, 0xb6, 0x67, 0x80, 0x8f, 0x42],
};
// The classic cascade already supplies its own parent. Only the packaged
// Windows 11 verb enumerates children.
const ROOT: Guid = Guid {
    a: 0xc805bce2,
    ..CLSID
};
const ENUM: Guid = Guid {
    a: 0xa88826f8,
    b: 0x186f,
    c: 0x4987,
    d: [0xaa, 0xde, 0xea, 0x0c, 0xef, 0x8f, 0xbf, 0xe8],
};
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
enum Action {
    Folder,
    Root,
    Open,
    Choose,
    Here,
}
const CHILDREN: [Action; 4] = [Action::Open, Action::Choose, Action::Folder, Action::Here];

const UNKNOWN: Guid = Guid {
    a: 0,
    b: 0,
    c: 0,
    d: [0xc0, 0, 0, 0, 0, 0, 0, 0x46],
};
const FACTORY: Guid = Guid { a: 1, ..UNKNOWN };
const EXPLORER: Guid = Guid {
    a: 0xa08ce4d0,
    b: 0xfa25,
    c: 0x44ab,
    d: [0xb5, 0x7c, 0xc7, 0xb1, 0xc3, 0x23, 0xe0, 0xb9],
};

#[link(name = "ole32")]
unsafe extern "system" {
    fn CoTaskMemAlloc(size: usize) -> Ptr;
    fn CoTaskMemFree(p: Ptr);
}
#[link(name = "kernel32")]
unsafe extern "system" {
    fn GetModuleHandleExW(flags: u32, name: *const u16, module: *mut Ptr) -> i32;
    fn GetModuleFileNameW(module: Ptr, name: *mut u16, size: u32) -> u32;

}
#[link(name = "advapi32")]
unsafe extern "system" {
    fn RegGetValueW(
        key: Ptr,
        subkey: *const u16,
        value: *const u16,
        flags: u32,
        kind: *mut u32,
        data: Ptr,
        size: *mut u32,
    ) -> i32;
}

fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(Some(0)).collect()
}

unsafe fn copy_string(s: &str, out: *mut *mut u16) -> HResult {
    if out.is_null() {
        return INVALID;
    }
    let v = wide(s);
    let p = unsafe { CoTaskMemAlloc(v.len() * 2) } as *mut u16;
    if p.is_null() {
        return 0x8007000eu32 as i32;
    }
    unsafe {
        std::ptr::copy_nonoverlapping(v.as_ptr(), p, v.len());
        *out = p;
    }
    OK
}

fn language() -> Language {
    let key = wide(r"Software\RustyRAR");
    let value = wide("MenuLanguage");
    let mut buf = [0u16; 32];
    let mut size = (buf.len() * 2) as u32;
    // HKEY_CURRENT_USER, RRF_RT_REG_SZ
    let result = unsafe {
        RegGetValueW(
            0x80000001u32 as i32 as isize as Ptr,
            key.as_ptr(),
            value.as_ptr(),
            2,
            null_mut(),
            buf.as_mut_ptr().cast(),
            &mut size,
        )
    };
    if result == 0 {
        let end = buf.iter().position(|x| *x == 0).unwrap_or(buf.len());
        return Language::from_code(&String::from_utf16_lossy(&buf[..end])).unwrap_or(Language::En);
    }
    Language::detect()
}
#[repr(C)]
struct UnknownVtbl {
    query: unsafe extern "system" fn(Ptr, *const Guid, *mut Ptr) -> HResult,
    add: unsafe extern "system" fn(Ptr) -> u32,
    release: unsafe extern "system" fn(Ptr) -> u32,
}
#[repr(C)]
struct ArrayVtbl {
    unknown: UnknownVtbl,
    bind: usize,
    property: usize,
    description: usize,
    attributes: usize,
    count: unsafe extern "system" fn(Ptr, *mut u32) -> HResult,
    item: unsafe extern "system" fn(Ptr, u32, *mut Ptr) -> HResult,
}
#[repr(C)]
struct ItemVtbl {
    unknown: UnknownVtbl,
    bind: usize,
    parent: usize,
    display: unsafe extern "system" fn(Ptr, u32, *mut *mut u16) -> HResult,
}
unsafe fn item_path(array: Ptr, index: u32) -> Option<String> {
    if array.is_null() {
        return None;
    }
    let vt = unsafe { &**(array as *const *const ArrayVtbl) };
    let mut item = null_mut();
    if unsafe { (vt.item)(array, index, &mut item) } < 0 || item.is_null() {
        return None;
    }
    let it = unsafe { &**(item as *const *const ItemVtbl) };
    let mut name = null_mut();
    let hr = unsafe { (it.display)(item, 0x80058000, &mut name) };
    let result = if hr >= 0 && !name.is_null() {
        let mut len = 0;
        unsafe {
            while *name.add(len) != 0 {
                len += 1;
            }
        }
        let s = unsafe { String::from_utf16_lossy(std::slice::from_raw_parts(name, len)) };
        unsafe {
            CoTaskMemFree(name.cast());
        }
        Some(s)
    } else {
        None
    };
    unsafe {
        (it.unknown.release)(item);
    }
    result
}
unsafe fn count(array: Ptr) -> u32 {
    if array.is_null() {
        return 0;
    }
    let vt = unsafe { &**(array as *const *const ArrayVtbl) };
    let mut n = 0;
    if unsafe { (vt.count)(array, &mut n) } < 0 {
        0
    } else {
        n
    }
}

#[repr(C)]
struct CommandVtbl {
    unknown: UnknownVtbl,
    title: unsafe extern "system" fn(Ptr, Ptr, *mut *mut u16) -> HResult,
    icon: unsafe extern "system" fn(Ptr, Ptr, *mut *mut u16) -> HResult,
    tooltip: unsafe extern "system" fn(Ptr, Ptr, *mut *mut u16) -> HResult,
    canonical: unsafe extern "system" fn(Ptr, *mut Guid) -> HResult,
    state: unsafe extern "system" fn(Ptr, Ptr, i32, *mut u32) -> HResult,
    invoke: unsafe extern "system" fn(Ptr, Ptr, Ptr) -> HResult,
    flags: unsafe extern "system" fn(Ptr, *mut u32) -> HResult,
    sub: unsafe extern "system" fn(Ptr, *mut Ptr) -> HResult,
}
#[repr(C)]
struct FactoryVtbl {
    unknown: UnknownVtbl,
    create: unsafe extern "system" fn(Ptr, Ptr, *const Guid, *mut Ptr) -> HResult,
    lock: unsafe extern "system" fn(Ptr, i32) -> HResult,
}
#[repr(C)]
struct Object {
    vt: *const c_void,
    refs: AtomicU32,
    iid: Guid,
    action: Action,
    cursor: AtomicU32,
}
static LIVE: AtomicU32 = AtomicU32::new(0);
static LOCKS: AtomicU32 = AtomicU32::new(0);

unsafe extern "system" fn add(p: Ptr) -> u32 {
    unsafe { (*(p as *const Object)).refs.fetch_add(1, Ordering::Relaxed) + 1 }
}
unsafe extern "system" fn release(p: Ptr) -> u32 {
    let n = unsafe { (*(p as *const Object)).refs.fetch_sub(1, Ordering::AcqRel) - 1 };
    if n == 0 {
        unsafe {
            drop(Box::from_raw(p as *mut Object));
        }
        LIVE.fetch_sub(1, Ordering::AcqRel);
    }
    n
}
unsafe extern "system" fn query(p: Ptr, iid: *const Guid, out: *mut Ptr) -> HResult {
    if iid.is_null() || out.is_null() {
        return INVALID;
    }
    unsafe {
        *out = null_mut();
    }
    let expected = unsafe { (*(p as *const Object)).iid };
    if unsafe { *iid } == UNKNOWN || unsafe { *iid } == expected {
        unsafe {
            *out = p;
            add(p);
        }
        OK
    } else {
        NO_INTERFACE
    }
}
fn object(iid: Guid, action: Action) -> Ptr {
    let vt = if iid == ENUM {
        &ENUM_VT as *const _ as *const c_void
    } else if iid == FACTORY {
        &FACTORY_VT as *const _ as *const c_void
    } else {
        &COMMAND_VT as *const _ as *const c_void
    };
    LIVE.fetch_add(1, Ordering::AcqRel);
    Box::into_raw(Box::new(Object {
        vt,
        refs: AtomicU32::new(1),
        iid,
        action,
        cursor: AtomicU32::new(0),
    }))
    .cast()
}
unsafe extern "system" fn create(
    this: Ptr,
    outer: Ptr,
    iid: *const Guid,
    out: *mut Ptr,
) -> HResult {
    if !outer.is_null() {
        return NO_INTERFACE;
    }
    let p = object(EXPLORER, unsafe { (*(this as *const Object)).action });
    let hr = unsafe { query(p, iid, out) };
    unsafe {
        release(p);
    }
    hr
}
unsafe extern "system" fn lock(_: Ptr, yes: i32) -> HResult {
    if yes != 0 {
        LOCKS.fetch_add(1, Ordering::Relaxed);
    } else {
        let _ = LOCKS.try_update(Ordering::Relaxed, Ordering::Relaxed, |n| n.checked_sub(1));
    }
    OK
}
unsafe extern "system" fn title(this: Ptr, array: Ptr, out: *mut *mut u16) -> HResult {
    let lang = language();
    let label = match unsafe { (*(this as *const Object)).action } {
        Action::Root => Some("RustyRAR"),
        Action::Open => Some(i18n::tr(lang, "Open with RustyRAR")),
        Action::Choose => Some(i18n::tr(lang, "Extract To...")),
        Action::Here => Some(i18n::tr(lang, "Extract Here")),
        Action::Folder => None,
    };
    if let Some(label) = label {
        return unsafe { copy_string(label, out) };
    }
    let stem = if unsafe { count(array) } == 1 {
        unsafe { item_path(array, 0) }.map(|p| archive_folder_stem(Path::new(&p)))
    } else {
        None
    };
    let s = format_title(lang, stem);
    unsafe { copy_string(&s, out) }
}

fn format_title(lang: Language, stem: Option<String>) -> String {
    match stem {
        Some(name) => i18n::trf(lang, "Extract to {}", &[&format!("\"{name}\\\"")]),
        None => match lang {
            Language::ZhHant => "解壓縮到同名資料夾".into(),
            Language::ZhHans => "解压到同名文件夹".into(),
            Language::En => "Extract to named folder".into(),
            _ => i18n::tr(lang, "Extract to Folder").into(),
        },
    }
}
unsafe extern "system" fn icon(_: Ptr, _: Ptr, out: *mut *mut u16) -> HResult {
    let Some(exe) = executable() else { return FAIL };
    unsafe { copy_string(&format!("{},0", exe.display()), out) }
}
unsafe extern "system" fn no_string(_: Ptr, _: Ptr, out: *mut *mut u16) -> HResult {
    if out.is_null() {
        return INVALID;
    }
    unsafe {
        *out = null_mut();
    }
    0x80004001u32 as i32
}
unsafe extern "system" fn canonical(this: Ptr, out: *mut Guid) -> HResult {
    if out.is_null() {
        return INVALID;
    }
    unsafe {
        *out = Guid {
            a: CLSID.a + (*(this as *const Object)).action as u32,
            ..CLSID
        };
    }
    OK
}
unsafe extern "system" fn state(_: Ptr, _: Ptr, _: i32, out: *mut u32) -> HResult {
    if out.is_null() {
        return INVALID;
    }
    unsafe {
        *out = 0;
    }
    OK
}
fn executable() -> Option<std::path::PathBuf> {
    let mut module = null_mut();
    let mut buf = vec![0u16; 32768];
    unsafe {
        if GetModuleHandleExW(6, title as *const () as *const u16, &mut module) == 0 {
            return None;
        }
        let n = GetModuleFileNameW(module, buf.as_mut_ptr(), buf.len() as u32) as usize;
        if n == 0 || n >= buf.len() {
            return None;
        }
        Some(
            std::path::PathBuf::from(String::from_utf16_lossy(&buf[..n]))
                .with_file_name("rustyrar-desktop.exe"),
        )
    }
}
unsafe extern "system" fn invoke(this: Ptr, array: Ptr, _: Ptr) -> HResult {
    let Some(exe) = executable() else {
        return FAIL;
    };
    let n = unsafe { count(array) };
    if n == 0 {
        return FAIL;
    }
    for i in 0..n {
        let Some(path) = (unsafe { item_path(array, i) }) else {
            return FAIL;
        };
        let mut cmd = std::process::Command::new(&exe);
        match unsafe { (*(this as *const Object)).action } {
            Action::Open => {}
            Action::Choose => {
                cmd.arg("--choose-extract-folder");
            }
            Action::Here => {
                cmd.args(["extract", "--here"]);
            }
            Action::Folder => {
                cmd.args(["extract", "--to-folder"]);
            }
            Action::Root => return 0x80004001u32 as i32,
        }
        if cmd.arg(path).spawn().is_err() {
            return FAIL;
        }
    }
    OK
}
unsafe extern "system" fn flags(this: Ptr, out: *mut u32) -> HResult {
    if out.is_null() {
        return INVALID;
    }
    // ECF_HASSUBCOMMANDS
    unsafe {
        *out = u32::from((*(this as *const Object)).action == Action::Root);
    }
    OK
}
unsafe extern "system" fn sub(this: Ptr, out: *mut Ptr) -> HResult {
    if out.is_null() {
        return INVALID;
    }
    unsafe {
        *out = null_mut();
    }
    if unsafe { (*(this as *const Object)).action } != Action::Root {
        return 0x80004001u32 as i32;
    }
    unsafe {
        *out = object(ENUM, Action::Root);
    }
    OK
}

// IEnumExplorerCommand. Each enumeration owns its position and returns
// one independently reference-counted IExplorerCommand per item.
#[repr(C)]
struct EnumVtbl {
    unknown: UnknownVtbl,
    next: unsafe extern "system" fn(Ptr, u32, *mut Ptr, *mut u32) -> HResult,
    skip: unsafe extern "system" fn(Ptr, u32) -> HResult,
    reset: unsafe extern "system" fn(Ptr) -> HResult,
    clone_enum: unsafe extern "system" fn(Ptr, *mut Ptr) -> HResult,
}
unsafe extern "system" fn next(this: Ptr, n: u32, out: *mut Ptr, fetched: *mut u32) -> HResult {
    if out.is_null() || (n != 1 && fetched.is_null()) {
        return INVALID;
    }
    let cursor = unsafe { &(*(this as *const Object)).cursor };
    let start = cursor.load(Ordering::Relaxed) as usize;
    let mut read = 0;
    for &action in CHILDREN.iter().skip(start).take(n as usize) {
        unsafe {
            *out.add(read) = object(EXPLORER, action);
        }
        read += 1;
    }
    cursor.store((start + read) as u32, Ordering::Relaxed);
    if !fetched.is_null() {
        unsafe {
            *fetched = read as u32;
        }
    }
    i32::from(read < n as usize)
}
unsafe extern "system" fn skip(this: Ptr, n: u32) -> HResult {
    let cursor = unsafe { &(*(this as *const Object)).cursor };
    let end = cursor.load(Ordering::Relaxed).saturating_add(n);
    cursor.store(end.min(CHILDREN.len() as u32), Ordering::Relaxed);
    i32::from(end > CHILDREN.len() as u32)
}
unsafe extern "system" fn reset(this: Ptr) -> HResult {
    unsafe {
        (*(this as *const Object))
            .cursor
            .store(0, Ordering::Relaxed);
    }
    OK
}
unsafe extern "system" fn clone_enum(this: Ptr, out: *mut Ptr) -> HResult {
    if out.is_null() {
        return INVALID;
    }
    unsafe {
        let pos = (*(this as *const Object)).cursor.load(Ordering::Relaxed);
        *out = object(ENUM, Action::Root);
        (*(*out as *const Object))
            .cursor
            .store(pos, Ordering::Relaxed);
    }
    OK
}
static ENUM_VT: EnumVtbl = EnumVtbl {
    unknown: BASE,
    next,
    skip,
    reset,
    clone_enum,
};
const BASE: UnknownVtbl = UnknownVtbl {
    query,
    add,
    release,
};
static FACTORY_VT: FactoryVtbl = FactoryVtbl {
    unknown: BASE,
    create,
    lock,
};
static COMMAND_VT: CommandVtbl = CommandVtbl {
    unknown: BASE,
    title,
    icon,
    tooltip: no_string,
    canonical,
    state,
    invoke,
    flags,
    sub,
};

#[unsafe(no_mangle)]
pub unsafe extern "system" fn DllGetClassObject(
    clsid: *const Guid,
    iid: *const Guid,
    out: *mut Ptr,
) -> HResult {
    if clsid.is_null() || out.is_null() {
        return INVALID;
    }
    unsafe {
        *out = null_mut();
    }
    let id = unsafe { *clsid };
    if id != CLSID && id != ROOT {
        return CLASS_UNAVAILABLE;
    }
    let p = object(
        FACTORY,
        if id == ROOT {
            Action::Root
        } else {
            Action::Folder
        },
    );
    let hr = unsafe { query(p, iid, out) };
    unsafe {
        release(p);
    }
    hr
}
#[unsafe(no_mangle)]
pub extern "system" fn DllCanUnloadNow() -> HResult {
    if LIVE.load(Ordering::Acquire) == 0 && LOCKS.load(Ordering::Acquire) == 0 {
        OK
    } else {
        1
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn all_languages_include_the_folder_once() {
        for lang in Language::ALL {
            let title = format_title(lang, Some(archive_folder_stem(Path::new("公演.v2.7z.001"))));
            assert_eq!(
                title.matches("\"公演.v2\\\"").count(),
                1,
                "{lang:?}: {title}"
            );
            assert!(!title.contains("{}"));
        }
    }

    #[test]
    fn titles_include_the_destination_folder() {
        let name = archive_folder_stem(Path::new("公演.zip"));
        assert_eq!(
            format_title(Language::ZhHant, Some(name.clone())),
            "解壓縮到 \"公演\\\""
        );
        assert_eq!(
            format_title(Language::ZhHans, Some(name)),
            "解压到 \"公演\\\""
        );
        assert_eq!(format_title(Language::ZhHant, None), "解壓縮到同名資料夾");
    }

    #[test]
    fn class_factory_creates_and_releases_command() {
        unsafe {
            let mut factory = null_mut();
            assert_eq!(DllGetClassObject(&CLSID, &FACTORY, &mut factory), OK);
            let vt = &**(factory as *const *const FactoryVtbl);
            let mut command = null_mut();
            assert_eq!(
                (vt.create)(factory, null_mut(), &EXPLORER, &mut command),
                OK
            );
            let cmd = &**(command as *const *const CommandVtbl);
            assert_eq!((cmd.unknown.release)(command), 0);
            assert_eq!((vt.unknown.release)(factory), 0);
            assert_eq!(DllGetClassObject(&ROOT, &FACTORY, &mut factory), OK);
            assert_eq!(
                (vt.create)(factory, null_mut(), &EXPLORER, &mut command),
                OK
            );
            let mut mask = 0;
            assert_eq!((cmd.flags)(command, &mut mask), OK);
            assert_eq!(mask, 1);
            let mut iter = null_mut();
            assert_eq!((cmd.sub)(command, &mut iter), OK);
            let en = &**(iter as *const *const EnumVtbl);
            let mut items = [null_mut(); 5];
            let mut fetched = 0;
            assert_eq!((en.next)(iter, 5, items.as_mut_ptr(), &mut fetched), 1);
            assert_eq!(fetched, 4);
            for (item, action) in items.into_iter().zip(CHILDREN) {
                assert_eq!((*(item as *const Object)).action, action);
                assert_eq!((cmd.flags)(item, &mut mask), OK);
                assert_eq!(mask, 0);
                (cmd.unknown.release)(item);
            }
            (en.unknown.release)(iter);
            (cmd.unknown.release)(command);
            (vt.unknown.release)(factory);
            assert_eq!(DllCanUnloadNow(), OK);
        }
    }
}
