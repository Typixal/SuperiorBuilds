//! Writes the finished site into a folder, except for the engine: `site public`.
use std::{fs, io, path::Path};
use superior_builds::app::{files, pictures, App};

/// Pictures per file. `ui/pictures.js` knows the same number.
const PACK: usize = 256;

fn main() -> io::Result<()> {
    let out = std::env::args().nth(1).expect("the folder to write");
    let (out, app) = (Path::new(&out), App::new());
    let write = |name: &str, body: &[u8]| {
        let to = out.join(name.trim_start_matches('/'));
        fs::create_dir_all(to.parent().unwrap())?;
        fs::write(to, body)
    };
    let page = |url: &str| {
        let r = app.serve(url);
        assert_eq!(r.status, 200, "{url}");
        r.body
    };
    for url in files() {
        write(if url == "/" { "index.html" } else { url }, &page(url))?;
    }
    for list in ["nav", "classes", "table/skills", "table/passives", "table/multipliers", "table/beams"] {
        write(&format!("data/{}.json", list.replace('/', "-")), &page(&format!("/api/{list}")))?;
    }
    // A few packs instead of thousands of files: where each picture ends, then the pictures.
    for (n, pack) in pictures().chunks(PACK).enumerate() {
        let mut end = 0;
        let ends = pack.iter().flat_map(|png| {
            end += u32::try_from(png.len()).expect("a small picture");
            end.to_le_bytes()
        });
        let body: Vec<u8> = ends.chain(pack.iter().flatten().copied()).collect();
        write(&format!("pictures/{n}.bin"), &body)?;
    }
    Ok(())
}
