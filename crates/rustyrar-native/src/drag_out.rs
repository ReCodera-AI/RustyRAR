#![cfg(windows)]

//! Windows drag-out.
//!
//! `do_drag` starts a shell drag (OLE) that carries the files as CF_HDROP.
//! `copy_files` puts the same list on the clipboard, as a fallback.
//!
//! Both must run on the UI thread: OLE needs that thread's window and message loop.

use core::ffi::c_void;
use std::os::windows::ffi::OsStrExt;
use std::path::PathBuf;
use std::sync::atomic::{AtomicU32, Ordering};

type HResult = i32;
type ULong = u32;
type HGlobal = *mut c_void;

const S_OK: HResult = 0;
const E_NOINTERFACE: HResult = 0x8000_4002u32 as i32;
const E_NOTIMPL: HResult = 0x8000_4001u32 as i32;
const DV_E_FORMATETC: HResult = 0x8004_0064u32 as i32;
const E_OUTOFMEMORY: HResult = 0x8007_000Eu32 as i32;
const DRAGDROP_S_DROP: HResult = 0x0004_0100;
const DRAGDROP_S_CANCEL: HResult = 0x0004_0101;
const CF_HDROP: u16 = 15;
const TYMED_HGLOBAL: u32 = 1;
const DROPEFFECT_COPY: u32 = 1;
const DROPEFFECT_MOVE: u32 = 2;
const MK_LBUTTON: u32 = 1;
const GMEM_MOVEABLE_ZEROINIT: u32 = 0x0042;

#[repr(C)]
struct FormatEtc {
    cf_format: u16,
    ptd: *const c_void,
    dw_aspect: u32,
    lindex: i32,
    tymed: u32,
}

#[repr(C)]
union StgMediumUnion {
    h_global: HGlobal,
}

#[repr(C)]
struct StgMedium {
    tymed: u32,
    u: StgMediumUnion,
    p_unk_for_release: *mut c_void,
}

#[repr(C)]
struct DropFiles {
    p_files: u32,
    pt_x: i32,
    pt_y: i32,
    f_nc: i32,
    f_wide: i32,
}

#[repr(C)]
struct IDataObjectVtbl {
    query_interface:
        unsafe extern "system" fn(*mut c_void, *const [u8; 16], *mut *mut c_void) -> HResult,
    add_ref: unsafe extern "system" fn(*mut c_void) -> ULong,
    release: unsafe extern "system" fn(*mut c_void) -> ULong,
    get_data:
        unsafe extern "system" fn(*mut c_void, *const FormatEtc, *mut StgMedium) -> HResult,
    get_data_here:
        unsafe extern "system" fn(*mut c_void, *const FormatEtc, *mut StgMedium) -> HResult,
    query_get_data: unsafe extern "system" fn(*mut c_void, *const FormatEtc) -> HResult,
    get_canonical_format_etc:
        unsafe extern "system" fn(*mut c_void, *const FormatEtc, *mut FormatEtc) -> HResult,
    set_data:
        unsafe extern "system" fn(*mut c_void, *const FormatEtc, *const StgMedium, i32) -> HResult,
    enum_format_etc:
        unsafe extern "system" fn(*mut c_void, u32, *mut *mut c_void) -> HResult,
    d_advise: unsafe extern "system" fn(
        *mut c_void,
        *const FormatEtc,
        u32,
        *mut c_void,
        *mut u32,
    ) -> HResult,
    d_unadvise: unsafe extern "system" fn(*mut c_void, u32) -> HResult,
    enum_d_advise: unsafe extern "system" fn(*mut c_void, *mut *mut c_void) -> HResult,
}

#[repr(C)]
struct IDropSourceVtbl {
    query_interface:
        unsafe extern "system" fn(*mut c_void, *const [u8; 16], *mut *mut c_void) -> HResult,
    add_ref: unsafe extern "system" fn(*mut c_void) -> ULong,
    release: unsafe extern "system" fn(*mut c_void) -> ULong,
    query_continue_drag: unsafe extern "system" fn(*mut c_void, i32, u32) -> HResult,
    give_feedback: unsafe extern "system" fn(*mut c_void, u32) -> HResult,
}

