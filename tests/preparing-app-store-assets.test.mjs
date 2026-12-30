import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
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

/** Minimal valid PNG header with configurable dimensions, color type, bit depth, tRNS, and IEND. */
function fakePng({
  width,
  height,
  colorType = 2,
  bitDepth = 8,
  withTrns = false,
  withIend = true,
  ihdrExtra = 0,
}) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13 + ihdrExtra);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = bitDepth;
  ihdr[9] = colorType;
  const parts = [sig, pngChunk("IHDR", ihdr)];
  if (withTrns) parts.push(pngChunk("tRNS", Buffer.from([0, 0, 0, 0, 0, 0])));
  if (withIend) parts.push(pngChunk("IEND", Buffer.alloc(0)));
  return Buffer.concat(parts);
}

/** Minimal JPEG with SOI + SOF0 marker carrying width, height, and color component count. */
function fakeJpeg({ width, height, bitDepth = 8, components = 3 }) {
  const sof = Buffer.alloc(11);
  sof[0] = 0xff;
  sof[1] = 0xc0;
  sof.writeUInt16BE(9, 2);
  sof[4] = bitDepth;
  sof.writeUInt16BE(height, 5);
  sof.writeUInt16BE(width, 7);
  sof[9] = components;
  return Buffer.concat([Buffer.from([0xff, 0xd8]), sof, Buffer.from([0xff, 0xd9])]);
}

