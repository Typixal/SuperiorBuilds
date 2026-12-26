//! The engine's door to the browser. A request goes in as `METHOD path`, a new line and the body.
use crate::app::App;
use std::sync::OnceLock;

/// Room for a request of `len` bytes.
#[no_mangle]
pub extern "C" fn alloc(len: usize) -> *mut u8 {
    Box::leak(vec![0u8; len].into_boxed_slice()).as_mut_ptr()
}

/// # Safety
/// `at` must come from `alloc(len)` or be an answer of `len` bytes, and not be used again.
#[no_mangle]
pub unsafe extern "C" fn free(at: *mut u8, len: usize) {
    drop(Box::from_raw(std::ptr::slice_from_raw_parts_mut(at, len)));
}

/// Takes over the request and returns the answer: its length and status as two
/// little-endian `u32`, then the body. The page frees it, with 8 bytes added to the length.
///
/// # Safety
/// `at` must come from `alloc(len)` and be filled.
#[no_mangle]
pub unsafe extern "C" fn handle(at: *mut u8, len: usize) -> *mut u8 {
    static APP: OnceLock<App> = OnceLock::new();
    let request = Box::from_raw(std::ptr::slice_from_raw_parts_mut(at, len));
    let end = request.iter().position(|b| *b == b'\n').unwrap_or(len);
    let head = String::from_utf8_lossy(&request[..end]);
    let (method, path) = head.split_once(' ').unwrap_or(("GET", &head));
    let r = APP.get_or_init(App::new).handle(method, path, request.get(end + 1..).unwrap_or(&[]));
    let mut out = Vec::with_capacity(r.body.len() + 8);
    out.extend((r.body.len() as u32).to_le_bytes());
    out.extend(u32::from(r.status).to_le_bytes());
    out.extend_from_slice(&r.body);
    Box::leak(out.into_boxed_slice()).as_mut_ptr()
}