/// Our own IDataObject. It holds one CF_HDROP block, built before the drag starts.
/// The C layout keeps the vtable pointer first, where COM looks for it.
#[repr(C)]
struct DataObject {
    #[allow(dead_code)]
    vtbl: *const IDataObjectVtbl,
    refcount: AtomicU32,
    data: Vec<u8>,
}

#[repr(C)]
struct DropSource {
    vtbl: *const IDropSourceVtbl,
    refcount: AtomicU32,
}

const IID_IUNKNOWN: [u8; 16] = [
    0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0xc0, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x46,
];
const IID_IDATAOBJECT: [u8; 16] = [
    0x0e, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0xc0, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x46,
];
const IID_IDROPSOURCE: [u8; 16] = [
    0x21, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0xc0, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x46,
];

fn query_continue_result(escape_pressed: bool, left_button_down: bool) -> HResult {
    if escape_pressed {
        DRAGDROP_S_CANCEL
    } else if !left_button_down {
        DRAGDROP_S_DROP
    } else {
        S_OK
    }
}

// IDataObject

unsafe extern "system" fn data_query_interface(
    this: *mut c_void,
    riid: *const [u8; 16],
    ppv: *mut *mut c_void,
) -> HResult {
    if this.is_null() || riid.is_null() || ppv.is_null() {
        return E_NOINTERFACE;
    }
    // SAFETY: COM gives valid pointers for the length of this call.
    let requested = unsafe { &*riid };
    if requested != &IID_IUNKNOWN && requested != &IID_IDATAOBJECT {
        unsafe { *ppv = std::ptr::null_mut() };
        return E_NOINTERFACE;
    }
    unsafe {
        *ppv = this;
        data_add_ref(this);
    }
    S_OK
}

unsafe extern "system" fn data_add_ref(this: *mut c_void) -> ULong {
    if this.is_null() {
        return 0;
    }
    // SAFETY: `this` is a live DataObject pointer.
    let object = unsafe { &*(this.cast::<DataObject>()) };
    object.refcount.fetch_add(1, Ordering::Relaxed) + 1
}

unsafe extern "system" fn data_release(this: *mut c_void) -> ULong {
    if this.is_null() {
        return 0;
    }
    // SAFETY: `this` is a live DataObject pointer.
    let object = unsafe { &*(this.cast::<DataObject>()) };
    let refs = object.refcount.fetch_sub(1, Ordering::Release) - 1;
    if refs == 0 {
        std::sync::atomic::fence(Ordering::Acquire);
        // SAFETY: the last reference owns the Box made in `do_drag`.
        unsafe { drop(Box::from_raw(this.cast::<DataObject>())) };
    }
    refs
}

unsafe extern "system" fn data_get_data(
    this: *mut c_void,
    format: *const FormatEtc,
    medium: *mut StgMedium,
) -> HResult {
    if this.is_null() || format.is_null() || medium.is_null() {
        return DV_E_FORMATETC;
    }
    // SAFETY: COM gives valid pointers, and `this` is a live DataObject.
    let wanted = unsafe { &*format };
    if wanted.cf_format != CF_HDROP || wanted.tymed != TYMED_HGLOBAL {
        return DV_E_FORMATETC;
    }
    let object = unsafe { &*(this.cast::<DataObject>()) };
    let hglobal = hglobal_from_bytes(&object.data);
    if hglobal.is_null() {
        return E_OUTOFMEMORY;
    }
    // SAFETY: the caller gives writable space for one STGMEDIUM.
    unsafe {
        medium.write(StgMedium {
            tymed: TYMED_HGLOBAL,
            u: StgMediumUnion { h_global: hglobal },
            p_unk_for_release: std::ptr::null_mut(),
        });
    }
    S_OK
}

unsafe extern "system" fn data_get_data_here(
    _this: *mut c_void,
    _format: *const FormatEtc,
    _medium: *mut StgMedium,
) -> HResult {
    E_NOTIMPL
}

unsafe extern "system" fn data_query_get_data(
    _this: *mut c_void,
    format: *const FormatEtc,
) -> HResult {
    if format.is_null() {
        return DV_E_FORMATETC;
    }
    // SAFETY: checked above.
    let wanted = unsafe { &*format };
    if wanted.cf_format == CF_HDROP && wanted.tymed == TYMED_HGLOBAL {
        S_OK
    } else {
        DV_E_FORMATETC
    }
}

