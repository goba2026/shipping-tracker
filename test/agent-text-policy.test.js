"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const INSTRUCTION_NAMES = new Set(["agents.md", "claude.md", "skill.md", ".cursorrules"]);

function walk(dir, files = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === ".git" || entry.name === "node_modules") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, files);
    else files.push(full);
  }
  return files;
}

test("agent instruction files are absent", () => {
  for (const file of walk(root)) {
    const rel = path.relative(root, file);
    const base = path.basename(file).toLowerCase();
    assert.equal(INSTRUCTION_NAMES.has(base), false, rel);
    assert.equal(base.endsWith(".mdc"), false, rel);
    assert.equal(rel.split(path.sep).includes(".cursor"), false, rel);
  }
});

test("the only markdown file is the 19-byte repository title", () => {
  const markdown = walk(root).filter((file) => path.extname(file).toLowerCase() === ".md");
  const relative = markdown.map((file) => path.relative(root, file));
  assert.deepEqual(relative, ["README.md"]);
  assert.deepEqual(fs.readFileSync(path.join(root, "README.md")), Buffer.from("# shipping-tracker\n"));
});
