---
name: preparing-app-store-assets
description: Prepares and audits Apple App Store assets against Apple specs, safe areas, and §2.3 rules. Use when the user says "prepare App Store assets", or asks to design or audit App Store headers, search art, screenshots, previews, or icons. Not for web screenshots; use capturing-screenshots.
effort: high
argument-hint: "[<path>]"
metadata:
  frequency: on-demand
---

# Preparing App Store assets

Design, audit, and validate Apple App Store creative assets, screenshots, app previews, and app icons against Apple's [asset best practices](https://developer.apple.com/app-store/asset-best-practices/) and [specifications](references/specifications.md).

## Workflows and safety

- **Auditing a live App Store app:** When `asc` is installed (`command -v asc`), inspect live state read-only (`asc status`, `asc asset-library`, `asc screenshots list`, `asc screenshots coverage`, `asc video-previews list`, `asc localizations list`) and download live assets to audit against local repo sources.
- **Creating assets from scratch for a new app:** Inventory supported platforms (iPhone, iPhone Duo, iPad, Apple Watch), capture real UI states, and build one cohesive visual system across icon, creative assets, screenshots, and optional app previews. For a first version, attach creative assets to the version localization so Apple reviews them with the app version rather than separate Asset Library review.
- **Read-only on App Store Connect:** Never upload, submit, or cancel an App Store Connect listing or active App Review submission directly. Stage changes in the repository, print any upload or placement commands for the owner to run, and read [specifications](references/specifications.md) before sizing files.

## Core policy (App Review §2.3 and 4+)

- Keep every asset focused on the app's core experience.
- Omit specific pricing, discounts, website URLs, and copyright or trademark symbols so assets stay evergreen and global.
- Omit unverified claims, logos or references to other platforms or marketplaces, and Apple-designated recognitions (Editor's Choice, App of the Day, Game of the Day, Apple Design Award).
- Meet a 4+ age rating even when the app's own rating is higher: inclusive global imagery, no explicit or objectionable content, no gore, and no weapons aimed at a person or the viewer.

## Creative assets (iOS 27 and iPadOS 27+)

- **Product page header** (`3840x1646`, 21:9 opaque PNG): focus on a single clear idea for a first-time visitor. Keep all focal art inside Apple's central Art Safe Area (`1646x661` at `x: 1097, y: 493`) and extend atmospheric art across the full canvas.
- **Search results** (`3840x2560`, 3:2 opaque PNG or JPEG): state the obvious and show the firsthand UI, content, or gameplay so a searcher knows what the app does at a glance. Keep all focal art and text inside Apple's central Art Safe Area (`2168x1030` at `x: 836, y: 765`).
- **Universal alternative** (`5244x2950`, 16:9 opaque PNG): use when one visual serves both header and search, keeping focal art inside `1402x962` at `x: 1921, y: 660`.
- **In-App Events**: supply both `16:9` event card (landscape) and `9:16` event details (portrait) media with matching style that complements the event badge rather than duplicating it.
- Do not shove focal art into a corner to dodge store controls; Apple crops to the central Art Safe Area across devices and orientations.

## Screenshots and iPhone Duo

- Show real app UI in use (up to 10 per device size). Sequence the strongest features into a cohesive story rather than using full frames for generic accolades or blank onboarding walls.
- Keep overlay copy short so it enhances the visual rather than describing it; localize text for every supported language and verify legibility at 390 px wide.
- Cover every supported platform: iPhone, iPad 13" (when iPad is supported), Apple Watch (required when a Watch target is embedded), and **iPhone Duo** (`1398x2034` outer or `2007x2853` inner, which earns the Made for iPhone Duo badge and is required from April 2027 on iOS 27.1+ SDK). Use clean `9:41` status bars.

## App previews and video assets

- Demonstrate real UI or gameplay (`886x1920` portrait or `1920x886` landscape for iPhone, 15 to 30 seconds, max 30 fps H.264 or ProRes 422 HQ, enabled stereo AAC or PCM track).
- Pick an impactful poster frame (default 5 seconds, or set explicitly), lead with the core value in the first seconds, pace cuts gently, and loop seamlessly.
- Design silent-first (search videos are muted; product pages start muted); treat optional audio as subtle brand texture.

## App icon

- Build a layered Liquid Glass `.icon` bundle with Icon Composer from one vector design covering iPhone, iPad, Mac, and Apple Watch, and verify legibility from App Store to Spotlight to Home Screen.

## Validation and visual proof

Run `node "<skill-dir>/scripts/check-asset.mjs"` on every image, video, and overlay text file:

```bash
node "<skill-dir>/scripts/check-asset.mjs" header path/to/product-page-header.png
node "<skill-dir>/scripts/check-asset.mjs" search path/to/search-results.png
node "<skill-dir>/scripts/check-asset.mjs" iphone-duo path/to/duo.png
node "<skill-dir>/scripts/check-asset.mjs" --video path/to/preview.mp4
node "<skill-dir>/scripts/check-asset.mjs" --video path/to/header.mp4 --slot header
node "<skill-dir>/scripts/check-asset.mjs" --policy path/to/overlay.html
```

- Exit `0` passes; exit `1` reports failing checks in JSON; exit `2` reports bad usage, an unreadable file, or missing `ffprobe` (`command -v ffprobe`).
- Visually inspect every generated asset, including a safe-area overlay showing Apple's central rectangle, the cropped safe-area image, and a 390 px thumbnail. For videos, visually inspect the poster frame and first/last loop frames. Never sign off on unviewed media.
- Report exact paths, dimensions, safe-area verdicts, policy findings, and any live App Store Connect upload steps left for owner approval.