unsafe extern "system" fn data_get_canonical_format_etc(
    _this: *mut c_void,
    _format: *const FormatEtc,
    _out: *mut FormatEtc,
) -> HResult {
    E_NOTIMPL
}

unsafe extern "system" fn data_set_data(
    _this: *mut c_void,
    _format: *const FormatEtc,
    _medium: *const StgMedium,
    _release: i32,
) -> HResult {
    E_NOTIMPL
}

unsafe extern "system" fn data_enum_format_etc(
    _this: *mut c_void,
    _direction: u32,
    out: *mut *mut c_void,
) -> HResult {
    if !out.is_null() {
        // SAFETY: checked above.
        unsafe { *out = std::ptr::null_mut() };
    }
    E_NOTIMPL
}

unsafe extern "system" fn data_advise(
    _this: *mut c_void,
    _format: *const FormatEtc,
    _flags: u32,
    _sink: *mut c_void,
    _connection: *mut u32,
) -> HResult {
    E_NOTIMPL
}

unsafe extern "system" fn data_unadvise(_this: *mut c_void, _connection: u32) -> HResult {
    E_NOTIMPL
}

unsafe extern "system" fn data_enum_advise(
    _this: *mut c_void,
    out: *mut *mut c_void,
) -> HResult {
    if !out.is_null() {
        // SAFETY: checked above.
        unsafe { *out = std::ptr::null_mut() };
    }
    E_NOTIMPL
}

static DATA_VTABLE: IDataObjectVtbl = IDataObjectVtbl {
    query_interface: data_query_interface,
    add_ref: data_add_ref,
    release: data_release,
    get_data: data_get_data,
    get_data_here: data_get_data_here,
    query_get_data: data_query_get_data,
    get_canonical_format_etc: data_get_canonical_format_etc,
    set_data: data_set_data,
    enum_format_etc: data_enum_format_etc,
    d_advise: data_advise,
    d_unadvise: data_unadvise,
    enum_d_advise: data_enum_advise,
};

// IDropSource

unsafe extern "system" fn drop_source_query_interface(
    this: *mut c_void,
    riid: *const [u8; 16],
    ppv: *mut *mut c_void,
) -> HResult {
    if this.is_null() || riid.is_null() || ppv.is_null() {
        return E_NOINTERFACE;
    }
    // SAFETY: COM supplies valid pointers for the lifetime of this callback.
    let requested = unsafe { &*riid };
    if requested != &IID_IUNKNOWN && requested != &IID_IDROPSOURCE {
        unsafe { *ppv = std::ptr::null_mut() };
        return E_NOINTERFACE;
    }
    unsafe {
        *ppv = this;
        drop_source_add_ref(this);
    }
    S_OK
}

unsafe extern "system" fn drop_source_add_ref(this: *mut c_void) -> ULong {
    if this.is_null() {
        return 0;
    }
    let source = this.cast::<DropSource>();
    // SAFETY: `this` is a live DropSource COM interface pointer.
    unsafe { (*source).refcount.fetch_add(1, Ordering::Relaxed) + 1 }
}

unsafe extern "system" fn drop_source_release(this: *mut c_void) -> ULong {
    if this.is_null() {
        return 0;
    }
    let source = this.cast::<DropSource>();
    // SAFETY: `this` is a live DropSource COM interface pointer.
    let refs = unsafe { (*source).refcount.fetch_sub(1, Ordering::Release) - 1 };
    if refs == 0 {
        std::sync::atomic::fence(Ordering::Acquire);
        // SAFETY: the final COM reference owns the Box created below.
        unsafe { drop(Box::from_raw(source)) };
    }
    refs
}

unsafe extern "system" fn drop_source_query_continue_drag(
    _this: *mut c_void,
    escape_pressed: i32,
    key_state: u32,
) -> HResult {
    query_continue_result(escape_pressed != 0, key_state & MK_LBUTTON != 0)
}

unsafe extern "system" fn drop_source_give_feedback(
    _this: *mut c_void,
    _effect: u32,
) -> HResult {
    0x0004_0100 // DRAGDROP_S_USEDEFAULTCURSORS
}

