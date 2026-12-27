# References — what was searched and what was used

## Free / CC0 asset search (step 2)
- **Searched:** "free CC0 Khmer house Cambodia stilt house 3D model download".
  - Sketchfab "Traditional Khmer house" (teiiwaarinn, sarinnnheim) — **CC-BY 4.0**, needs a Sketchfab login to download → not bundled (no login here, heavy meshes 300k+ verts).
  - Mint CC0 "Stilt House" / "Thai Stilt House" — CC0 but generic, not Khmer, 2.7 MB GLB each → not used.
  - Sketchfab "Khmer modern Villa" — CC-BY, assignment model → not used.
  - CamboVerse (GitHub, Dec 2026) "Khmer Village" 8 house GLBs — repo says licence not stated ("project default CC-BY, confirm before release") → not used (unclear licence).
  - OpenStreetMap / "free map" — Phnom Penh / Siem Reap map data is real-world geography; a battle-royale arena needs a designed layout → map is **original and hand-built** (`src/mapgen.js`).
- **Decision:** Khmer houses, pagoda and temple are built procedurally from the architecture notes below (better for WebView memory, no licence risk, tiny APK).

## Khmer architecture notes used for the models
- **Rural Khmer house** — stilt/pile house, 4×6 m to 6×10 m, timber frame, raised floor on stilts, gabled roof (*Phteah Rông Daol*) or hipped roof (*Phteah Pét*); steep roof for heavy rain; gable ends (*hor jeang*) carry ornaments, often modest on houses; finials at both ends of the ridge; front veranda under a lower second roof; stairs at the front. Source: Wikipedia "Rural Khmer house", Kambujaya "The Roof", Waivio "Stilt Houses of Cambodia".
- **Wealthier houses** — tiled roofs, front or wrap-around porch, second lower roof; French-era Khmer tiled villa style (Wat Kor). Source: Genevieve Fields blog; Khmer Times "Khmer-style wooden houses".
- **Roof / materials** — terracotta or blue-glazed tiles, concave roof line, wooden gable with finials ("chofah"-like horn at ridge ends), woven bamboo walls on stilt houses; lower floor open for storage/work.
- **Angkor Wat (temple)** — three square tiers, five lotus-bud towers in quincunx (one central, four at corners), concentric galleries with central entrance gaps, naga balustrades along the causeway, sandstone palette (grey-tan with moss).
- **Pagoda (wat)** — white/cream walls, tiered red roofs with golden finials/spire, on a low platform.
- **Everyday props** — sugar palms (ត្នោត) with long bare trunks, coconut palms, rice paddies with earthen dikes, stilt boats, market stalls with red/blue canopies, Khmer flag (blue-red-blue with white Angkor Wat).

## Genre reference (mechanics only, no assets)
- Battle royale conventions (drop → loot → shrinking zone → last alive) are genre mechanics, free to use. No Free Fire name, logo, character, map, sound or UI is copied.

## Look target (measured in-engine, see LOOK.md)
- Warm sun (low, from the west), blue-teal sky, terracotta/blue roofs, green-gold fields, teal water. No realistic textures; flat vertex colours + fog.
