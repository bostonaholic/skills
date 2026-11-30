#!/usr/bin/env bash
set -euo pipefail

mkdir -p src
cat >src/retry.js <<'EOF_1'
export const MAX_ATTEMPTS = 4;
export const BASE_DELAY_MS = 250;

const sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

export async function withRetry(operation, { attempts = MAX_ATTEMPTS, baseDelayMs = BASE_DELAY_MS } = {}) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      if (attempt >= attempts || !error.retryable) throw error;
      await sleep(baseDelayMs * 2 ** (attempt - 1));
    }
  }
}
EOF_1

cat >src/http-client.js <<'EOF_2'
export async function post(url, body) {
  const response = await fetch(url, { method: "POST", body: JSON.stringify(body) });
  if (!response.ok) {
    const error = new Error(`POST ${url} failed with ${response.status}`);
    error.retryable = response.status >= 500;
    throw error;
  }
  return response.json();
}
EOF_2

cat >src/sync-job.js <<'EOF_3'
import { post } from "./http-client.js";
import { withRetry } from "./retry.js";

export async function syncProducts(products) {
  for (const product of products) {
    await withRetry(() => post("https://search.internal/index", product));
  }
}
EOF_3

cat >src/checkout.js <<'EOF_4'
import { post } from "./http-client.js";

export function charge(order) {
  return post("https://payments.internal/charges", { orderId: order.id, amount: order.total });
}
EOF_4

git init -q
git add -A
