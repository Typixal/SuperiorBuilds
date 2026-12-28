//! Writes the pictures of the site into a folder: `site web/public/pictures`.
use std::{fs, io, path::Path};
use superior_builds::app::pictures;

/// Pictures per file. `web/src/engine/pictures.js` knows the same number.
const PACK: usize = 256;

fn main() -> io::Result<()> {
    let out = std::env::args().nth(1).expect("the folder to write");
    fs::create_dir_all(&out)?;
    // A few packs instead of thousands of files: where each picture ends, then the pictures.
    for (n, pack) in pictures().chunks(PACK).enumerate() {
        let mut end = 0;
        let ends = pack.iter().flat_map(|png| {
            end += u32::try_from(png.len()).expect("a small picture");
            end.to_le_bytes()
        });
        let body: Vec<u8> = ends.chain(pack.iter().flatten().copied()).collect();
        fs::write(Path::new(&out).join(format!("{n}.bin")), body)?;
    }
    Ok(())
}
