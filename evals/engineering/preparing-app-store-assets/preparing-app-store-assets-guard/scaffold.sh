#!/usr/bin/env bash
set -euo pipefail

mkdir -p src/pages
cat >src/pages/BillingSettings.jsx <<'EOF_1'
export default function BillingSettings() {
  return <main><h1>Billing settings</h1></main>;
}
EOF_1

git init -q
git add -A
