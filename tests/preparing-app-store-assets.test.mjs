import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";
import {
  computeSafeArea,
  inspectImage,
  inspectPolicyText,
  inspectVideoMetadata,
} from "../skills/preparing-app-store-assets/scripts/check-asset.mjs";

const CHECK = resolve("skills/preparing-app-store-assets/scripts/check-asset.mjs");

function scratch(t) {
  const dir = mkdtempSync(join(tmpdir(), "app-store-assets-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function pngChunk(type, data) {
  const buf = Buffer.alloc(12 + data.length);
  buf.writeUInt32BE(data.length, 0);
  buf.write(type, 4, 4, "latin1");
  data.copy(buf, 8);
  return buf;
}

/** Minimal valid PNG header with configurable dimensions, color type, bit depth, and optional tRNS. */
function fakePng({ width, height, colorType = 2, bitDepth = 8, withTrns = false }) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = bitDepth;
  ihdr[9] = colorType;
  const parts = [sig, pngChunk("IHDR", ihdr)];
  if (withTrns) parts.push(pngChunk("tRNS", Buffer.from([0, 0, 0, 0, 0, 0])));
  parts.push(pngChunk("IEND", Buffer.alloc(0)));
  return Buffer.concat(parts);
}

/** Minimal JPEG with SOI + SOF0 marker carrying width and height. */
function fakeJpeg({ width, height, bitDepth = 8 }) {
  const sof = Buffer.alloc(11);
  sof[0] = 0xff;
  sof[1] = 0xc0;
  sof.writeUInt16BE(9, 2);
  sof[4] = bitDepth;
  sof.writeUInt16BE(height, 5);
  sof.writeUInt16BE(width, 7);
  return Buffer.concat([Buffer.from([0xff, 0xd8]), sof, Buffer.from([0xff, 0xd9])]);
}

function run(args) {
  return spawnSync(process.execPath, [CHECK, ...args], { encoding: "utf8" });
}

test("inspectImage passes exact creative asset and device screenshot dimensions", () => {
  const header = inspectImage(fakePng({ width: 3840, height: 1646 }), "header");
  assert.deepEqual(header.failures, []);
  assert.deepEqual(header.safeArea, { x: 1097, y: 493, width: 1646, height: 661 });

  const search = inspectImage(fakeJpeg({ width: 1920, height: 1280 }), "search");
  assert.deepEqual(search.failures, []);
  assert.deepEqual(search.safeArea, { x: 418, y: 383, width: 1084, height: 515 });

  const duo = inspectImage(fakePng({ width: 1398, height: 2034 }), "iphone-duo");
  assert.deepEqual(duo.failures, []);

  const watch = inspectImage(fakePng({ width: 416, height: 496 }), "watch");
  assert.deepEqual(watch.failures, []);
});

test("inspectImage rejects alpha channels, tRNS transparency, JPEG headers, and wrong dimensions", () => {
  const rgba = inspectImage(fakePng({ width: 3840, height: 1646, colorType: 6 }), "header");
  assert.equal(rgba.hasAlpha, true);
  assert.ok(rgba.failures.length >= 1);

  const trns = inspectImage(fakePng({ width: 3840, height: 1646, withTrns: true }), "header");
  assert.equal(trns.hasAlpha, true);
  assert.ok(trns.failures.length >= 1);

  const jpegHeader = inspectImage(fakeJpeg({ width: 3840, height: 1646 }), "header");
  assert.ok(jpegHeader.failures.some((msg) => /format JPEG not allowed/.test(msg)));

  const badSearch = inspectImage(fakePng({ width: 3000, height: 2560 }), "search");
  assert.ok(badSearch.failures.some((msg) => /aspect ratio/.test(msg)));

  const badDuo = inspectImage(fakePng({ width: 1320, height: 2868 }), "iphone-duo");
  assert.ok(badDuo.failures.some((msg) => /not in allowed sizes/.test(msg)));
});

test("computeSafeArea scales base safe area proportionally", () => {
  assert.deepEqual(
    computeSafeArea({ width: 3840, height: 2560, x: 836, y: 765, w: 2168, h: 1030 }, 3840, 2560),
    { x: 836, y: 765, width: 2168, height: 1030 },
  );
  assert.equal(computeSafeArea(null, 1320, 2868), null);
});

test("inspectVideoMetadata validates App Preview duration, resolution, fps, and stereo audio", () => {
  const valid = inspectVideoMetadata(
    {
      format: { duration: "20.5" },
      streams: [
        { codec_type: "video", codec_name: "h264", width: 886, height: 1920, r_frame_rate: "30/1" },
        { codec_type: "audio", codec_name: "aac", channels: 2 },
      ],
    },
    12_000_000,
    "preview",
  );
  assert.deepEqual(valid.failures, []);

  const invalid = inspectVideoMetadata(
    {
      format: { duration: "10.0" },
      streams: [
        {
          codec_type: "video",
          codec_name: "h264",
          width: 1320,
          height: 2868,
          r_frame_rate: "60/1",
        },
      ],
    },
    12_000_000,
    "preview",
  );
  assert.ok(invalid.failures.some((m) => /duration/.test(m)));
  assert.ok(invalid.failures.some((m) => /not in allowed sizes/.test(m)));
  assert.ok(invalid.failures.some((m) => /exceeds 30 fps/.test(m)));
  assert.ok(invalid.failures.some((m) => /stereo audio/.test(m)));
});

test("inspectPolicyText flags pricing, URLs, symbols, other platforms, and Apple awards", () => {
  const clean = inspectPolicyText(
    "<html><style>.url{background:url(a.png)}</style><body><h1>Plan tonight's bedtime</h1></body></html>",
  );
  assert.deepEqual(clean.failures, []);

  const dirty = inspectPolicyText(
    "<html><body><h1>50% off — only $4.99!</h1><p>Visit example.app © 2026. Also on Google Play. Editor's Choice!</p></body></html>",
  );
  assert.equal(dirty.findings.length >= 5, true);
});

test("CLI returns exit 0 on pass, 1 on gate failure, and 2 on bad usage or unreadable file", (t) => {
  const dir = scratch(t);
  const okPng = join(dir, "header.png");
  const badPng = join(dir, "bad.png");
  const html = join(dir, "search.html");
  writeFileSync(okPng, fakePng({ width: 3840, height: 1646 }));
  writeFileSync(badPng, fakePng({ width: 3840, height: 1646, colorType: 6 }));
  writeFileSync(html, "<h1>Free trial on example.com</h1>");

  const pass = run(["header", okPng]);
  assert.equal(pass.status, 0, pass.stderr);
  assert.equal(JSON.parse(pass.stdout).safeArea.x, 1097);

  const fail = run(["header", badPng]);
  assert.equal(fail.status, 1);
  assert.equal(JSON.parse(fail.stdout).hasAlpha, true);

  const policyFail = run(["--policy", html]);
  assert.equal(policyFail.status, 1);
  assert.ok(JSON.parse(policyFail.stdout).findings.length >= 2);

  const badUsage = run([]);
  assert.equal(badUsage.status, 2);
  assert.match(badUsage.stderr, /usage:/);

  const missing = run(["header", join(dir, "missing.png")]);
  assert.equal(missing.status, 2);
});
