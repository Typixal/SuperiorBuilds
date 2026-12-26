# Superior Builds Web

A build planner for the Minecraft modpack SUPERIOR - RPG (1). Choose classes, skills, gear, curios, spells and passives, and it works out the damage while you build. It also has the guides, the class codex and the data tables of the Superior Builds desktop app.

Everything runs in the visitor's browser. The site is a folder of files, so it needs no server, no database and no account. Saved builds stay in the browser they were made in. **Builds > Download backup** saves them to a file, and the same window loads that file, or the desktop app's `builds.json`, back in.

The numbers come from reading the pack's code and data. They have not been tested in game.

## Hosting

Vercel serves the finished site from `public/` and builds nothing. `vercel.json` holds all the settings, so a new Vercel project needs no changes. Every push to `main` updates the site.

## Hiding the guide builds

Change `public/settings.json`, commit and push. You can also edit it on GitHub. No rebuild is needed.

| `hideGuideBuilds` | Effect |
|---|---|
| `false` | All guide builds are shown |
| `true` | All are hidden |
| `["slam", "needles"]` | Hides whole groups: `beam`, `slam` or `needles` |
| `["beam-epic"]` | Hides single builds |

The ids are `beam-` and `slam-` with `crafted`, `epic`, `mythic` or `ancient`, and `needles-start`, `needles-mid` and `needles-late`. Hidden builds leave the Combo library, the guide pages and their direct links. Copies that visitors have saved stay theirs. If the file has a typing mistake, all guide builds are hidden until it is fixed.

## Changing the site

You need Rust with the `wasm32-unknown-unknown` target, and Node.

```
node tools/build.mjs      rebuild public/ (keeps settings.json)
node tools/preview.mjs    show it on http://127.0.0.1:8123
```

Commit `public/` together with the change, because Vercel does not build it.

| Folder | What is in it |
|---|---|
| `src/` | The damage engine in Rust, and the program that writes the data files |
| `ui/` | The pages, styles and scripts |
| `content/` | Data read from the pack, guide pages and codex |
| `tools/` | Build, preview, and the scripts that read the pack |
| `public/` | The finished site. Only `settings.json` is edited by hand |

Tests:

```
cargo test
node --test "tests/ui/*.test.mjs"
cd tools && python -m unittest
```

`docs/DESIGN.md` explains how it works and where its numbers differ from the desktop app.

## Credits

The font is Inter, under the SIL Open Font License (`ui/static/font/Inter-LICENSE.txt`). Item pictures, names and descriptions belong to the makers of the modpack and its mods. This is a fan project and is not connected to them.
