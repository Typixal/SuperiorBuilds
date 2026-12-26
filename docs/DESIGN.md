# Superior Builds Web: design

**Why:** Superior Builds is an offline Windows app. This is a separate web version that anyone can open, free to host on Vercel. The desktop app is not replaced.

## Decisions

| Topic | Decision |
|---|---|
| Engine | The desktop app's Rust engine, compiled to WebAssembly and run in the visitor's browser |
| Hosting | Files only. No functions, no database, no build on Vercel: the finished site is committed in `public/` |
| Left out | The Exploits page. The builder's exploit switch stays |
| Saved builds | In the browser, one entry per build, with a backup file that has the layout of the desktop app's `builds.json` |
| Guide builds | All 11 stages of the Max Damage and Max Spell Damage guides open in the builder. What a guide does not name stays empty and is listed in the build's notes |
| Hiding them | The owner can hide all guide builds, a group or single ones in `public/settings.json` |
| Passives | The notables that the desktop builder lacks are added. The old ones keep their codes |
| Screens | From 360 px wide upwards |
| Look | Inter, light blue accents, quiet surfaces, no decoration that costs speed |

## Approaches considered

| Option | Trade-off |
|---|---|
| **Rust as WebAssembly (picked)** | Same numbers and tests as the desktop app. Larger first download |
| Rewrite in JavaScript | The numbers can drift, and every fix is done twice |
| Rust on a server | Every click waits for the network and uses up the free limits |

## How it works

```
Page (ui/) --messages--> worker --> engine.wasm (evaluate, rank, import, export, search)
  |-- saved builds: localStorage
  '-- files: guide pages, codex, pictures, lists for the menu and tables
```

- `ui/dom.js` is the only place that knows where an answer comes from: saved builds, a file, or the engine.
- The worker keeps the page responsive while a long list is ranked. After a crash it starts a fresh engine.
- Saving is done by the page itself, so a change made just before closing the tab is kept.
- `src/builder/` has no browser, file or network code. `ui/` holds no game rules.
- `tests/reference.json` holds the desktop app's numbers for 81 ready-made builds. The browser engine must match them, apart from the differences listed below.
- `src/bin/site.rs` writes the lists and packs the 4,000 pictures into 17 files. `ui/pictures.js` loads a pack when one of its pictures comes into view.
- `public/settings.json` can hide guide builds without a rebuild. If it cannot be read, they are hidden.
- `ui/theme.css` gives the guide pages and the codex the look of the app. It is added when the site is built.

## Where the numbers differ from the desktop app

| What | Desktop app | Here |
|---|---|---|
| `%` bonuses on Mana cost reduction | Count as nothing | Added up |
| Geo Wave and Hammerfall | Ignore the weapon's damage | Use the weapon's share from the pack |
| Worldeater's echo | Ignores Aegis stacks | Grows with each stack |
| Crushing Descent, 30% | Not counted | Counted |

The late Acupuncture build is stronger here than in its guide (1,496 needles against 595). The guide does not say which upgrades it counts.
