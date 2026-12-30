# Apple App Store asset specifications

Reference extracted from Apple's [App Store Asset Best Practices](https://developer.apple.com/app-store/asset-best-practices/), [Creative Assets Specifications](https://developer.apple.com/help/app-store-connect/reference/app-information/creative-assets-specifications), [Screenshot Specifications](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications), and [App Preview Specifications](https://developer.apple.com/help/app-store-connect/reference/app-information/app-preview-specifications).

## Contents

- Creative assets (images and videos)
- Screenshot specifications
- App preview specifications
- App icon guidance
- Policy and metadata rules
- App Store Connect submission notes

## Creative assets (images and videos)

Creative assets appear across the App Store in iOS 27 and iPadOS 27 and later (product page header, search results, In-App Events, and featuring). Images must be opaque 8-bit RGB with no alpha channel or transparency and under 500 MB.

### Image placements and Art Safe Areas

Keep all primary focal artwork and text inside the central Art Safe Area; extend atmospheric background imagery across the full Auxiliary Art Area.

| Slot (`check-asset.mjs`)              | Aspect ratio | Resolution (px)                | Art Safe Area (`x, y, w, h`)              | Formats                 |
| ------------------------------------- | ------------ | ------------------------------ | ----------------------------------------- | ----------------------- |
| `header` (Product page header)        | 21:9         | `3840 x 1646`                  | `1097, 493, 1646, 661`                    | `.png`                  |
| `search` (Search results)             | 3:2          | `1920 x 1280` to `3840 x 2560` | `836, 765, 2168, 1030` (at `3840 x 2560`) | `.png`, `.jpg`, `.jpeg` |
| `universal` (Universal asset)         | 16:9         | `5244 x 2950`                  | `1921, 660, 1402, 962`                    | `.png`                  |
| `event-card` (In-App Event card)      | 16:9         | `1920 x 1080` to `3840 x 2160` | Landscape event card                      | `.png`, `.jpg`, `.jpeg` |
| `event-detail` (In-App Event details) | 9:16         | `1080 x 1920` to `2160 x 3840` | Portrait event details                    | `.png`, `.jpg`, `.jpeg` |

### Video creative assets

Videos loop continuously, are muted by default in search results (and cannot be unmuted there), and start muted on product pages. Validate with `node "<skill-dir>/scripts/check-asset.mjs" --video <file> --slot <slot>`.

| Slot (`--slot`) | Aspect ratio | Resolution (px)                | Frame rate   | Length    | Formats                |
| --------------- | ------------ | ------------------------------ | ------------ | --------- | ---------------------- |
| `header`        | 21:9         | `3840 x 1646`                  | 30 or 60 fps | 5 to 30 s | `.mov`, `.m4v`, `.mp4` |
| `search`        | 3:2          | `1920 x 1280` to `3840 x 2560` | 30 or 60 fps | 5 to 30 s | `.mov`, `.m4v`, `.mp4` |
| `event-card`    | 16:9         | `1920 x 1080` to `3840 x 2160` | 30 or 60 fps | 5 to 30 s | `.mov`, `.m4v`, `.mp4` |
| `event-detail`  | 9:16         | `1080 x 1920` to `2160 x 3840` | 30 or 60 fps | 5 to 30 s | `.mov`, `.m4v`, `.mp4` |

## Screenshot specifications

Upload at least 1 and up to 10 screenshots per device size in opaque `.png`, `.jpg`, or `.jpeg` (no alpha channel or transparency).

