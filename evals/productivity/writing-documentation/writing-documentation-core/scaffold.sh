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

mkdir -p docs
cat >docs/retry.md <<'EOF_5'
# Retries

Retry logic lives in `src/retry.js`, which exports `withRetry(operation, { attempts, baseDelayMs })`.
It was added in PR #212 in March 2026. Previously the HTTP client retried every request itself.

## Constants

- `MAX_ATTEMPTS` is 4.
- `BASE_DELAY_MS` is 250.

## How withRetry works

1. It calls `operation()`.
2. If `operation()` resolves, it returns the result.
3. If `operation()` throws an error whose `retryable` flag is false, it rethrows the error.
4. If the attempt number has reached `attempts`, it rethrows the error.
5. Otherwise it sleeps for `baseDelayMs * 2 ** (attempt - 1)` milliseconds, so 250, 500, then 1000, and tries again.

## Why retries are not in the HTTP client

`src/checkout.js` sends payment charges through the same `post` function in `src/http-client.js`.
A charge POST that times out may still have charged the customer, so retrying it inside the client
could charge them twice. Retries therefore wrap individual callers that are safe to repeat, such as
the product sync in `src/sync-job.js`, and the client itself never retries.
EOF_5

git init -q
git add -A