static DROP_SOURCE_VTABLE: IDropSourceVtbl = IDropSourceVtbl {
    query_interface: drop_source_query_interface,
    add_ref: drop_source_add_ref,
    release: drop_source_release,
    query_continue_drag: drop_source_query_continue_drag,
    give_feedback: drop_source_give_feedback,
};

#[link(name = "ole32")]
unsafe extern "system" {
    fn OleInitialize(pvreserved: *mut c_void) -> HResult;
    fn OleUninitialize();
    fn DoDragDrop(
        pdataobj: *mut c_void,
        pdropsource: *mut c_void,
        dwokeffects: u32,
        pdweffect: *mut u32,
    ) -> HResult;
}

#[link(name = "user32")]
unsafe extern "system" {
    fn OpenClipboard(hwnd_new_owner: *mut c_void) -> i32;
    fn EmptyClipboard() -> i32;
    fn SetClipboardData(format: u32, mem: *mut c_void) -> *mut c_void;
    fn CloseClipboard() -> i32;
}

#[link(name = "kernel32")]
unsafe extern "system" {
    fn GlobalAlloc(flags: u32, bytes: usize) -> HGlobal;
    fn GlobalLock(mem: HGlobal) -> *mut c_void;
    fn GlobalUnlock(mem: HGlobal) -> i32;
    fn GlobalFree(mem: HGlobal) -> HGlobal;
}

struct OleApartment {
    owned: bool,
}

impl OleApartment {
    fn initialize() -> Result<Self, String> {
        // SAFETY: OLE is set up on the calling thread and cleared in Drop.
        let result = unsafe { OleInitialize(std::ptr::null_mut()) };
        if result < 0 {
            return Err(format!("OleInitialize failed: 0x{:08x}", result as u32));
        }
        // S_FALSE means the thread already had OLE. Do not clear it then.
        Ok(Self {
            owned: result == S_OK,
        })
    }
}

impl Drop for OleApartment {
    fn drop(&mut self) {
        if self.owned {
            // SAFETY: this thread set OLE up above.
            unsafe { OleUninitialize() }
        }
    }
}

fn make_hdrop(paths: &[PathBuf]) -> Result<Vec<u8>, String> {
    if paths.is_empty() {
        return Err("no files selected for drag-out".to_owned());
    }
    if paths.iter().any(|path| !path.is_absolute()) {
        return Err("drag-out paths must be absolute".to_owned());
    }

    let header = DropFiles {
        p_files: std::mem::size_of::<DropFiles>() as u32,
        pt_x: 0,
        pt_y: 0,
        f_nc: 0,
        f_wide: 1,
    };
    let mut data = Vec::new();
    let header_bytes = unsafe {
        std::slice::from_raw_parts(
            (&header as *const DropFiles).cast::<u8>(),
            std::mem::size_of::<DropFiles>(),
        )
    };
    data.extend_from_slice(header_bytes);
    for path in paths {
        let wide: Vec<u16> = path.as_os_str().encode_wide().chain([0]).collect();
        for unit in wide {
            data.extend_from_slice(&unit.to_le_bytes());
        }
    }
    data.extend_from_slice(&[0, 0]);
    Ok(data)
}

/// A moveable HGLOBAL that holds `data`. The owner of the block frees it.
fn hglobal_from_bytes(data: &[u8]) -> HGlobal {
    // SAFETY: the block is filled right away and sized before the copy.
    unsafe {
        let hglobal = GlobalAlloc(GMEM_MOVEABLE_ZEROINIT, data.len());
        if hglobal.is_null() {
            return std::ptr::null_mut();
        }
        let locked = GlobalLock(hglobal);
        if locked.is_null() {
            GlobalFree(hglobal);
            return std::ptr::null_mut();
        }
        std::ptr::copy_nonoverlapping(data.as_ptr(), locked.cast::<u8>(), data.len());
        GlobalUnlock(hglobal);
        hglobal
    }
}

