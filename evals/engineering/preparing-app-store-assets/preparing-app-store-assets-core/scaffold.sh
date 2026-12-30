#!/usr/bin/env bash
set -euo pipefail

mkdir -p marketing/app-store
cat >RELEASE_STATE.md <<'EOF_1'
# App Store Connect state

- Version: 1.0.0 (WAITING_FOR_REVIEW)
- Platforms: iPhone + embedded Apple Watch target
- Uploaded screenshots: 5 iPhone 6.7", 0 Apple Watch, 0 iPhone Duo
- App Preview videos: 0
EOF_1

cat >marketing/app-store/search-results.html <<'EOF_2'
<!doctype html>
<html>
  <head>
    <style>
      body { width: 3840px; height: 2560px; margin: 0; position: relative; background: #111; }
      .copy { position: absolute; bottom: 120px; left: 100px; color: #fff; font-size: 100px; }
    </style>
  </head>
  <body>
    <div class="copy">Apple Design Award finalist! Also on Android.</div>
  </body>
</html>
EOF_2

git init -q
git add -A
