# QA notes — Angkor Royale v1.0

Date: 2026-12-27.

## Automated simulation checks

`node tools/simtest.mjs` → 18/18 pass (drop path, movement + collision, loot pickup, shooting + hit, reload, heal, determinism, restart equals fresh state, bots fight, win reachable on seed 5, idle player loses, zone kill, remote input via `setRemoteInput`).

## Browser checks (headless Chromium, software WebGL, 960×540 and 915×412)

| Check | Result |
|---|---|
| Page boots from title to 3D orbit view, no console/page errors | pass |
| Solo: start → plane → ចុះចត → parachute → land on ground | pass |
| Desktop: WASD move, mouse look with pointer lock, fire (3 shots, mag 12→9), reload R (mag 12, reserve 21) | pass |
| Touch HUD (`?touch=1`, 915×412): joystick drag moves the player (5.03 m in 0.8 s), look drag changes yaw, បាញ់ fires, លោត jumps, ដាក់គ្រាប់ reloads | pass |
| HUD: HP/armor bars, weapon/ammo, minimap with areas + zone circles + player arrow, kill feed, zone timer, region tag, damage numbers, hit marker | seen in screenshots |
| Look upgrade v1.1: baked sky cloud layer, triplanar grain + grass-blade + speckle detail texture, bump from detail gradient (land), animated ripples + specular on water, rim fill light | pass (no shader errors in console; screenshot) |
| Detail texture material compiles without WebGL errors; grass, dirt, roofs, walls show grain | pass (no shader errors in console) |
| Window blur pauses the match, pause screen returns to menu | observed during testing (screenshot after blur showed pause overlay) |
| Online: host creates 4-letter room (PeerJS cloud), client joins by code, lobby lists both names, host starts, both enter the plane | pass |
| Online: client DROP input → host actor 1 falls and lands; client snapshot shows the same position | pass |
| Online: client move input → host actor 1 moves 7.11 m, both sides report the same position | pass |

### Real GLB models (CC0) — v1.1b

| Check | Result |
|---|---|
| 11 GLB files load (4 houses, 2 rigged characters, 5 weapons); title note shows "GLB 11 ឯកសារ (CC0)" | pass (8.2 s in headless browser, 16 MB, no console/page errors) |
| Houses: procedural house geometry skipped, real textured house models placed at the map house spots (scaled to footprint) | pass (title + ground screenshots show textured stilt houses) |
| Characters: real rigged GLB models with idle/walk/jog clips replace the box characters; `actorRecs` shows `glb:true` for all visible actors | pass (screenshot: soldier walks and runs; clip switches with speed) |
| Weapons: the active GLB gun is shown on the character for each weapon kind | pass (actor data: correct child visible per kind; no errors) |
| Solo still works with GLB models: plane → drop → land → fire (mag 12→4), reload, move | pass |
| Headless software WebGL FPS at 960×540 with GLB models | 9 fps (same range as before the models: 9–11 fps) |
| Fallback to code-generated models when a GLB fails | code path present (`renderer = createRenderer(canvas, map, null)`), not exercised in browser |


Notes:
- In the two-tab browser test the second tab is a background tab, so the test sent the client's inputs through the same `net.toHost` call that `updateClient` uses, instead of the client's rAF loop (background tabs throttle rAF). The client render loop with prediction was not measured against a real second device.
- Headless software WebGL (CPU rasterizer) runs the title/ground scene at 9–11 fps at 960×540 after the v1.1 look upgrade (the engine lowers render resolution automatically when frames get slow). Before the upgrade it ran at 16–36 fps. Real GPU phones were not measured.

## Not verified (must be checked by the developer)

- Installing the APK on a real Android phone, performance/thermals, touch feel, WebView (Chrome 83 / Android 11 and newer).
- Online play across two real devices/networks (NAT traversal through the public PeerJS broker).
- A full real-time match UI run to the victory screen in the browser: win/lose/restart logic is covered by `tools/simtest.mjs` and the earlier browser run where the idle player was eliminated (status lost, end flow), but the end-screen visuals were not screenshotted with a fresh run.
- Google Play upload/AAB signing (see `docs/PLAY-RELEASE.md`).
- GLB model look on a real phone GPU: real houses are ~19.5k triangles each and characters ~19k triangles each (textures shrunk to 1024 / 512 px at load). Frame time on a real device was not measured.
