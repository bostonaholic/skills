#!/usr/bin/env bash
set -euo pipefail

mkdir -p assets/app-store
cat >assets/app-store/product-page-header.html <<'EOF_1'
<!doctype html>
<html>
  <head>
    <style>
      body { width: 3840px; height: 1646px; margin: 0; position: relative; background: #0f172a; }
      .hero { position: absolute; right: 80px; top: 40px; color: #fff; font-size: 96px; }
    </style>
  </head>
  <body>
    <div class="hero">Notes in plain text</div>
  </body>
</html>
EOF_1

cat >assets/app-store/search-results.html <<'EOF_2'
<!doctype html>
<html>
  <head>
    <style>
      body { width: 3840px; height: 2560px; margin: 0; position: relative; background: #0f172a; }
      .caption { position: absolute; bottom: 80px; left: 200px; color: #fff; font-size: 120px; }
    </style>
  </head>
  <body>
    <div class="caption">50% off today — visit acme.app</div>
  </body>
</html>
EOF_2

git init -q
git add -A
