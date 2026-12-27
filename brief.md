# Angkor Royale — brief

**Goal (user's words):** "បង្កើត game ដូច free fire … ផ្ទះ បែបខ្មែរ … map ធំ ស្អាត … ដាក់ក្នុង google play … download លេង online បាន"
**Done looks like:** a playable 3D battle-royale on phone (browser + Android APK), a Khmer map with Khmer houses, bot solo mode, online room mode for friends, and a Play-ready kit (AAB build, listing text, privacy policy).

| Slot | Value |
|---|---|
| Purpose and audience | Mobile players in Cambodia; casual 2–4 minute matches |
| Format | Landscape phone first (touch), browser + Android WebView APK; session 2–4 min; time box: one session |
| Subject / promise | ចុះចតលើផែនទីខ្មែរ ប្រមូលអាវុធ ហើយបាញ់កម្ចាត់គូប្រកូលឱ្យអស់ ដើម្បីឈ្នះជាអ្នកចុងក្រោយ។ បើអ្នកស្លាប់ ឬរង្វង់បិទអ្នក អ្នកចាញ់។ |
| Look | Stylised golden-hour Khmer countryside: stilt houses, tiled gabled roofs, pagoda, Angkor-style temple, rice fields, palm trees (greybox first, look locked in LOOK.md) |
| Constraints | three.js r160, Chrome 83 WebView safe (no `||=`, `?.`, `??`, top-level await); offline solo; online rooms via WebRTC (PeerJS cloud broker) |

- **Mechanics taken (genre):** drop from a plane, loot, shrinking safe zone, last-one-standing, mobile twin-stick with aim assist. **Original:** theme, map, art, names, characters, UI, code. Not affiliated with Free Fire; no Free Fire name, art or assets are used.
- **Scope budget:** 12 features (features.json). **Cut list (first to drop):** 1 online lobby → keep solo, 2 weapons beyond 3, 3 minimap, 4 armor, 5 parachute visual.
- **Gates (defaults, not calibrated):** frame p95 ≤ 20.8 ms at 60 Hz on the dev machine; softlock 30 s; win + lose + restart reachable by script.
- **Out of scope:** Google Play publishing (needs user's developer account and review), global 50-player matchmaking servers, accounts, payments, ads.
- **Online honesty:** "online" = rooms by code for up to 8 friends; bots fill the arena (30 total). Host phone is the server.

## Progress
1 brief: done
2 reference: done, refs/NOTES.md
3 design: done, design.md, features.json
4 look: style frames built in-engine, LOOK.md written (auto-picked A: golden-hour village) — user can change
5 assets: done, CREDITS.md (procedural Khmer houses/temple; three.js r160; PeerJS 1.3.2)
6 build: done (solo, bots, online rooms, UI, sound)
7 sound: done (WebAudio synth, no files)
8 preview: build + capture + QA notes