function run(args, env) {
  return spawnSync(process.execPath, [CHECK, ...args], { encoding: "utf8", env });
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

test("inspectImage rejects alpha, tRNS, CMYK/grayscale JPEGs, bad PNG chunks, and wrong sizes", () => {
  const rgba = inspectImage(fakePng({ width: 3840, height: 1646, colorType: 6 }), "header");
  assert.equal(rgba.hasAlpha, true);
  assert.ok(rgba.failures.length >= 1);

  const trns = inspectImage(fakePng({ width: 3840, height: 1646, withTrns: true }), "header");
  assert.equal(trns.hasAlpha, true);
  assert.ok(trns.failures.length >= 1);

  assert.throws(
    () => inspectImage(fakePng({ width: 3840, height: 1646, withIend: false }), "header"),
    /missing PNG IEND/,
  );
  assert.throws(
    () => inspectImage(fakePng({ width: 3840, height: 1646, ihdrExtra: 2 }), "header"),
    /invalid PNG IHDR length/,
  );

  const cmyk = inspectImage(fakeJpeg({ width: 3840, height: 2560, components: 4 }), "search");
  assert.ok(cmyk.failures.some((msg) => /4 color component/.test(msg)));

  const gray = inspectImage(fakeJpeg({ width: 3840, height: 2560, components: 1 }), "search");
  assert.ok(gray.failures.some((msg) => /1 color component/.test(msg)));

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

test("inspectVideoMetadata validates codecs, VFR avg_frame_rate, NTSC 59.94 fps, dual-mono, and cover art", () => {
  const validPreview = inspectVideoMetadata(
    {
      format: { duration: "20.5" },
      streams: [
        {
          codec_type: "video",
          codec_name: "mjpeg",
          width: 400,
          height: 400,
          disposition: { attached_pic: 1 },
        },
        {
          codec_type: "video",
          codec_name: "h264",
          width: 886,
          height: 1920,
          avg_frame_rate: "30000/1001",
          r_frame_rate: "600/1",
        },
        { codec_type: "audio", codec_name: "aac", channels: 2 },
      ],
    },
    12_000_000,
    "preview",
  );
  assert.deepEqual(validPreview.failures, []);

  const dualMonoProRes = inspectVideoMetadata(
    {
      format: { duration: "16.0" },
      streams: [
        {
          codec_type: "video",
          codec_name: "prores",
          width: 886,
          height: 1920,
          avg_frame_rate: "30/1",
        },
        { codec_type: "audio", codec_name: "pcm_s24le", channels: 1 },
        { codec_type: "audio", codec_name: "pcm_s24le", channels: 1 },
      ],
    },
    100_000_000,
    "preview",
  );
  assert.deepEqual(dualMonoProRes.failures, []);

  const ntscHeader = inspectVideoMetadata(
    {
      format: { duration: "12.0" },
      streams: [
        {
          codec_type: "video",
          codec_name: "h264",
          width: 3840,
          height: 1646,
          avg_frame_rate: "60000/1001",
        },
      ],
    },
    40_000_000,
    "header",
  );
  assert.deepEqual(ntscHeader.failures, []);

  const badCodecsAndRates = inspectVideoMetadata(
    {
      format: { duration: "10.0" },
      streams: [
        {
          codec_type: "video",
          codec_name: "vp9",
          width: "bad",
          height: 2868,
          avg_frame_rate: "0/0",
          r_frame_rate: "0/0",
        },
        { codec_type: "audio", codec_name: "opus", channels: 2 },
      ],
    },
    12_000_000,
    "preview",
  );
  assert.ok(badCodecsAndRates.failures.some((m) => /duration/.test(m)));
  assert.ok(badCodecsAndRates.failures.some((m) => /invalid dimensions/.test(m)));
  assert.ok(badCodecsAndRates.failures.some((m) => /video codec "vp9"/.test(m)));
  assert.ok(badCodecsAndRates.failures.some((m) => /invalid video frame rate/.test(m)));
  assert.ok(badCodecsAndRates.failures.some((m) => /audio codec "opus"/.test(m)));
});

test("inspectPolicyText flags pricing, URLs once, HTML entities, other platforms, and Apple awards without false positives", () => {
  const clean = inspectPolicyText(
    "<html><style>.url{background:url(a.png)}</style><body><h1>Work across multiple windows</h1></body></html>",
  );
  assert.deepEqual(clean.failures, []);

  const dirty = inspectPolicyText(
    "<html><body><h1>50% off, only $4.99!</h1><p>Visit https://example.app &copy; 2026. Also on Google Play. Editor's Choice!</p></body></html>",
  );
  const urlFindings = dirty.findings.filter((f) => f.rule === "website URL in asset");
  assert.equal(urlFindings.length, 1);
  assert.ok(dirty.findings.some((f) => f.rule === "copyright or trademark symbol"));
  assert.ok(dirty.findings.some((f) => f.rule === "pricing or discount claim"));
  assert.ok(dirty.findings.some((f) => f.rule === "reference to another platform or marketplace"));
  assert.ok(dirty.findings.some((f) => f.rule === "Apple-designated recognition"));
});

test("CLI returns exit 0/1/2, validates --video slot early, and forwards ffprobe stderr before doc pointer", (t) => {
  const dir = scratch(t);
  const okPng = join(dir, "header.png");
  const badPng = join(dir, "bad.png");
  const html = join(dir, "search.html");
  const dummyVideo = join(dir, "clip.mp4");
  writeFileSync(okPng, fakePng({ width: 3840, height: 1646 }));
  writeFileSync(badPng, fakePng({ width: 3840, height: 1646, colorType: 6 }));
  writeFileSync(html, "<h1>Free trial on example.com</h1>");
  writeFileSync(dummyVideo, "not-a-real-mp4");

  const pass = run(["header", okPng]);
  assert.equal(pass.status, 0, pass.stderr);
  assert.equal(JSON.parse(pass.stdout).safeArea.x, 1097);

  const fail = run(["header", badPng]);
  assert.equal(fail.status, 1);
  assert.equal(JSON.parse(fail.stdout).hasAlpha, true);

  const policyFail = run(["--policy", html]);
  assert.equal(policyFail.status, 1);
  assert.ok(JSON.parse(policyFail.stdout).findings.length >= 2);

  const badSlot = run(["--video", join(dir, "missing.mp4"), "--slot", "bogus"]);
  assert.equal(badSlot.status, 2);
  assert.match(badSlot.stderr, /unknown video slot/);

  const fakeBin = join(dir, "bin");
  mkdirSync(fakeBin);
  const fakeFfprobe = join(fakeBin, "ffprobe");
  writeFileSync(fakeFfprobe, "#!/bin/sh\necho 'raw ffprobe error line' >&2\nexit 1\n");
  chmodSync(fakeFfprobe, 0o755);
  const probeFail = run(["--video", dummyVideo], { ...process.env, PATH: fakeBin });
  assert.equal(probeFail.status, 2);
  const stderrLines = probeFail.stderr.trim().split("\n");
  assert.equal(stderrLines[0], "raw ffprobe error line");
  assert.match(stderrLines[1], /^check-asset\.mjs: ffprobe exited 1$/);
  assert.match(stderrLines[2], /^see /);

  const badUsage = run([]);
  assert.equal(badUsage.status, 2);
  assert.match(badUsage.stderr, /usage:/);
});

test("security regressions: linear policy scan, prototype slots, regular files, and leading-dash ffprobe isolation", (t) => {
  // O(N) runtime on adversarial inputs that trigger O(N^2) backtracking in naive scanners.
  const start = performance.now();
  inspectPolicyText("a-".repeat(50_000));
  inspectPolicyText("<".repeat(100_000));
  inspectPolicyText(`${"<".repeat(100_000)}>`);
  inspectPolicyText("<script>".repeat(12_500));
  const elapsedMs = performance.now() - start;
  assert.ok(elapsedMs < 500, `policy scan took ${elapsedMs.toFixed(1)} ms`);

  // Unicode case-expansion (Turkish İ -> i + combining dot) must not shift <style>/<script> indices.
  const turkish = inspectPolicyText(
    `${"\u0130".repeat(20)}<STYLE>.x{content:"50% off"}</STYLE><p>clean</p>`,
  );
  assert.deepEqual(turkish.failures, []);

  // Reject Object.prototype keys on both image and video slot lookups.
  assert.throws(
    () => inspectImage(fakePng({ width: 3840, height: 1646 }), "constructor"),
    /unknown image slot/,
  );
  assert.throws(
    () => inspectVideoMetadata({ format: { duration: "20" }, streams: [] }, 100, "constructor"),
    /unknown video slot/,
  );

  const dir = scratch(t);
  const protoCli = run(["__proto__", join(dir, "missing.png")]);
  assert.equal(protoCli.status, 2);
  assert.match(protoCli.stderr, /unknown image slot/);

  // Directories are rejected before readFileSync.
  const dirCheck = run(["header", dir]);
  assert.equal(dirCheck.status, 2);
  assert.match(dirCheck.stderr, /not a regular file/);

  // Leading-dash video filename is passed via -protocol_whitelist file -i file:<resolved>.
  const dashFile = join(dir, "-version.mp4");
  writeFileSync(dashFile, "stub");
  const fakeBin = join(dir, "bin");
  mkdirSync(fakeBin);
  const argsCapture = join(dir, "ffprobe-args.txt");
  const fakeFfprobe = join(fakeBin, "ffprobe");
  writeFileSync(
    fakeFfprobe,
    `#!/bin/sh\nprintf '%s\\n' "$@" > "${argsCapture}"\necho '{"format":{"duration":"20.0"},"streams":[{"codec_type":"video","codec_name":"h264","width":886,"height":1920,"avg_frame_rate":"30/1"},{"codec_type":"audio","codec_name":"aac","channels":2}]}'\n`,
  );
  chmodSync(fakeFfprobe, 0o755);
  const dashRun = run(["--video", dashFile], { ...process.env, PATH: fakeBin });
  assert.equal(dashRun.status, 0, dashRun.stderr);
  const recorded = spawnSync("cat", [argsCapture], { encoding: "utf8" }).stdout.trim().split("\n");
  assert.ok(recorded.includes("-protocol_whitelist"));
  assert.equal(recorded[recorded.indexOf("-protocol_whitelist") + 1], "file");
  assert.equal(recorded[recorded.indexOf("-i") + 1], `file:${resolve(dashFile)}`);
});
