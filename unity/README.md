# Angkor Royale - Unity (URP)

New Unity version of the game. The three.js game in the repository root is unchanged and is still what GitHub Actions builds.

## Requirements
- Unity **6000.3.x** (6.3 LTS) with Android Build Support (SDK, NDK, OpenJDK).
- URP 17.3.0 (installed from `Packages/manifest.json`).

## First open
1. In Unity Hub, add the `unity/` folder as a project.
2. Wait for import. Setup runs once and creates `Assets/Settings`, materials and `Assets/Scenes/AngkorGoldenHour.unity`. If it does not, use **Angkor Royale > Setup Visual Foundation**.
3. Commit the generated `Assets/` (including every `.meta` file), `ProjectSettings/` and `Packages/packages-lock.json`.

## Test checklist
- Console has no errors.
- Press Play: warm low sun, sky, fog, bloom on a placeholder temple and palms.
- Edit > Project Settings > Player: Color Space is Linear.
- Project Settings > Quality: two levels, `Mobile` and `High`.
- Switch platform to Android, then **Angkor Royale > Build Android APK** and test on a real phone.

## Quality tiers
| Setting | Mobile | High |
|---|---|---|
| Render scale | 0.8 | 1.0 |
| MSAA | 2x | 4x |
| Shadows | 1024, 40 m, 1 cascade, hard | 2048, 80 m, 3 cascades, soft |
| Ambient occlusion | off | SSAO |
| Frame rate target | 30 | 60 |

These are starting values that have not been measured on a device.

## LOD and occlusion
- Give every model over about 2k triangles a **LOD Group**: LOD0 100%, LOD1 about 50%, LOD2 about 20%, then cull at 1-2% screen height.
- Mark large immovable objects (temple, houses, walls) `Occluder Static` and `Occludee Static`; small props only `Occludee Static`.
- Bake with **Window > Rendering > Occlusion Culling** after the map layout settles.
- Palms and grass: enable GPU instancing on their materials.

## Textures
Textures imported under `Assets/Art/` get ASTC Android presets on first import (see `Assets/Editor/AngkorTextureImporter.cs`).
