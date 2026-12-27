# LOOK — Angkor Royale (locked style)

Picked style: **A — ថ្ងៃលិចមាសលើភូមិខ្មែរ (golden-hour Khmer countryside)**, flat-colour stylised look.

## Palette (hex, final colours, ColorManagement off)
- Sky top `#3d7fd6`, horizon `#ffd9a0`, sun disc `#fff1c9`, fog `#ead8b4` (far 520 m)
- Grass `#6f9a4a` (+`#7ba653`, `#8aa957`, dry `#a7a65a`), dirt road `#c2a470`, sand bank `#d3c193`
- Rice paddy: green `#8fb75c`, gold `#d9c361`, dike `#8a6a3f`
- Water `#2f97b5` (river), bank light `#5fb7c9`
- Stilt house: wood `#8a5a33`, dark wood `#5f3d22`, bamboo wall `#c9a15e`, floor `#a67c4a`
- Roofs: terracotta `#c0512f`, blue tile `#2f5f9e`, thatch `#a58a4a`, ridge gold `#e6b84a`
- Brick house walls: cream `#f0dfb8`, mint `#bfe0c8`, yellow `#f2cf7a`, concrete band `#d8d2c4`
- Temple sandstone `#b3a184` / moss `#8f9a6f` / shadow `#7c6c53`, gold tips `#f0c14b`
- Pagoda wall `#f5efe0`, roof red `#b8372a`, spire gold `#f2c24e`
- Characters: skin `#d8a07b`, krama red `#c8372d` + white `#f2ede2`, shirts `#2f6fb3 #3c8c5a #b3542f #6b4fa0`, pants `#2c3542 #4a3a2a`
- Zone wall: orange-red `#ff6a3d` additive, low alpha
- UI: ink `#1b140c`, gold `#f0c66a`, cream `#fff3d9`, red `#c8372d`

## Light
- Golden hour: sun direction from west-south-west, low (elev ≈ 24°), warm key; cool sky fill. No real-time shadows (blob shadow discs under characters and loot).
- Focal: 64° vertical FOV third-person; over-the-shoulder offset right 0.75 m, back 4.4 m, height +1.9 m.
- Character scale 1.78 m; houses 8–10 m wide, 2.2 m stilts; temple tower ≈ 25 m; sugar palm 13–16 m.
- Texture rule: no bitmap textures on world; vertex colours only, flat faces, readable shapes at 60 m. Canvas textures only for the zone wall, minimap and flag.

## Grade
- Slight warm tint via light colour; fog matches horizon. Saturation medium-high on greens/roofs; no bloom (mobile budget).
