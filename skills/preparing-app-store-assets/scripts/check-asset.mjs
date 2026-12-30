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
 * Exit 2: bad usage, unreadable/unsupported file, or missing/failed `ffprobe` for `--video`.
 */

import { spawnSync } from "node:child_process";
import { readFileSync, realpathSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// The skill file that documents every slot and exit code.
const DOC_PATH = fileURLToPath(new URL("../SKILL.md", import.meta.url));

// Apple App Store Connect enforces a 500 MB maximum file size for creative assets and previews.
const APPLE_MAX_BYTES = 500 * 1024 * 1024;
// Policy text files are small HTML/SVG/Markdown sources; cap reads at 10 MB to bound memory.
const POLICY_MAX_BYTES = 10 * 1024 * 1024;
// Bound ffprobe execution time (15 s) and JSON stdout buffer (10 MB) on hostile media files.
const FFPROBE_TIMEOUT_MS = 15_000;
const FFPROBE_MAX_BUFFER = 10 * 1024 * 1024;
// Aspect ratio tolerance accounts for integer pixel rounding on 3:2, 16:9, and 9:16 assets.
const ASPECT_TOLERANCE = 0.005;
// Frame-rate tolerance covers NTSC 29.97 / 59.94 fps (60000/1001 delta 0.0599) against 30/60 targets.
const FPS_EPSILON = 0.08;

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
// PNG IHDR chunk data is always 13 bytes per the PNG specification.
const PNG_IHDR_LENGTH = 13;
// PNG specification limits width and height to positive 31-bit integers (1..2^31 - 1).
const PNG_MAX_DIMENSION = 0x7fffffff;
// PNG IHDR color types carrying an alpha channel: 4 (grayscale + alpha), 6 (RGBA).
const PNG_ALPHA_TYPES = new Set([4, 6]);
// JPEG SOF component count for RGB/YCbCr 3-channel color (1 = grayscale, 4 = CMYK).
const JPEG_RGB_COMPONENTS = 3;

// Apple App Preview accepted video and audio codecs (H.264 + AAC, or ProRes 422 HQ + AAC/PCM).
const PREVIEW_VIDEO_CODECS = new Set(["h264", "prores"]);
const PREVIEW_AUDIO_CODECS = new Set([
  "aac",
  "pcm_s16le",
  "pcm_s16be",
  "pcm_s24le",
  "pcm_s24be",
  "pcm_s32le",
  "pcm_s32be",
  "pcm_f32le",
  "pcm_f32be",
]);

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
    allowedVideoCodecs: PREVIEW_VIDEO_CODECS,
    allowedAudioCodecs: PREVIEW_AUDIO_CODECS,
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
// Domain lookbehind prevents O(N^2) backtracking on hyphenated strings.
const POLICY_RULES = [
  {
    pattern: /\$\d+|\b\d+%\s*off\b|\bdiscount\b|\bfree trial\b/gi,
    rule: "pricing or discount claim",
  },
  {
    pattern:
      /https?:\/\/[^\s"'<>]+|(?<![a-z0-9-])[a-z0-9-]+\.(?:com|app|io|org|net|dev|game|ai)\b/gi,
    rule: "website URL in asset",
  },
  {
    pattern: /[©™®]/g,
    rule: "copyright or trademark symbol",
  },
  {
    pattern:
      /\b(?:android|google play|play store|microsoft windows|windows pc|windows store|microsoft store)\b/gi,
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
  const ihdrLength = buffer.readUInt32BE(8);
  if (ihdrLength !== PNG_IHDR_LENGTH) {
    throw new AssetError(`invalid PNG IHDR length ${ihdrLength} (expected ${PNG_IHDR_LENGTH})`);
  }
  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  if (width < 1 || width > PNG_MAX_DIMENSION || height < 1 || height > PNG_MAX_DIMENSION) {
    throw new AssetError(`invalid PNG dimensions ${width}x${height}`);
  }
  const bitDepth = buffer[24];
  const colorType = buffer[25];
  const interlace = buffer[28];

  let hasTrns = false;
  let sawIend = false;
  let offset = PNG_SIGNATURE.length;
  while (offset + 8 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString("latin1", offset + 4, offset + 8);
    if (offset + 12 + length > buffer.length) throw new AssetError(`truncated ${type} chunk`);
    if (type === "tRNS") hasTrns = true;
    if (type === "IEND") {
      sawIend = true;
      break;
    }
    offset += 12 + length;
  }
  if (!sawIend) throw new AssetError("missing PNG IEND chunk");

  return {
    format: "PNG",
    width,
    height,
    bitDepth,
    colorType,
    components: colorType === 2 ? 3 : null,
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
    // SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15 store precision, height, width, components.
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
      const components = buffer[offset + 7];
      return {
        format: "JPEG",
        width,
        height,
        bitDepth,
        colorType: null,
        components,
        hasAlpha: false,
      };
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
  if (!Number.isInteger(width) || width <= 0 || !Number.isInteger(height) || height <= 0) {
    failures.push(`invalid dimensions ${width}x${height}`);
    return;
  }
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
  if (!Object.hasOwn(IMAGE_SLOTS, slot)) throw new AssetError(`unknown image slot "${slot}"`);
  const spec = IMAGE_SLOTS[slot];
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
  if (info.format === "JPEG" && info.components !== JPEG_RGB_COMPONENTS) {
    failures.push(
      `JPEG has ${info.components} color component(s); Apple requires ${JPEG_RGB_COMPONENTS}-component RGB`,
    );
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

function parseFrameRate(raw) {
  if (typeof raw !== "string") return 0;
  const parts = raw.split("/");
  if (parts.length !== 2) {
    const value = Number(raw);
    return Number.isFinite(value) && value > 0 ? value : 0;
  }
  const num = Number(parts[0]);
  const den = Number(parts[1]);
  if (!Number.isFinite(num) || !Number.isFinite(den) || num <= 0 || den <= 0) return 0;
  return num / den;
}

export function inspectVideoMetadata(meta, bytes, slot = "preview") {
  if (!Object.hasOwn(VIDEO_SLOTS, slot)) throw new AssetError(`unknown video slot "${slot}"`);
  const spec = VIDEO_SLOTS[slot];
  const failures = [];
  const duration = Number(meta?.format?.duration ?? 0);
  const streams = Array.isArray(meta?.streams) ? meta.streams : [];
  const video = streams.find((s) => s.codec_type === "video" && !s.disposition?.attached_pic);
  const audioStreams = streams.filter((s) => s.codec_type === "audio");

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
    width = Number(video.width);
    height = Number(video.height);
    videoCodec = video.codec_name ?? null;
    // Prefer avg_frame_rate for VFR iOS/QuickTime captures, falling back to r_frame_rate.
    fps = parseFrameRate(video.avg_frame_rate) || parseFrameRate(video.r_frame_rate);
    checkDimensions(width, height, spec, failures);
    if (spec.allowedVideoCodecs && !spec.allowedVideoCodecs.has(videoCodec)) {
      failures.push(
        `video codec "${videoCodec ?? "unknown"}" not allowed (${[...spec.allowedVideoCodecs].join(", ")})`,
      );
    }
    if (!Number.isFinite(fps) || fps <= 0) {
      failures.push("missing or invalid video frame rate");
    } else {
      if (spec.maxFps && fps > spec.maxFps + FPS_EPSILON) {
        failures.push(`frame rate ${fps.toFixed(2)} fps exceeds ${spec.maxFps} fps max`);
      }
      if (spec.allowedFps && !spec.allowedFps.some((rate) => Math.abs(fps - rate) <= FPS_EPSILON)) {
        failures.push(
          `frame rate ${fps.toFixed(2)} fps not in allowed rates (${spec.allowedFps.join(", ")})`,
        );
      }
    }
  }

  const totalAudioChannels = audioStreams.reduce(
    (sum, s) => sum + (Number.isInteger(Number(s.channels)) ? Number(s.channels) : 0),
    0,
  );
  if (spec.requireStereoAudio) {
    const hasStereoTrack = audioStreams.some((s) => Number(s.channels) === 2);
    const hasDualMono = audioStreams.filter((s) => Number(s.channels) === 1).length >= 2;
    if (!audioStreams.length) {
      failures.push("missing required enabled stereo audio track (include a silent stereo track)");
    } else if (!hasStereoTrack && !hasDualMono) {
      failures.push(
        `audio has ${totalAudioChannels} channel(s) across ${audioStreams.length} stream(s); Apple requires 2-channel stereo or two 1-channel L/R tracks`,
      );
    } else if (spec.allowedAudioCodecs) {
      for (const stream of audioStreams) {
        const codec = stream.codec_name ?? "unknown";
        if (!spec.allowedAudioCodecs.has(codec)) {
          failures.push(`audio codec "${codec}" not allowed (expected AAC or PCM)`);
        }
      }
    }
  }

  return {
    slot,
    width: Number.isFinite(width) ? width : 0,
    height: Number.isFinite(height) ? height : 0,
    durationSeconds: Number.isFinite(duration) ? Number(duration.toFixed(2)) : 0,
    fps: Number(fps.toFixed(2)),
    videoCodec,
    audioChannels: totalAudioChannels,
    bytes,
    failures,
  };
}

/** Linear O(N) HTML tag and <style>/<script> stripper that avoids regex backtracking. */
function stripMarkupLinear(text) {
  // ASCII-only lowercasing preserves 1:1 UTF-16 indices (e.g. Turkish İ expands under toLowerCase).
  const lower = text.replace(/[A-Z]/g, (c) => String.fromCharCode(c.charCodeAt(0) | 32));
  const out = [];
  let i = 0;
  const n = text.length;
  while (i < n) {
    let open = text.indexOf("<", i);
    if (open === -1) {
      out.push(text.slice(i));
      break;
    }
    if (open > i) out.push(text.slice(i, open));
    const close = text.indexOf(">", open + 1);
    if (close === -1) {
      out.push(text.slice(open));
      break;
    }
    const lastLt = text.lastIndexOf("<", close - 1);
    if (lastLt > open) {
      // Unclosed '<' run before a tag: keep literal prefix in one slice and jump to innermost '<'.
      out.push(text.slice(open, lastLt));
      open = lastLt;
    }
    const tagHead = lower.slice(open + 1, close).trimStart();
    if (tagHead.startsWith("style") && (tagHead.length === 5 || /[\s/>]/.test(tagHead[5]))) {
      const end = lower.indexOf("</style", close + 1);
      if (end === -1) break;
      const endGt = text.indexOf(">", end + 7);
      i = endGt === -1 ? n : endGt + 1;
      out.push(" ");
      continue;
    }
    if (tagHead.startsWith("script") && (tagHead.length === 6 || /[\s/>]/.test(tagHead[6]))) {
      const end = lower.indexOf("</script", close + 1);
      if (end === -1) break;
      const endGt = text.indexOf(">", end + 8);
      i = endGt === -1 ? n : endGt + 1;
      out.push(" ");
      continue;
    }
    out.push(" ");
    i = close + 1;
  }
  return out.join("");
}

function decodePolicyEntities(text) {
  return text
    .replace(/&copy;|&#169;|&#x0*a9;/gi, "©")
    .replace(/&trade;|&#8482;|&#x0*2122;/gi, "™")
    .replace(/&reg;|&#174;|&#x0*ae;/gi, "®");
}

export function inspectPolicyText(rawText) {
  const visible = decodePolicyEntities(stripMarkupLinear(rawText));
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

function statRegularFile(file) {
  const resolved = resolve(file);
  const st = statSync(resolved);
  if (!st.isFile()) throw new AssetError(`${file}: not a regular file`);
  return { resolved, size: st.size };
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
      const { resolved, size } = statRegularFile(file);
      if (size > POLICY_MAX_BYTES) {
        return failUsage(`${file}: ${size} bytes exceeds the ${POLICY_MAX_BYTES}-byte policy cap`);
      }
      const report = { file, ...inspectPolicyText(readFileSync(resolved, "utf8")) };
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
      if (!Object.hasOwn(VIDEO_SLOTS, slot)) {
        return failUsage(`unknown video slot "${slot}"`);
      }
      const { resolved, size } = statRegularFile(file);
      const probe = spawnSync(
        "ffprobe",
        [
          "-v",
          "error",
          "-protocol_whitelist",
          "file",
          "-show_format",
          "-show_streams",
          "-of",
          "json",
          "-i",
          `file:${resolved}`,
        ],
        { encoding: "utf8", timeout: FFPROBE_TIMEOUT_MS, maxBuffer: FFPROBE_MAX_BUFFER },
      );
      if (probe.error?.code === "ENOENT") {
        return failUsage("ffprobe not found on PATH; install ffmpeg to validate videos");
      }
      if (probe.error) {
        return failUsage(`cannot run ffprobe: ${probe.error.message}`);
      }
      if (probe.status !== 0) {
        if (probe.stderr) {
          process.stderr.write(probe.stderr);
          if (!probe.stderr.endsWith("\n")) process.stderr.write("\n");
        }
        return failUsage(`ffprobe exited ${probe.status ?? probe.signal}`);
      }
      const report = { file, ...inspectVideoMetadata(JSON.parse(probe.stdout), size, slot) };
      process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
      return report.failures.length ? 1 : 0;
    }

    if (argv.length !== 2) {
      return failUsage(
        "usage: check-asset.mjs <slot> <image> | --video <file> [--slot <slot>] | --policy <file>",
      );
    }
    const [slot, file] = argv;
    if (!Object.hasOwn(IMAGE_SLOTS, slot)) {
      return failUsage(`unknown image slot "${slot}"`);
    }
    const { resolved, size } = statRegularFile(file);
    if (size >= APPLE_MAX_BYTES) {
      const report = {
        file,
        slot,
        format: null,
        width: 0,
        height: 0,
        bytes: size,
        hasAlpha: false,
        safeArea: null,
        failures: [`${size} bytes exceeds Apple's 500 MB limit`],
      };
      process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
      return 1;
    }
    const report = { file, ...inspectImage(readFileSync(resolved), slot) };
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
