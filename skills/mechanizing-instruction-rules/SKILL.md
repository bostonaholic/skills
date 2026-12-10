---
name: mechanizing-instruction-rules
description: Inventories a repository's agent-facing text (AGENTS.md, CLAUDE.md, skills, editor rules, architecture and spec docs), moves every claim a command can check into a hook, lint rule, or test, deletes prose that restates code, then keeps the rest only if a blinded ablation shows it helps. Use when the user asks to enforce instruction-file rules mechanically, trim agent-facing text to judgment calls, or measure which docs and skills earn their context.
disable-model-invocation: true
metadata:
  internal: true
  status: incubating
---

# Mechanizing instruction rules

## Scope

- The user names the files. With none named, the scope is every file `inventory.mjs` lists. Resolve symlinks first: `CLAUDE.md` is often a link to `AGENTS.md`, so edit the target.
- A claim is any sentence that says what a change must or must not do, or what the code does. Prose that maps the repository or declares a procedure other tools read (a pre-merge step, a release command) is not a claim. Keep it.

## Inventory

1. Run `node <skill-dir>/scripts/inventory.mjs > inventory.json` from the repository. It needs `git` and `node` (`git --version && node --version`). It prints each file's path, kind, and byte size; a symlink counts 0 bytes.
2. **Split each file into clauses.** Many claims mix a checkable clause with a judgment clause. Classify each clause, not each claim.
3. **Classify each clause** into exactly one of these, with evidence:
   - Restates code or types (delete): name the file and line the clause repeats.
   - Mechanically enforceable (convert into a linter, compiler check, typed API, or test, then delete the prose): a script could decide it from the tree, the diff, or the hosting platform's API, with no false positives on the current tree. If a check already enforces it, name the command and the line that fails when the clause breaks. A doc or test header that claims a check is not evidence. Open the check and confirm it runs.
   - Irreducible judgment call (candidate to keep, only if concise): deciding it needs reading intent or prose.

## Prune and enforce

1. **Check the history before adding a check.** Search for a check that was removed on purpose (`git log -S'<pattern>'`, and the commit messages that mention the rule). Also read the repository's own rules about what checks may do, such as "lint checks structure, never prose". A deliberate removal or such a rule wins: keep the clause as judgment and say why.
2. **Pick the mechanism** for each mechanically enforceable clause:
   - A test, lint rule, compiler check, or typed API in the existing commands, for anything readable from the tree. It binds every agent and every person, so prefer it.
   - A CI workflow, for platform state such as commit signatures or PR metadata.
   - An agent hook, such as a Claude Code `PreToolUse` hook in `.claude/settings.json`, to stop an edit before it happens, for example to generated files. A hook binds one harness only. Add it on top of a test, not instead of one, when other agents read the file.
   - Follow the repository's own rules for tests and lint: where checks live, what gets a test, how a failure prints.
3. **Make each failure name its fix.** Once the rule leaves the file, the failure message is the only place an agent learns what to do. "README is stale. Run npm run readme." beats a bare diff.
4. **Prove each new check empirically**: it passes on the current tree, and it fails on a fixture or scratch edit that breaks the clause. Remove the scratch edit.
5. **Delete** the restating clauses and the enforced clauses. Rewrite the surviving clauses as judgment only, shortest form first, and replace per-rule "checked by" notes with one line naming where the checks live. Root instructions keep only what automated checks cannot catch.
6. **Fix references.** Rules get renumbered or removed: search scripts, tests, workflows, and docs for `rule N`, the section anchor, and quoted rule text, and update them. Messages that cite a rule number should state the rule instead.
7. **Run every check the change touched**, plus the repository's verification commands.

## Ablate

Before keeping any remaining instruction, skill, or doc, run the blinded ablation in [the ablation procedure](references/ablation.md). Skip it only when the user says so, and say in the report that the kept text is unmeasured.

- Pre-register the prune rule and the task rubric in a committed file before the first run.
- Delete every file the scorecard's `drop` verdicts list. Rerun `invalid` pairs; never score them.
- Turn each failure mode seen in more than one run into a test or lint, not new prose.

## Report

- The inventory: one row per file with its kind, bytes before, and bytes after.
- One row per clause: its category, and what happened (moved, with the check that now enforces it; already enforced, with that check; deleted as a restatement, with the code it repeats; kept as judgment, with the reason, including any deliberate removal).
- The scorecard JSON from `scorecard.mjs`, plus a table of its pairs (larger, smaller, delta, verdict, files dropped), its leaks, and the files no run opened.
- The commands run and their results, with failures that also fail on the base branch marked as such.
