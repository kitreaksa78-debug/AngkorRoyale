# អង្គរ រ៉ូយ៉ល់ — Angkor Royale

An original Khmer-themed 3D battle-royale game (30 combatants: you + bots or friends, shrinking safe circle, loot, 5 weapon types, 3 rarities).
It is **not** a copy of Free Fire: no Free Fire name, logo, character, map or asset is used. Everything is built in this repo.

- Engine: [three.js r160](https://threejs.org) (WebGL), procedurally generated map + Khmer houses/pagoda/temple, vertex-coloured merged geometry plus a world-space procedural detail texture on every material (no bitmap texture downloads).
- Online: WebRTC rooms with a 4-letter code (PeerJS; the public PeerJS broker is used for signalling only, game data goes peer-to-peer, the host is authoritative).
- Sound: WebAudio synthesised effects (no audio files).
- Platforms: any modern browser, and an Android WebView wrapper (`android/`) that builds `AngkorRoyale.apk` in GitHub Actions or locally.

## Play in a browser

```bash
# from the folder that contains index.html
python3 -m http.server 8000
# open http://localhost:8000/index.html
```

Dev URL flags: `?seed=5` (fixed match seed), `?speed=2` (sim speed 1–8), `?autostart=1` (skip menu), `?touch=1` (force touch HUD), `?help=1` (open controls panel).

## Controls / ការគ្រប់គ្រង

| Action | Desktop | Touch |
|---|---|---|
| Move | `W A S D` / arrow keys | left joystick (drag anywhere on the left side) |
| Look | mouse (click to lock the pointer) | drag on the right side |
| Fire | left mouse button / `J` | បាញ់ button |
| Drop from plane | ចុះចត button / `E` | ចុះចត button |
| Reload / Heal / Jump / Swap | `R` / `F` / `Space` / `Q` | ដាក់គ្រាប់ / ព្យាបាល / លោត / ប្តូរ |
| Pause / Mute | `P` or `Esc` / `M` | ⏸ and 🔊 buttons |

Rules: drop from the plane, loot weapons, ammo, medkits and armor, stay inside the white circle (the dashed blue circle is the next one), the last survivor wins. Zone damage grows each phase. Matches are deterministic for a given seed.

## Online rooms

1. Menu → **លេង Online ជាមួយមិត្ត** → **បង្កើតបន្ទប់** (host). A 4-character code appears.
2. Friends enter the code and press **ចូលលេង** (up to 8 humans; the rest are bots, 30 total).
3. Host presses **ចាប់ផ្ដើមលេង**. If a guest leaves, their character is played by a bot.

## Android APK

- **GitHub Actions** (`.github/workflows/android.yml`): every push to `main` builds `AngkorRoyale.apk`, uploads it as an artifact and attaches it to the `latest` release.
- **Local**:

```bash
# needs JDK 17, Android SDK platform 34 + build-tools 34.0.0 (ANDROID_SDK_ROOT)
bash android/build.sh        # -> android/build/AngkorRoyale.apk
```

The app is a full-screen WebView (`com.kitreaksa.angkorroyale`, landscape) that serves the bundled game files from a loopback HTTP server on 127.0.0.1, so ES modules work in the WebView. It requests the INTERNET permission for online rooms only. It is signed with the repository's debug keystore — fine for sideloading an APK; for Google Play build an AAB with your own upload key (see `docs/PLAY-RELEASE.md`).

## Tests

```bash
node tools/simtest.mjs       # 18 headless simulation checks (drop, loot, shoot, zone, win/lose, determinism, remote input ...)
```

Browser checks done for this version are listed in `docs/QA.md`.

## Project layout

| Path | Purpose |
|---|---|
| `index.html` | UI shell (Khmer), HUD, menus, CSS |
| `engine.js` | fixed-step loop + automatic pixel-ratio scaling |
| `src/main.js` | menus, input, HUD, minimap, online glue, `window.__game` test hook |
| `src/mapgen.js` | deterministic map layout (river, bridges, 43 houses, pagoda, temple, trees, loot, colliders) |
| `src/sim.js` | battle-royale simulation (plane, fall, movement, weapons, loot, bots, zone) |
| `src/world.js` | procedural geometry (terrain, houses, temple, trees, props, guns, minimap base) |
| `src/render.js` | three.js scene, detail texture, actors, loot instancing, FX, cameras |
| `src/character.js` | animated low-poly character with krama and gun hand |
| `src/audio.js`, `src/net.js` | WebAudio SFX, PeerJS room wrapper |
| `android/` | WebView wrapper + APK build script + icon |
| `vendor/` | three.js r160, PeerJS 1.3.2 (MIT) |
| `docs/` | Play release kit, privacy policy, QA notes |
| `refs/NOTES.md` | free Khmer asset search notes (why procedural models were used) |
| `brief.md`, `design.md`, `LOOK.md`, `CREDITS.md`, `features.json` | design notes and feature checklist |

## Known limits

- Real CC0 GLB models are bundled for the village houses, characters and weapons (`assets/models/`, see `assets/models/CREDITS.md`). Pagoda, temple, stalls, trees and terrain are still built by code. Models are styled low-poly, not photoreal.
- Online play relies on the free public PeerJS broker for signalling; there is no dedicated game server, matchmaking, accounts, chat or anti-cheat. Up to 8 humans per room.
- The APK is signed with a debug key. Publishing to Google Play needs a developer account and your own upload key.
