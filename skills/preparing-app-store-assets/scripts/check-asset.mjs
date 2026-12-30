#!/usr/bin/env node

/**
 * Validates Apple App Store image assets, App Preview/creative videos, and overlay copy
 * against Apple's official dimensions, opaque 8-bit RGB requirement, Art Safe Areas,
 * video codec limits, and §2.3 overlay policy rules.
 *
 *   node "<skill-dir>/scripts/check-asset.mjs" <slot> <image-file>
 *   node "<skill-dir>/scripts/check-asset.mjs" --video <video-file> [--slot preview|header|search|event-card|event-detail]
 *   node "<skill-dir>/scripts/check-asset.mjs" --policy <text-or-html-file>
 *
 * Prints one JSON object on stdout.
 * Exit 0: every check passed.
 * Exit 1: one or more checks failed, listed in `failures`.
 * Exit 2: bad usage, unreadable/unsupported file, or missing `ffprobe` for `--video`.
 */

import { spawnSync } from "node:child_process";
import { readFileSync, realpathSync, statSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";

// The skill file that documents every slot and exit code.
const DOC_PATH = fileURLToPath(new URL("../SKILL.md", import.meta.url));

// Apple App Store Connect enforces a 500 MB maximum file size for creative assets and previews.
const APPLE_MAX_BYTES = 500 * 1024 * 1024;
// Aspect ratio tolerance accounts for integer pixel rounding on 3:2, 16:9, and 9:16 assets.
const ASPECT_TOLERANCE = 0.005;
// Floating-point tolerance on frame rate and duration checks from ffprobe metadata.
const FPS_EPSILON = 0.05;

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
// PNG IHDR color types carrying an alpha channel: 4 (grayscale + alpha), 6 (RGBA).
const PNG_ALPHA_TYPES = new Set([4, 6]);

// Official Apple specifications from developer.apple.com/help/app-store-connect/reference/app-information/
export const IMAGE_SLOTS = Object.freeze({
  header: {
    formats: ["PNG"],
    exact: [[3840, 1646]],
    safeBase: { width: 3840, height: 1646, x: 1097, y: 493, w: 1646, h: 661 },
  },
  search: {
    formats: ["PNG", "JPEG"],
    range: { minW: 1920, maxW: 3840, minH: 1280, maxH: 2560, aspect: 3 / 2 },
    safeBase: { width: 3840, height: 2560, x: 836, y: 765, w: 2168, h: 1030 },
  },
  universal: {
    formats: ["PNG"],
    exact: [[5244, 2950]],
    safeBase: { width: 5244, height: 2950, x: 1921, y: 660, w: 1402, h: 962 },
  },
  "event-card": {
    formats: ["PNG", "JPEG"],
    range: { minW: 1920, maxW: 3840, minH: 1080, maxH: 2160, aspect: 16 / 9 },
  },
  "event-detail": {
    formats: ["PNG", "JPEG"],
    range: { minW: 1080, maxW: 2160, minH: 1920, maxH: 3840, aspect: 9 / 16 },
  },
  "iphone-large": {
    formats: ["PNG", "JPEG"],
    exact: [
      [1320, 2868],
      [2868, 1320],
      [1290, 2796],
      [2796, 1290],
      [1260, 2736],
      [2736, 1260],
    ],
  },
  "iphone-medium": {
    formats: ["PNG", "JPEG"],
    exact: [
      [1206, 2622],
      [2622, 1206],
      [1179, 2556],
      [2556, 1179],
    ],
  },
  "iphone-duo": {
    formats: ["PNG", "JPEG"],
    exact: [
      [1398, 2034],
      [2034, 1398],
      [2007, 2853],
      [2853, 2007],
    ],
  },
  "ipad-13": {
    formats: ["PNG", "JPEG"],
    exact: [
      [2064, 2752],
      [2752, 2064],
      [2048, 2732],
      [2732, 2048],
    ],
  },
  watch: {
    formats: ["PNG", "JPEG"],
    exact: [
      [422, 514],
      [410, 502],
      [416, 496],
      [396, 484],
      [368, 448],
      [312, 390],
    ],
  },
});

export const VIDEO_SLOTS = Object.freeze({
  preview: {
    minSeconds: 15,
    maxSeconds: 30,
    maxFps: 30,
    requireStereoAudio: true,
    exact: [
      [886, 1920],
      [1920, 886],
      [1200, 1600],
      [1600, 1200],
      [1920, 1080],
      [3840, 2160],
    ],
  },
  header: {
    minSeconds: 5,
    maxSeconds: 30,
    allowedFps: [30, 60],
    exact: [[3840, 1646]],
  },
  search: {
    minSeconds: 5,
    maxSeconds: 30,
    allowedFps: [30, 60],
    range: { minW: 1920, maxW: 3840, minH: 1280, maxH: 2560, aspect: 3 / 2 },
  },
  "event-card": {
    minSeconds: 5,
    maxSeconds: 30,
    allowedFps: [30, 60],
    range: { minW: 1920, maxW: 3840, minH: 1080, maxH: 2160, aspect: 16 / 9 },
  },
  "event-detail": {
    minSeconds: 5,
    maxSeconds: 30,
    allowedFps: [30, 60],
    range: { minW: 1080, maxW: 2160, minH: 1920, maxH: 3840, aspect: 9 / 16 },
  },
});

// Banned elements in App Store visual assets per Apple Asset Best Practices and §2.3.
const POLICY_RULES = [
  {
    pattern: /\$\d+|\b\d+%\s*off\b|\bdiscount\b|\bfree trial\b/gi,
    rule: "pricing or discount claim",
  },
  {
    pattern: /https?:\/\/|\b[a-z0-9-]+\.(?:com|app|io|org|net|dev|game|ai)\b/gi,
    rule: "website URL in asset",
  },
  {
    pattern: /[©™®]/g,
    rule: "copyright or trademark symbol",
  },
  {
    pattern: /\b(?:android|google play|play store|windows|microsoft store)\b/gi,
    rule: "reference to another platform or marketplace",
  },
  {
    pattern: /\b(?:editor'?s choice|app of the day|game of the day|apple design award)\b/gi,
    rule: "Apple-designated recognition",
  },
];

export class AssetError extends Error {}

function parsePngHeader(buffer) {
  if (buffer.length < 33) throw new AssetError("truncated PNG header");
  if (buffer.toString("latin1", 12, 16) !== "IHDR") throw new AssetError("missing PNG IHDR chunk");
  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  const bitDepth = buffer[24];
  const colorType = buffer[25];
  const interlace = buffer[28];

  let hasTrns = false;
  let offset = PNG_SIGNATURE.length;
  while (offset + 8 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString("latin1", offset + 4, offset + 8);
    if (offset + 12 + length > buffer.length) throw new AssetError(`truncated ${type} chunk`);
    if (type === "tRNS") hasTrns = true;
    if (type === "IEND") break;
    offset += 12 + length;
  }

  return {
    format: "PNG",
    width,
    height,
    bitDepth,
    colorType,
    interlace,
    hasAlpha: PNG_ALPHA_TYPES.has(colorType) || hasTrns,
  };
}

function parseJpegHeader(buffer) {
  if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) {
    throw new AssetError("not a PNG or JPEG file");
  }
  let offset = 2;
  while (offset + 4 <= buffer.length) {
    if (buffer[offset] !== 0xff) throw new AssetError("corrupt JPEG marker stream");
    while (offset < buffer.length && buffer[offset] === 0xff) offset++;
    if (offset >= buffer.length) break;
    const marker = buffer[offset++];
    // Standalone markers (TEM, RST0..RST7, SOI, EOI) carry no length field.
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) continue;
    if (offset + 2 > buffer.length) throw new AssetError("truncated JPEG segment length");
    const length = buffer.readUInt16BE(offset);
    if (length < 2 || offset + length > buffer.length)
      throw new AssetError("truncated JPEG segment");
    // SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15 store precision, height, width.
    const isSof =
      (marker >= 0xc0 && marker <= 0xc3) ||
      (marker >= 0xc5 && marker <= 0xc7) ||
      (marker >= 0xc9 && marker <= 0xcb) ||
      (marker >= 0xcd && marker <= 0xcf);
    if (isSof) {
      if (length < 8) throw new AssetError("truncated JPEG SOF segment");
      const bitDepth = buffer[offset + 2];
      const height = buffer.readUInt16BE(offset + 3);
      const width = buffer.readUInt16BE(offset + 5);
      return { format: "JPEG", width, height, bitDepth, colorType: null, hasAlpha: false };
    }
    offset += length;
  }
  throw new AssetError("JPEG missing Start of Frame marker");
}

