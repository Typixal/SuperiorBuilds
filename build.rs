//! Writes the build guide without its pictures, for the engine that runs in the browser.
use std::{env, fs, path::Path};

fn main() {
    println!("cargo:rerun-if-changed=build.rs");
    println!("cargo:rerun-if-changed=content/pages/all-builds.html");
    let html = fs::read_to_string("content/pages/all-builds.html").expect("the build guide");
    let (before, rest) = html.split_once("\"ic\":[").expect("pictures in the build guide");
    // Pictures are plain base64 text, so the first bracket ends the list.
    let (pictures, after) = rest.split_once(']').expect("the end of the pictures");
    let count = pictures.matches('"').count() / 2;
    let out = Path::new(&env::var("OUT_DIR").unwrap()).join("all-builds.html");
    fs::write(out, format!("{before}\"ic\":{count}{after}")).expect("the smaller guide");
}
