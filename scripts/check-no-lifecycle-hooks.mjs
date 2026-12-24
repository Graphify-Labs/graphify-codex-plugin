#!/usr/bin/env node
// Fails when the Codex plugin package carries a lifecycle hook.
//
// OpenAI requires lifecycle hooks to be removed before a public Codex directory
// submission. The Claude Code plugin (Graphify-Labs/graphify-claude-plugin) ships an
// opt-in prompt context hook; this check keeps it, or any other hook, from being copied
// into this package.

import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

const root = process.cwd();
const errors = [];
const SKIP = new Set([".git", "node_modules"]);
const TEXT = /\.(?:json|md|mjs|cjs|js|ts|sh|py|toml|ya?ml|txt)$/i;
const EVENTS =
  /\b(?:UserPromptSubmit|SessionStart|SessionEnd|PreToolUse|PostToolUse|PreCompact|SubagentStop|Notification|Stop)\b/;
const HOOK_FILES = /(?:^|\/)hooks(?:\/|\.json$)/;
const PROMPT_CONTEXT = /prompt-context\.mjs|<graphify-context|GRAPHIFY_PROMPT_CONTEXT/;

function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const full = path.join(dir, name);
    const rel = path.relative(root, full).split(path.sep).join("/");
    if (statSync(full).isDirectory()) {
      if (rel.startsWith("plugins/") && HOOK_FILES.test(`${rel}/`)) errors.push(`${rel}/ is a hooks folder`);
      walk(full);
      continue;
    }
    if (rel.startsWith("plugins/") && HOOK_FILES.test(rel)) errors.push(`${rel} is a hooks file`);
    if (!TEXT.test(name) || rel.startsWith("scripts/") || rel.startsWith(".github/")) continue;
    const text = readFileSync(full, "utf8");
    if (PROMPT_CONTEXT.test(text)) errors.push(`${rel} refers to the Claude Code prompt context hook`);
    if (rel.endsWith(".json") && EVENTS.test(text)) errors.push(`${rel} names a lifecycle hook event`);
  }
}

for (const manifest of ["plugins/graphify/.codex-plugin/plugin.json", "plugins/graphify/plugin.json"]) {
  try {
    const parsed = JSON.parse(readFileSync(path.join(root, manifest), "utf8"));
    if (Object.hasOwn(parsed, "hooks")) errors.push(`${manifest} declares "hooks"`);
  } catch (error) {
    if (error.code !== "ENOENT") errors.push(`${manifest} is not valid JSON: ${error.message}`);
  }
}
walk(root);

if (errors.length) {
  console.error("The Codex package must not include lifecycle hooks:");
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}
console.log("No lifecycle hooks in the Codex package.");