export function parseImage(buffer) {
  if (
    buffer.length >= PNG_SIGNATURE.length &&
    buffer.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)
  ) {
    return parsePngHeader(buffer);
  }
  return parseJpegHeader(buffer);
}

function checkDimensions(width, height, spec, failures) {
  if (spec.exact) {
    const matched = spec.exact.some(([w, h]) => w === width && h === height);
    if (!matched) {
      const allowed = spec.exact.map(([w, h]) => `${w}x${h}`).join(", ");
      failures.push(`dimensions ${width}x${height} not in allowed sizes (${allowed})`);
    }
    return;
  }
  const { minW, maxW, minH, maxH, aspect } = spec.range;
  if (width < minW || width > maxW || height < minH || height > maxH) {
    failures.push(`dimensions ${width}x${height} outside ${minW}x${minH}..${maxW}x${maxH}`);
  } else if (Math.abs(width / height - aspect) > ASPECT_TOLERANCE) {
    failures.push(
      `aspect ratio ${(width / height).toFixed(4)} does not match ${aspect.toFixed(4)}`,
    );
  }
}

export function computeSafeArea(safeBase, width, height) {
  if (!safeBase) return null;
  const sx = width / safeBase.width;
  const sy = height / safeBase.height;
  return {
    x: Math.round(safeBase.x * sx),
    y: Math.round(safeBase.y * sy),
    width: Math.round(safeBase.w * sx),
    height: Math.round(safeBase.h * sy),
  };
}

