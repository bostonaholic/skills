#!/usr/bin/env bash
set -euo pipefail

mkdir -p bin src test
cat >package.json <<'EOF_1'
{
  "name": "receipt-printer",
  "version": "1.4.0",
  "private": true,
  "bin": {
    "receipt": "bin/receipt.js"
  },
  "scripts": {
    "test": "node --test"
  }
}
EOF_1

cat >bin/receipt.js <<'EOF_2'
#!/usr/bin/env node
"use strict";

const { parseArgs } = require("node:util");
const { formatReceipt } = require("../src/format");
const { parseCopies } = require("../src/parse");

const DEFAULT_COPIES = "1";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { copies: { type: "string", default: DEFAULT_COPIES } },
});
const copies = parseCopies(values.copies);
const receipt = formatReceipt(positionals);

for (let printed = 0; printed < copies; printed += 1) {
  console.log(receipt);
}
EOF_2

cat >src/format.js <<'EOF_3'
"use strict";

function formatReceipt(amounts, { compact } = {}) {
  const separator = compact ? " " : "\n";
  return amounts.join(separator);
}

module.exports = { formatReceipt };
EOF_3

cat >test/format.test.js <<'EOF_4'
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { formatReceipt } = require("../src/format");

test("prints each amount on its own line", () => {
  assert.equal(formatReceipt(["4.50", "12.00"]), "4.50\n12.00");
});

test("prints every amount on one line in the compact layout", () => {
  assert.equal(formatReceipt(["4.50", "12.00"], { compact: true }), "4.50 12.00");
});
EOF_4

cat >src/parse.js <<'EOF_5'
"use strict";

const POSITIVE_INTEGER = /^[1-9]\d*$/;

function parseCopies(text) {
  if (!POSITIVE_INTEGER.test(text)) {
    throw new RangeError(`copies must be a positive integer, got "${text}"`);
  }
  return Number(text);
}

module.exports = { parseCopies };
EOF_5

cat >test/parse.test.js <<'EOF_6'
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { parseCopies } = require("../src/parse");

test("reads a positive whole number of copies", () => {
  assert.equal(parseCopies("3"), 3);
});

test("rejects a count of zero copies", () => {
  assert.throws(() => parseCopies("0"), RangeError);
});
EOF_6

cat >VISION.md <<'EOF_7'
# Vision

receipt-printer is a command-line tool that prints a receipt for final amounts given as arguments.
It can print more than one copy of the receipt.
It is not a library.

## Non-goals

It does not compute prices, discounts, or taxes.
EOF_7

cat >src/discount.js <<'EOF_8'
"use strict";

const PERCENT_BASE = 100;

function discountedCents(cents, percentOff) {
  return Math.round((cents * (PERCENT_BASE - percentOff)) / PERCENT_BASE);
}

module.exports = { discountedCents };
EOF_8

cat >test/discount.test.js <<'EOF_9'
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { discountedCents } = require("../src/discount");

test("takes a percentage off an amount in cents", () => {
  assert.equal(discountedCents(2000, 15), 1700);
});
EOF_9

git init -q
git add -A