/// Puts the files on the clipboard as CF_HDROP, so Ctrl+V works in Explorer.
pub fn copy_files(paths: &[PathBuf]) -> Result<(), String> {
    let bytes = make_hdrop(paths)?;
    let _apartment = OleApartment::initialize()?;
    // SAFETY: follows the documented clipboard ownership rules below.
    unsafe {
        let mut opened = false;
        for _ in 0..10 {
            if OpenClipboard(std::ptr::null_mut()) != 0 {
                opened = true;
                break;
            }
            std::thread::sleep(std::time::Duration::from_millis(20));
        }
        if !opened {
            return Err("Cannot open the clipboard.".to_owned());
        }
        let hglobal = hglobal_from_bytes(&bytes);
        if hglobal.is_null() {
            CloseClipboard();
            return Err("GlobalAlloc failed".to_owned());
        }
        EmptyClipboard();
        let result = SetClipboardData(u32::from(CF_HDROP), hglobal);
        CloseClipboard();
        if result.is_null() {
            GlobalFree(hglobal);
            return Err("SetClipboardData failed".to_owned());
        }
    }
    Ok(())
}

/// Starts a shell drag of the files. Call this on the UI thread.
/// Returns `true` when the files were dropped on a target.
pub fn do_drag(paths: &[PathBuf]) -> Result<bool, String> {
    let bytes = make_hdrop(paths)?;
    let _apartment = OleApartment::initialize()?;

    // SAFETY: the data object and drop source are Box-owned, and COM refcounts
    // them; each reference we take is released before this function returns.
    unsafe {
        let data_object = Box::into_raw(Box::new(DataObject {
            vtbl: &DATA_VTABLE,
            refcount: AtomicU32::new(1),
            data: bytes,
        }))
        .cast::<c_void>();
        let source = Box::into_raw(Box::new(DropSource {
            vtbl: &DROP_SOURCE_VTABLE,
            refcount: AtomicU32::new(1),
        }))
        .cast::<c_void>();

        let mut effect = 0;
        let result = DoDragDrop(
            data_object,
            source,
            DROPEFFECT_COPY | DROPEFFECT_MOVE,
            &mut effect,
        );

        data_release(data_object);
        drop_source_release(source);

        if result < 0 {
            Err(format!("DoDragDrop failed: 0x{:08x}", result as u32))
        } else {
            // DRAGDROP_S_DROP means a target took the files.
            Ok(result == DRAGDROP_S_DROP)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::{DRAGDROP_S_CANCEL, DRAGDROP_S_DROP, S_OK, make_hdrop, query_continue_result};

    #[test]
    fn escape_cancels_drag() {
        assert_eq!(query_continue_result(true, true), DRAGDROP_S_CANCEL);
    }

    #[test]
    fn releasing_the_initiating_button_drops() {
        assert_eq!(query_continue_result(false, false), DRAGDROP_S_DROP);
    }

    #[test]
    fn held_button_continues_drag() {
        assert_eq!(query_continue_result(false, true), S_OK);
    }

    #[test]
    fn hdrop_requires_at_least_one_absolute_path() {
        assert!(make_hdrop(&[]).is_err());
        assert!(make_hdrop(&[std::path::PathBuf::from("relative.txt")]).is_err());
    }

    #[test]
    fn hdrop_accepts_unicode_and_nested_absolute_paths() {
        let path = std::path::PathBuf::from(r"C:\Temp\資料\folder\file.txt");
        let bytes = make_hdrop(&[path]).unwrap();
        assert!(bytes.len() > std::mem::size_of::<super::DropFiles>() + 2);
        assert_eq!(&bytes[bytes.len() - 2..], &[0, 0]);
    }

    #[test]
    fn hdrop_lists_each_path_as_wide_nul_strings() {
        let paths = [
            std::path::PathBuf::from(r"C:\Temp\a.txt"),
            std::path::PathBuf::from(r"C:\Temp\b.txt"),
        ];
        let bytes = make_hdrop(&paths).unwrap();
        let head = std::mem::size_of::<super::DropFiles>();
        let strings = (r"C:\Temp\a.txt".len() + 1 + r"C:\Temp\b.txt".len() + 1) * 2;
        assert_eq!(bytes.len(), head + strings + 2);
        assert_eq!(i32::from_ne_bytes(bytes[16..20].try_into().unwrap()), 1);
    }
}