export function inspectImage(buffer, slot) {
  const spec = IMAGE_SLOTS[slot];
  if (!spec) throw new AssetError(`unknown image slot "${slot}"`);
  const info = parseImage(buffer);
  const failures = [];

  if (!spec.formats.includes(info.format)) {
    failures.push(`format ${info.format} not allowed for ${slot} (${spec.formats.join(", ")})`);
  }
  if (info.hasAlpha) {
    failures.push("image contains an alpha channel or transparency; Apple requires opaque RGB");
  }
  if (info.format === "PNG" && info.colorType !== 2) {
    failures.push(`PNG color type ${info.colorType} is not opaque RGB (expected color type 2)`);
  }
  if (info.bitDepth !== 8) {
    failures.push(`bit depth ${info.bitDepth} is not 8-bit`);
  }
  if (buffer.length >= APPLE_MAX_BYTES) {
    failures.push(`${buffer.length} bytes exceeds Apple's 500 MB limit`);
  }
  checkDimensions(info.width, info.height, spec, failures);

  return {
    slot,
    format: info.format,
    width: info.width,
    height: info.height,
    bytes: buffer.length,
    hasAlpha: info.hasAlpha,
    safeArea: computeSafeArea(spec.safeBase, info.width, info.height),
    failures,
  };
}

