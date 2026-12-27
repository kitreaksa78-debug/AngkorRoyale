# 3D models (GLB) — sources and licences

All files in this folder are **CC0 1.0 Universal (public domain)**.
Commercial use is allowed. No credit is required. Credit is given here anyway.

| File | What it is | Source | Licence |
|---|---|---|---|
| `house_thai.glb` | Thai stilt house, 19,598 tris, 3 textures | https://mint.gg/free-3d-models/thai-stilt-house | CC0 1.0 |
| `house_malay.glb` | Malay kampung house, 19,496 tris, 3 textures | https://mint.gg/free-3d-models/malay-kampung-house | CC0 1.0 |
| `house_nipa.glb` | Nipa hut, 19,604 tris, 3 textures | https://mint.gg/free-3d-models/nipa-hut | CC0 1.0 |
| `house_bamboo.glb` | Bamboo hut, 19,670 tris, 3 textures | https://mint.gg/free-3d-models/bamboo-hut | CC0 1.0 |
| `char_soldier.glb` | Low-poly soldier, 19,280 tris, 17-bone rig, 20 clips (idle-a, walk, jog, ...) | https://github.com/mintdotgg/free-animated-3d-characters | CC0 1.0 |
| `char_girl.glb` | Gamer girl character, 18,872 tris, same rig and clips | https://github.com/mintdotgg/free-animated-3d-characters | CC0 1.0 |
| `weapon_pistol.glb`, `weapon_smg.glb`, `weapon_shotgun.glb`, `weapon_rifle.glb`, `weapon_sniper.glb` | 132–372 tris each, flat palette colours | Toolbench "Low-poly Squad Kit 1.0" — https://toolbenchdev.com/gamedev/cc0-game-assets/low-poly-squad-kit | CC0 1.0 (see `LICENSE-SquadKit-CC0.txt`) |

Notes:
- The models were not changed. The game only scales them, swaps their material to
  a Phong material, and shrinks the house/character textures to 1024 / 512 px at
  load time (to save phone memory).
- `src/assets.js` loads these files. If any file fails to load, the game falls
  back to the code-generated models (`src/world.js`, `src/character.js`).
- Other Khmer buildings (pagoda, temple, stalls, bridges, trees, terrain) are still
  built by code.
