# អង្គរ រ៉ូយ៉ល់ — Angkor Royale

ហ្គេម 3D battle-royale ថ្មីមួយ ប្រធានបទខ្មែរ (៣០ នាក់ក្នុងមួយហ្គេម)។ **មិនមែនច្បាប់ចម្លង Free Fire ទេ** — គ្មានឈ្មោះ ឡូហ្គោ តួអង្គ ឬផែនទីរបស់ Free Fire ឡើយ។

## លេងក្នុង Browser
```bash
python3 -m http.server 8000
# បើក http://localhost:8000/index.html
```

## គ្រប់គ្រង
| សកម្មភាព | កុំព្យូទ័រ | ទូរស័ព្ទ |
|---|---|---|
| ដើរ | W A S D | Joystick ខាងឆ្វេង |
| មើលជុំវិញ | Mouse (Click ដើម្បី lock) | អូសខាងស្តាំ |
| បាញ់ | Mouse ឆ្វេង / J | ប៊ូតុង បាញ់ |
| ចុះពីយន្តហោះ | ប៊ូតុង ចុះចត / E | ប៊ូតុង ចុះចត |
| ដាក់គ្រាប់ / ព្យាបាល / លោត / ប្តូរកាំភ្លើង | R / F / Space / Q | ប៊ូតុងនៅខាងស្តាំ |

## Online ជាមួយមិត្ត
1. ម៉ឺនុយ → **លេង Online ជាមួយមិត្ត** → **បង្កើតបន្ទប់**។ នឹងបានលេខកូដ ៤ តួ។
2. មិត្តវាយលេខកូដ រួចចុច **ចូលលេង** (បានរហូតដល់ ៨ នាក់ + បុត, សរុប ៣០)។
3. ម្ចាស់បន្ទប់ចុច **ចាប់ផ្ដើមលេង**។

## APK សម្រាប់ Android
- GitHub Actions បង្កើត `AngkorRoyale.apk` រៀងរាល់ពេល push ទៅ `main` ហើយដាក់ក្នុង Release `latest`។
- ឬ build ក្នុងម៉ាស៊ីន៖ `bash android/build.sh` (ត្រូវការ JDK 17 និង Android SDK 34) → `android/build/AngkorRoyale.apk`។
- APK នេះ sign ដោយ debug key (សម្រាប់ sideload)។ ដើម្បីដាក់លើ Google Play ត្រូវការ developer account និង upload key ផ្ទាល់ខ្លួន — មើល `docs/PLAY-RELEASE.md`។

## ពិនិត្យ
```bash
node tools/simtest.mjs   # ១៨ តេស្តលើ simulation
```

## ដែនកំណត់
- រូបរាងជា low-poly 3D + texture បង្កើតដោយកូដ (មិនមែនរូបភាព photoreal)។
- Online ប្រើ PeerJS public broker សម្រាប់ភ្ជាប់ ហើយទិន្នន័យលេងឆ្លងកាត់ផ្ទាល់រវាងអ្នកលេង (មិនមាន server ផ្ទាល់ខ្លួន គណនី ឬ chat)។
- មិនទាន់បានសាកល្បងលើទូរស័ព្ទ Android ពិត ឬដាក់លើ Google Play ទេ។
