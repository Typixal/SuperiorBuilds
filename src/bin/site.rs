//! Writes the finished site into a folder, except for the engine: `site public`.
use std::{fs, io, path::Path};
use superior_builds::app::{files, pictures, App};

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
    for (n, png) in pictures().iter().enumerate() {
        write(&format!("icon/{n}.png"), png)?;
    }
    Ok(())
}