| Slot (`check-asset.mjs`) | Display family                                                         | Accepted dimensions (px, portrait or landscape)                                                                                                                        | Notes                                                                                  |
| ------------------------ | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `iphone-large`           | iPhone Dynamic Island (large: 18/17/16/15/14 Pro Max, Air, 16/15 Plus) | `1320 x 2868`, `1290 x 2796`, `1260 x 2736`                                                                                                                            | Scales down for smaller iPhones                                                        |
| `iphone-medium`          | iPhone Dynamic Island (medium: 18/17/16/15/14 Pro, 17/16/15)           | `1206 x 2622`, `1179 x 2556`                                                                                                                                           | Required minimum if large not supplied                                                 |
| `iphone-duo`             | iPhone Duo (`APP_IPHONE_DUO`)                                          | `1398 x 2034` (outer), `2007 x 2853` (inner)                                                                                                                           | Displays Made for iPhone Duo badge; required from April 2027 on iOS 27.1+ SDK          |
| `ipad-13`                | iPad 13" (Pro M5/M4/6th-1st gen, Air M4/M3/M2)                         | `2064 x 2752`, `2048 x 2732`                                                                                                                                           | Required when the app supports iPadOS                                                  |
| `watch`                  | Apple Watch                                                            | `422 x 514` (Ultra 4/3), `410 x 502` (Ultra 2/1), `416 x 496` (Series 12/11/10), `396 x 484` (Series 9/8/7), `368 x 448` (Series 6/5/4/SE), `312 x 390` (Series 3/2/1) | Required when an Apple Watch app is embedded; use one size consistently across locales |

Other platforms: Mac (`1280 x 800`, `1440 x 900`, `2560 x 1600`, `2880 x 1800` at 16:10), Apple TV (`1920 x 1080`, `3840 x 2160`), Apple Vision Pro (`3840 x 2160`).

## App preview specifications

App previews always display before screenshots on iPhone, iPad, Mac, and Apple TV (up to 3 per device size and locale). If an app preview's aspect ratio differs from screenshots, it appears in "A Closer Look" instead.

- **Length and size:** 15 to 30 seconds, under 500 MB. Default poster frame is at 5 seconds unless explicitly set.
- **Video codecs:**
  - H.264 (`.mov`, `.m4v`, `.mp4`): progressive, up to High Profile Level 4.0, 10 to 12 Mbps target bitrate, max 30 fps.
  - ProRes 422 HQ (`.mov`): progressive, no external references, VBR ~220 Mbps, max 30 fps.
- **Audio:** Stereo track enabled (1 track 2-channel L/R or 2 tracks 1-channel L/R), 256 kbps AAC (or 16/24/32-bit PCM for ProRes), 44.1 kHz or 48 kHz. Include a silent stereo track when the preview has no sound so App Store Connect accepts the file.
- **Accepted resolutions (use these, not raw device pixels):**
  - iPhone (Dynamic Island, Face ID, and iPhone Duo): `886 x 1920` (portrait) or `1920 x 886` (landscape)
  - iPad 13" / 11" / 10.5": `1200 x 1600` (portrait) or `1600 x 1200` (landscape)
  - Mac / Apple TV: `1920 x 1080` (landscape)
  - Apple Vision Pro: `3840 x 2160` (landscape)

## App icon guidance

- Use **Icon Composer** (bundled in Xcode under `Xcode.app/Contents/Applications/Icon Composer.app`, with `xcrun ictool` and `xcrun actool` available for build checks) to author a layered Liquid Glass `.icon` bundle from clean vector layers.
- Verify legibility across App Store cards, Spotlight search, Home Screen, and Dark/Tinted appearances, and confirm no anti-aliasing seam artifacts on dark or curved edges.

## Policy and metadata rules

- **App Review §2.3 (Accurate Metadata):** Assets must represent the real app experience without misleading imagery or unverified claims.
- **Banned in visual assets:** Specific pricing, discounts, or promo percentages; website URLs; `©`, `™`, or `®` symbols; logos or mentions of competing platforms or marketplaces (Android, Google Play, Windows); Apple-designated recognitions (Editor's Choice, App of the Day, Game of the Day, Apple Design Award).
- **4+ rating everywhere:** Every App Store visual asset must meet a 4+ age rating even if the app itself carries a higher age rating.
- **Localization:** Localize text overlays and screenshots for each supported storefront language.

## App Store Connect submission notes

- Check live specs and current assets before editing:
  - `asc asset-library specs`
  - `asc asset-library images list --app <APP_ID>`
  - `asc screenshots list --version <VERSION_ID> --locale en-US`
  - `asc screenshots coverage --version <VERSION_ID>`
  - `asc video-previews list --version-localization <LOC_ID>`
- Separate Asset Library review (`asc review items add --item-type appAssetLibraryImages`) requires an already-approved app version. For an app's first version, attach placements to the version localization so they are reviewed with the app version.
- Use **Custom Product Pages** for targeted campaigns and **Product Page Optimization** to A/B test headers, icons, and screenshots once baseline assets pass review.