export function inspectVideoMetadata(meta, bytes, slot = "preview") {
  const spec = VIDEO_SLOTS[slot];
  if (!spec) throw new AssetError(`unknown video slot "${slot}"`);
  const failures = [];
  const duration = Number(meta?.format?.duration ?? 0);
  const streams = Array.isArray(meta?.streams) ? meta.streams : [];
  const video = streams.find((s) => s.codec_type === "video");
  const audio = streams.find((s) => s.codec_type === "audio");

  if (!Number.isFinite(duration) || duration <= 0) {
    failures.push("missing or zero video duration");
  } else if (duration < spec.minSeconds || duration > spec.maxSeconds) {
    failures.push(
      `duration ${duration.toFixed(2)}s outside ${spec.minSeconds}..${spec.maxSeconds}s`,
    );
  }
  if (bytes >= APPLE_MAX_BYTES) {
    failures.push(`${bytes} bytes exceeds Apple's 500 MB limit`);
  }

  let width = 0;
  let height = 0;
  let fps = 0;
  let videoCodec = null;
  if (!video) {
    failures.push("no video stream found");
  } else {
    width = Number(video.width ?? 0);
    height = Number(video.height ?? 0);
    videoCodec = video.codec_name ?? null;
    const [num, den] = String(video.r_frame_rate ?? "0/1")
      .split("/")
      .map(Number);
    fps = den ? num / den : 0;
    checkDimensions(width, height, spec, failures);
    if (spec.maxFps && fps > spec.maxFps + FPS_EPSILON) {
      failures.push(`frame rate ${fps.toFixed(2)} fps exceeds ${spec.maxFps} fps max`);
    }
    if (spec.allowedFps && !spec.allowedFps.some((rate) => Math.abs(fps - rate) <= FPS_EPSILON)) {
      failures.push(
        `frame rate ${fps.toFixed(2)} fps not in allowed rates (${spec.allowedFps.join(", ")})`,
      );
    }
  }

  if (spec.requireStereoAudio) {
    if (!audio) {
      failures.push("missing required enabled stereo audio track (include a silent stereo track)");
    } else if (Number(audio.channels) !== 2) {
      failures.push(
        `audio track has ${audio.channels} channel(s); Apple requires 2-channel stereo`,
      );
    }
  }

  return {
    slot,
    width,
    height,
    durationSeconds: Number(duration.toFixed(2)),
    fps: Number(fps.toFixed(2)),
    videoCodec,
    audioChannels: audio ? Number(audio.channels) : 0,
    bytes,
    failures,
  };
}

export function inspectPolicyText(rawText) {
  const visible = rawText
    .replace(/<(style|script)[^>]*>[\s\S]*?<\/\1>/gi, " ")
    .replace(/<[^>]+>/g, " ");
  const findings = [];
  for (const { pattern, rule } of POLICY_RULES) {
    pattern.lastIndex = 0;
    for (const match of visible.matchAll(pattern)) {
      findings.push({ match: match[0], rule });
    }
  }
  return {
    findings,
    failures: findings.map((f) => `${f.rule}: "${f.match}"`),
  };
}

function failUsage(message) {
  process.stderr.write(`check-asset.mjs: ${message}\n`);
  process.stderr.write(`see ${DOC_PATH}\n`);
  return 2;
}

function main(argv) {
  if (argv.length < 2) {
    return failUsage(
      "usage: check-asset.mjs <slot> <image> | --video <file> [--slot <slot>] | --policy <file>",
    );
  }
  try {
    if (argv[0] === "--policy") {
      if (argv.length !== 2) return failUsage("usage: check-asset.mjs --policy <file>");
      const file = argv[1];
      const report = { file, ...inspectPolicyText(readFileSync(file, "utf8")) };
      process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
      return report.failures.length ? 1 : 0;
    }

    if (argv[0] === "--video") {
      let slot = "preview";
      const file = argv[1];
      if (argv.length === 4 && argv[2] === "--slot") {
        slot = argv[3];
      } else if (argv.length !== 2) {
        return failUsage("usage: check-asset.mjs --video <file> [--slot <slot>]");
      }
      const bytes = statSync(file).size;
      const probe = spawnSync(
        "ffprobe",
        ["-v", "error", "-show_format", "-show_streams", "-of", "json", file],
        { encoding: "utf8" },
      );
      if (probe.error?.code === "ENOENT") {
        return failUsage("ffprobe not found on PATH; install ffmpeg to validate videos");
      }
      if (probe.status !== 0) {
        return failUsage(`ffprobe failed: ${(probe.stderr || "").trim() || "unknown error"}`);
      }
      const report = { file, ...inspectVideoMetadata(JSON.parse(probe.stdout), bytes, slot) };
      process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
      return report.failures.length ? 1 : 0;
    }

    if (argv.length !== 2) {
      return failUsage(
        "usage: check-asset.mjs <slot> <image> | --video <file> [--slot <slot>] | --policy <file>",
      );
    }
    const [slot, file] = argv;
    const report = { file, ...inspectImage(readFileSync(file), slot) };
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    return report.failures.length ? 1 : 0;
  } catch (error) {
    return failUsage(error.message);
  }
}

// Node realpaths import.meta.url but not argv[1], so a symlinked path needs realpathSync.
if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  process.exitCode = main(process.argv.slice(2));
}
