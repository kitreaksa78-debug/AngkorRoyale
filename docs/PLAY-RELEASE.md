# Google Play release kit — Angkor Royale

This kit lists what is already in the repo and what only you (the developer account owner) can do.

## What the repo gives you

| Item | Where |
|---|---|
| App icon 512×512 | `android/res/drawable/icon.png` |
| APK (debug-signed, sideload/test) | GitHub release `latest` → `AngkorRoyale.apk`, built by `.github/workflows/android.yml` |
| Package id / label | `com.kitreaksa.angkorroyale` / "Angkor Royale" |
| Privacy policy text | `docs/PRIVACY.md` (host it at a public URL, e.g. GitHub Pages or a GitHub file link) |
| Listing text (Khmer + English) | below |
| Data safety answers | below |
| Content rating notes | below |

## Steps you must do yourself

1. **Google Play Console account** (one-time 25 USD). Create the app: name "Angkor Royale", default language Khmer, free, game → action.
2. **Upload key.** Never use the repo's debug key for Play. Create your own and keep it private:
   ```bash
   keytool -genkeypair -keystore upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
   ```
3. **Build an AAB signed with your upload key.** The repo build produces an APK without Gradle. Two simple options:
   - Open the JSON/APK in Android Studio? No — easiest: use `bundletool`:
     ```bash
     # after `bash android/build.sh` (or download AngkorRoyale.apk from the release page)
     java -jar bundletool-all.jar build-bundle --modules=android/build/AngkorRoyale.apk --output=AngkorRoyale.aab
     jarsigner -keystore upload.jks -signedjar AngkorRoyale-signed.aab AngkorRoyale.aab upload
     ```
     (bundletool needs an APK built with a recent build-tools; if `build-bundle` complains, add a minimal Gradle module around `android/` instead.)
   - Or add a Gradle `com.android.application` module that reuses `android/src`, `AndroidManifest.xml`, `res/` and `assets/www` (same files).
4. **Play Console → App content**: privacy policy URL, data safety (see below), content rating questionnaire (violence: cartoon gunfire, no blood; users interact online; no purchases), target audience (13+ recommended), ads = No.
5. **Store listing**: short/full description, 4+ phone screenshots (16:9, min 1080 px wide — take them on a phone or at 1920×1080 in a desktop browser: title, plane over the map, village fight, end screen), 1024×500 feature graphic, 512×512 icon, 30 s video optional.
6. **Closed testing first** (Google requires a test with 12+ testers for new personal accounts), then production.

## Listing text

**Title (≤30 chars):** `Angkor Royale` — or Khmer `អង្គរ រ៉ូយ៉ល់`

**Short description (≤80 chars):**
- EN: `Khmer 3D battle royale: drop in, loot, survive the safe circle, win.`
- KH: `ហ្គេម 3D battle royale ខ្មែរ៖ លោតពីយន្តហោះ រកអាវុធ ហើយឈ្នះគេចុងក្រោយ!`

**Full description (EN):**
> Drop from the plane over a Khmer countryside map: stilt houses, a pagoda, rice fields, a river with bridges and an ancient temple. Loot weapons (pistol, SMG, shotgun, rifle, sniper — three rarities), ammo, medkits and armor, stay inside the safe circle and be the last of 30 fighters alive.
> - Solo against 29 bots, or online rooms for up to 8 friends with a 4-letter code (the rest are bots).
> - Touch joystick + buttons on phones, keyboard and mouse on desktop.
> - Khmer interface, synthesised sound, lightweight low-poly 3D engine.
> - No account. No ads. No purchases.

**Full description (KH):**
> លោតពីយន្តហោះលើផែនទីជនបទខ្មែរ៖ ផ្ទះបែបខ្មែរ វត្តអារាម ស្រែ ទន្លេ ស្ពាន និងប្រាសាទបុរាណ។ រកអាវុធ (កាំភ្លើងខ្លី កាំភ្លើងលឿន កាំភ្លើងបាញ់ផ្ទាត់ កាំភ្លើងវែង កាំភ្លើងឆ្ងាយ) គ្រាប់ ថ្នាំព្យាបាល និងអាវក្រោះ រួចស្ថិតក្នុងរង្វង់សុវត្ថិភាព ហើយឈ្នះគេចុងក្រោយក្នុងចំណោម ៣០ នាក់។
> - លេងម្នាក់ឯងប្រឆាំងបុត ២៩ នាក់ ឬលេង Online ជាមួយមិត្តរហូតដល់ ៨ នាក់ដោយប្រើលេខកូដ ៤ តួ។
> - បញ្ជាដោយ Joystick និងប៊ូតុងនៅលើទូរស័ព្ទ ឬក្តារចុច និង Mouse នៅលើកុំព្យូទ័រ។
> - មិនត្រូវការគណនី គ្មានពាណិជ្ជកម្ម គ្មានការទិញក្នុងកម្មវិធី។

## Data safety answers

- Does your app collect or share any required user data types? **No** (no account, no analytics, no ads). Network use: peer-to-peer online play; IP address is processed for the connection and not stored by the developer. If Play asks about "App interactions / Other actions": not collected.
- Data encrypted in transit: yes (WebRTC DTLS-SRTP; broker over HTTPS/WSS).
- Data deletion request: not applicable (no account).

## Content rating notes

- Violence: cartoon/low-poly gunfire at other players, characters fall when eliminated, no blood or gore.
- Users can interact online (chat is not provided; nicknames are shown in the room and kill feed). Nicknames are free text — Play may ask you to confirm moderation; consider removing the custom name field or adding a word filter before production.
- No purchases, no ads, no location sharing.

## Release notes for the APK (sideload)

- Signed with the repository debug key: `android/debug.keystore` (password `android`). Anyone can re-sign an APK with it, so do not publish it to a store as final.
- minSdk 24 (Android 7.0+), targetSdk 34, landscape, INTERNET permission for online rooms.
