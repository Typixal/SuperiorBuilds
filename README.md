# Superior Builds

A build planner for the Minecraft modpack Superior RPG. Choose classes, skills, gear, curios, spells and passives, and see the damage change while you build. It also has ready builds to start from, a page for every class, a database of the pack, commands for testing, and guides.

- Runs in your browser, on computers and phones, with no account needed.
- Starts simple. The switch to Advanced adds every number and option.
- Your builds are saved in your browser. **Your builds and backups**, at the bottom of the page or under More on a phone, keeps a copy as a file.
- Share a build as a link, or as a Discord message with a code that others can import.

The numbers are worked out from the modpack's files and have not been tested in game.

## Work on it

The site is in `web/` (React and Vite) and needs Node.js 22 or newer:

```
cd web
npm ci
npm run dev
```

| Command, in `web/` | What it does |
|---|---|
| `npm test` | Unit tests |
| `npm run e2e` | Tests in a browser. They use the installed Microsoft Edge |
| `npm run build` | Makes the finished site in `web/dist` |
| `npm run e2e:site` | Makes the finished site and tests it with the headers of `vercel.json` |
| `npm run data` | Works out the lists in `web/public/data` again |

The damage engine is in `src/`, written in Rust and compiled to WebAssembly. What it knows about the pack is in `content/`. After a change to either, run `cargo test`, then `node tools/build.mjs`, then `npm run data` in `web/`, and commit `web/public`. This needs the Rust target `wasm32-unknown-unknown`. The host only builds `web/`, so it needs no Rust.

`node tools/preview.mjs` shows the finished site the way the host serves it.

## Credits

Item pictures, names and descriptions belong to the makers of the modpack and its mods. This is a fan project and is not connected to them. The font is Archivo, under the SIL Open Font License.
