// Fails when resolve-transcript.mjs stops detecting, resolving, or normalizing
// Goose SQLite sessions: host detection, store path overrides, session-id and
// marker resolution, multi-host tie-breaking, record normalization, user-turn
// classification, and CLI output.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import test from "node:test";

import {
  detectHost,
  normalizeGoose,
  resolveGooseSession,
  resolveSession,
  resolveTranscript,
  storeRootFor,
} from "../shared/scripts/resolve-transcript.mjs";

const require = createRequire(import.meta.url);
const { DatabaseSync } = require("node:sqlite");
const SCRIPT = resolve("shared/scripts/resolve-transcript.mjs");

function scratch(t) {
  const dir = mkdtempSync(join(tmpdir(), "resolve-transcript-goose-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function createGooseDb(dbPath, { sessions = [], messages = [] } = {}) {
  mkdirSync(resolve(dbPath, ".."), { recursive: true });
  const db = new DatabaseSync(dbPath);
  try {
    db.exec(`
      CREATE TABLE sessions (
        id TEXT PRIMARY KEY,
        session_type TEXT NOT NULL DEFAULT 'user',
        working_dir TEXT NOT NULL DEFAULT '/tmp',
        parent_session_id TEXT
      );
      CREATE TABLE messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        session_id TEXT NOT NULL REFERENCES sessions(id),
        role TEXT NOT NULL,
        content_json TEXT NOT NULL,
        created_timestamp INTEGER NOT NULL,
        metadata_json TEXT
      );
    `);
    const insertSession = db.prepare(
      "INSERT INTO sessions (id, session_type, working_dir, parent_session_id) VALUES (?, ?, ?, ?)",
    );
    for (const session of sessions) {
      insertSession.run(
        session.id,
        session.sessionType ?? "user",
        session.workingDir ?? "/tmp",
        session.parentSessionId ?? null,
      );
    }
    const insertMessage = db.prepare(
      "INSERT INTO messages (session_id, role, content_json, created_timestamp, metadata_json) VALUES (?, ?, ?, ?, ?)",
    );
    for (const [index, message] of messages.entries()) {
      insertMessage.run(
        message.sessionId,
        message.role,
        typeof message.content === "string" ? message.content : JSON.stringify(message.content),
        message.createdTimestamp ?? 1700000000 + index,
        message.metadata === undefined
          ? null
          : typeof message.metadata === "string"
            ? message.metadata
            : JSON.stringify(message.metadata),
      );
    }
  } finally {
    db.close();
  }
  return dbPath;
}

const GOOSE_SESSION = "20261217_2";
const OTHER_GOOSE_SESSION = "20261217_48";
const SUBAGENT_SESSION = "20261217_19";
const CLAUDE_SESSION = "11111111-aaaa-bbbb-cccc-000000000000";

test("detectHost identifies Goose from AGENT or GOOSE_TERMINAL, never AGENT_SESSION_ID alone", () => {
  assert.deepEqual(detectHost({ AGENT: "goose", AGENT_SESSION_ID: GOOSE_SESSION }), [
    { host: "goose", sessionId: GOOSE_SESSION },
  ]);
  assert.deepEqual(detectHost({ GOOSE_TERMINAL: "1" }), [{ host: "goose", sessionId: null }]);
  assert.deepEqual(detectHost({ GOOSE_TERMINAL: "1", AGENT_SESSION_ID: GOOSE_SESSION }), [
    { host: "goose", sessionId: GOOSE_SESSION },
  ]);
  assert.deepEqual(detectHost({ AGENT_SESSION_ID: GOOSE_SESSION }), []);
  assert.deepEqual(
    detectHost({
      AGENT: "goose",
      AGENT_SESSION_ID: GOOSE_SESSION,
      CLAUDE_CODE_SESSION_ID: CLAUDE_SESSION,
    }),
    [
      { host: "claude-code", sessionId: CLAUDE_SESSION },
      { host: "goose", sessionId: GOOSE_SESSION },
    ],
  );
});

test("storeRootFor resolves Goose sessions.db with GOOSE_PATH_ROOT and XDG_DATA_HOME overrides", () => {
  assert.equal(
    storeRootFor("goose", { HOME: "/home/alice" }),
    "/home/alice/.local/share/goose/sessions/sessions.db",
  );
  assert.equal(
    storeRootFor("goose", { HOME: "/home/alice", XDG_DATA_HOME: "/var/data" }),
    "/var/data/goose/sessions/sessions.db",
  );
  assert.equal(
    storeRootFor("goose", {
      HOME: "/home/alice",
      XDG_DATA_HOME: "/var/data",
      GOOSE_PATH_ROOT: "/opt/goose-root",
    }),
    "/opt/goose-root/data/sessions/sessions.db",
  );
});

test("resolveGooseSession resolves by session id and refuses to fall back to marker when absent", (t) => {
  const dir = scratch(t);
  const marker = join(dir, "reflecting.MARKER11");
  const dbPath = createGooseDb(join(dir, "sessions.db"), {
    sessions: [{ id: GOOSE_SESSION }, { id: OTHER_GOOSE_SESSION }],
    messages: [
      {
        sessionId: OTHER_GOOSE_SESSION,
        role: "user",
        content: [{ type: "text", text: `run cache: ${marker}` }],
      },
    ],
  });

  const found = resolveTranscript({
    host: "goose",
    sessionId: GOOSE_SESSION,
    storeRoot: dbPath,
    marker,
    retryDelayMs: 0,
  });
  assert.deepEqual(found, {
    ok: true,
    host: "goose",
    sessionId: GOOSE_SESSION,
    via: "session-id",
  });

  const missing = resolveTranscript({
    host: "goose",
    sessionId: "20261217_999",
    storeRoot: dbPath,
    marker,
    retryDelayMs: 0,
  });
  assert.equal(missing.ok, false);
  assert.equal(missing.failure, "no-match");
  assert.equal(missing.via, "session-id");

  const invalid = resolveTranscript({
    host: "goose",
    sessionId: "short",
    storeRoot: dbPath,
    marker,
    retryDelayMs: 0,
  });
  assert.equal(invalid.ok, false);
  assert.equal(invalid.failure, "invalid-session-id");
});

test("resolveGooseSession resolves by marker among top-level sessions and rejects duplicates", (t) => {
  const dir = scratch(t);
  const uniqueMarker = join(dir, "reflecting.UNIQUE01");
  const duplicateMarker = join(dir, "reflecting.DUP00001");
  const dbPath = createGooseDb(join(dir, "sessions.db"), {
    sessions: [
      { id: GOOSE_SESSION },
      { id: OTHER_GOOSE_SESSION },
      { id: SUBAGENT_SESSION, sessionType: "sub_agent", parentSessionId: GOOSE_SESSION },
    ],
    messages: [
      {
        sessionId: GOOSE_SESSION,
        role: "user",
        content: [
          {
            type: "toolResponse",
            id: "call_1",
            toolResult: {
              status: "success",
              value: { content: [{ type: "text", text: `run cache: ${uniqueMarker}` }] },
            },
          },
        ],
      },
      {
        sessionId: SUBAGENT_SESSION,
        role: "user",
        content: [{ type: "text", text: `run cache: ${uniqueMarker}` }],
      },
      {
        sessionId: GOOSE_SESSION,
        role: "user",
        content: [{ type: "text", text: duplicateMarker }],
      },
      {
        sessionId: OTHER_GOOSE_SESSION,
        role: "user",
        content: [{ type: "text", text: duplicateMarker }],
      },
    ],
  });

  const unique = resolveGooseSession({ dbPath, marker: uniqueMarker, retryDelayMs: 0 });
  assert.deepEqual(unique, {
    ok: true,
    host: "goose",
    sessionId: GOOSE_SESSION,
    via: "marker",
  });

  const ambiguous = resolveGooseSession({ dbPath, marker: duplicateMarker, retryDelayMs: 0 });
  assert.equal(ambiguous.ok, false);
  assert.equal(ambiguous.failure, "ambiguous-session");
  assert.deepEqual(ambiguous.tried, [GOOSE_SESSION, OTHER_GOOSE_SESSION].sort());

  const none = resolveGooseSession({ dbPath, marker: "absent-marker", retryDelayMs: 0 });
  assert.equal(none.ok, false);
  assert.equal(none.failure, "no-match");

  const emptyMarker = resolveGooseSession({ dbPath, marker: "", retryDelayMs: 0 });
  assert.equal(emptyMarker.ok, false);
  assert.equal(emptyMarker.failure, "no-match");
});

test("resolveGooseSession fails by name on missing store, missing schema, or corrupt file", (t) => {
  const dir = scratch(t);

  const absent = resolveGooseSession({
    dbPath: join(dir, "absent.db"),
    sessionId: GOOSE_SESSION,
    retryDelayMs: 0,
  });
  assert.equal(absent.ok, false);
  assert.equal(absent.failure, "no-session-store");

  const wrongSchemaPath = join(dir, "wrong-schema.db");
  const wrongDb = new DatabaseSync(wrongSchemaPath);
  wrongDb.exec("CREATE TABLE sessions (id TEXT PRIMARY KEY);");
  wrongDb.close();
  const badSchema = resolveGooseSession({
    dbPath: wrongSchemaPath,
    sessionId: GOOSE_SESSION,
    retryDelayMs: 0,
  });
  assert.equal(badSchema.ok, false);
  assert.equal(badSchema.failure, "unreadable-session-store");

  const corruptPath = join(dir, "corrupt.db");
  writeFileSync(corruptPath, "not a sqlite file\n");
  const corrupt = resolveGooseSession({
    dbPath: corruptPath,
    sessionId: GOOSE_SESSION,
    retryDelayMs: 0,
  });
  assert.equal(corrupt.ok, false);
  assert.equal(corrupt.failure, "unreadable-session-store");
});

test("resolveSession breaks a Claude Code + Goose tie by marker evidence", (t) => {
  const dir = scratch(t);
  const gooseMarker = join(dir, "reflecting.GOOSEWIN");
  const claudeMarker = join(dir, "reflecting.CLAUDEWN");
  const bothMarker = join(dir, "reflecting.BOTHMARK");
  const neitherMarker = join(dir, "reflecting.NEITHERM");

  const claudeRoot = join(dir, "claude", "projects");
  const claudeFile = join(claudeRoot, "-repo", `${CLAUDE_SESSION}.jsonl`);
  mkdirSync(resolve(claudeFile, ".."), { recursive: true });
  writeFileSync(
    claudeFile,
    [
      JSON.stringify({
        type: "user",
        sessionId: CLAUDE_SESSION,
        message: { role: "user", content: `${claudeMarker} ${bothMarker}` },
      }),
    ].join("\n") + "\n",
  );

  const gooseDb = createGooseDb(join(dir, "goose", "sessions.db"), {
    sessions: [{ id: GOOSE_SESSION }],
    messages: [
      {
        sessionId: GOOSE_SESSION,
        role: "user",
        content: [{ type: "text", text: `${gooseMarker} ${bothMarker}` }],
      },
    ],
  });

  const candidates = [
    { host: "claude-code", sessionId: CLAUDE_SESSION },
    { host: "goose", sessionId: GOOSE_SESSION },
  ];
  const storeRootOf = (host) => (host === "goose" ? gooseDb : claudeRoot);

  const gooseWins = resolveSession({
    candidates,
    storeRootOf,
    marker: gooseMarker,
    retryDelayMs: 0,
  });
  assert.equal(gooseWins.ok, true);
  assert.equal(gooseWins.host, "goose");
  assert.equal(gooseWins.sessionId, GOOSE_SESSION);
  assert.equal(gooseWins.via, "session-id+marker");

  const claudeWins = resolveSession({
    candidates,
    storeRootOf,
    marker: claudeMarker,
    retryDelayMs: 0,
  });
  assert.equal(claudeWins.ok, true);
  assert.equal(claudeWins.host, "claude-code");
  assert.equal(claudeWins.path, claudeFile);
  assert.equal(claudeWins.via, "session-id+marker");

  for (const marker of [bothMarker, neitherMarker]) {
    const tie = resolveSession({ candidates, storeRootOf, marker, retryDelayMs: 0 });
    assert.equal(tie.ok, false, marker);
    assert.equal(tie.failure, "ambiguous-host", marker);
  }
});

test("normalizeGoose keeps user turns, tool calls, tool responses, and counts exclusions", (t) => {
  const dir = scratch(t);
  const dbPath = createGooseDb(join(dir, "sessions.db"), {
    sessions: [
      { id: GOOSE_SESSION },
      { id: SUBAGENT_SESSION, sessionType: "sub_agent", parentSessionId: GOOSE_SESSION },
    ],
    messages: [
      {
        sessionId: GOOSE_SESSION,
        role: "user",
        content: [{ type: "text", text: "fix the resolver" }],
        metadata: { userVisible: true, agentVisible: false },
      },
      {
        sessionId: GOOSE_SESSION,
        role: "user",
        content: [{ type: "text", text: "# Conversation Summary\nCompacted earlier turns." }],
        metadata: { userVisible: false, agentVisible: true },
      },
      {
        sessionId: GOOSE_SESSION,
        role: "user",
        content: [
          {
            type: "text",
            text: "<turn-context>\n<working-directory>/repo</working-directory>\n</turn-context>",
          },
        ],
        metadata: { userVisible: false, agentVisible: true },
      },
      {
        sessionId: GOOSE_SESSION,
        role: "user",
        content: [],
        metadata: { userVisible: false, agentVisible: false },
      },
      {
        sessionId: GOOSE_SESSION,
        role: "assistant",
        content: [
          { type: "thinking", thinking: "checking files", signature: "sig" },
          { type: "text", text: "Inspecting the schema." },
          {
            type: "toolRequest",
            id: "call_1",
            toolCall: {
              status: "success",
              value: { name: "shell", arguments: { command: "npm test" } },
            },
          },
        ],
        metadata: { userVisible: true, agentVisible: true },
      },
      {
        sessionId: GOOSE_SESSION,
        role: "user",
        content: [
          {
            type: "toolResponse",
            id: "call_1",
            toolResult: {
              status: "success",
              value: { content: [{ type: "text", text: "all tests passed" }] },
            },
          },
        ],
        metadata: { userVisible: true, agentVisible: true },
      },
      {
        sessionId: GOOSE_SESSION,
        role: "user",
        content: [
          {
            type: "toolResponse",
            id: "call_2",
            toolResult: {
              status: "error",
              error: "Tool 'missing' not found",
            },
          },
        ],
        metadata: { userVisible: true, agentVisible: true },
      },
      {
        sessionId: GOOSE_SESSION,
        role: "assistant",
        content: [{ type: "error", kind: "resourceExhausted", message: "limit reached" }],
        metadata: { userVisible: true, agentVisible: false },
      },
      {
        sessionId: GOOSE_SESSION,
        role: "system",
        content: [{ type: "text", text: "internal" }],
      },
      {
        sessionId: GOOSE_SESSION,
        role: "user",
        content: "{not valid json",
      },
      {
        sessionId: SUBAGENT_SESSION,
        role: "user",
        content: [{ type: "text", text: "delegated prompt" }],
        metadata: { userVisible: true, agentVisible: true },
      },
    ],
  });

  const normalized = normalizeGoose({ dbPath, sessionId: GOOSE_SESSION });
  assert.equal(normalized.format, "goose");
  assert.equal(normalized.priorHistory, null);
  assert.equal(normalized.malformedLines, 1);
  assert.equal(normalized.unrecognizedRecords, 0);
  assert.deepEqual(normalized.droppedByType, {
    "message:empty": 1,
    "content:thinking": 1,
    "content:error": 1,
    "message:system": 1,
  });
  assert.deepEqual(normalized.records, [
    { type: "user", isUserTurn: true, text: "fix the resolver" },
    {
      type: "user",
      isUserTurn: false,
      text: "# Conversation Summary\nCompacted earlier turns.",
    },
    {
      type: "user",
      isUserTurn: false,
      text: "<turn-context>\n<working-directory>/repo</working-directory>\n</turn-context>",
    },
    {
      type: "assistant",
      isUserTurn: false,
      text: 'Inspecting the schema.\n[tool_use shell] {"command":"npm test"}',
    },
    { type: "user", isUserTurn: false, text: "all tests passed" },
    { type: "user", isUserTurn: false, text: "Tool 'missing' not found" },
  ]);

  const child = normalizeGoose({ dbPath, sessionId: SUBAGENT_SESSION });
  assert.equal(child.priorHistory, GOOSE_SESSION);
});

test("resolve-transcript.mjs CLI resolves and writes a Goose session transcript", (t) => {
  const dir = scratch(t);
  const runDir = join(dir, "reflecting.CLIRUN01");
  const gooseRoot = join(dir, "goose-home");
  const dbPath = join(gooseRoot, "data", "sessions", "sessions.db");
  createGooseDb(dbPath, {
    sessions: [{ id: GOOSE_SESSION }],
    messages: [
      {
        sessionId: GOOSE_SESSION,
        role: "user",
        content: [{ type: "text", text: "reflect on this session" }],
        metadata: { userVisible: true, agentVisible: true },
      },
      {
        sessionId: GOOSE_SESSION,
        role: "user",
        content: [
          {
            type: "toolResponse",
            id: "call_cache",
            toolResult: {
              status: "success",
              value: { content: [{ type: "text", text: `run cache: ${runDir}` }] },
            },
          },
        ],
        metadata: { userVisible: true, agentVisible: true },
      },
    ],
  });

  const byId = spawnSync(process.execPath, [SCRIPT, runDir], {
    encoding: "utf8",
    env: {
      PATH: process.env.PATH,
      HOME: dir,
      AGENT: "goose",
      AGENT_SESSION_ID: GOOSE_SESSION,
      GOOSE_PATH_ROOT: gooseRoot,
    },
  });
  assert.equal(byId.status, 0, byId.stderr);
  assert.match(byId.stdout, /^host: goose$/m);
  assert.match(byId.stdout, /^resolved by: session-id$/m);
  assert.match(byId.stdout, /^format: goose$/m);
  assert.match(byId.stdout, new RegExp(`^transcript: ${dbPath}#${GOOSE_SESSION}$`, "m"));
  assert.match(byId.stdout, /^records: 2$/m);
  assert.match(byId.stdout, /^user turns: 1$/m);

  const written = readFileSync(join(runDir, "transcript.jsonl"), "utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line));
  assert.equal(written.length, 2);
  assert.equal(written[0].isUserTurn, true);
  assert.equal(written[1].isUserTurn, false);

  const byMarker = spawnSync(process.execPath, [SCRIPT, runDir], {
    encoding: "utf8",
    env: {
      PATH: process.env.PATH,
      HOME: dir,
      GOOSE_TERMINAL: "1",
      GOOSE_PATH_ROOT: gooseRoot,
    },
  });
  assert.equal(byMarker.status, 0, byMarker.stderr);
  assert.match(byMarker.stdout, /^host: goose$/m);
  assert.match(byMarker.stdout, /^resolved by: marker$/m);
});
