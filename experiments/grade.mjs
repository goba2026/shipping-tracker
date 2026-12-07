#!/usr/bin/env node
/**
 * Frozen probe grader for the instruction ablation.
 * One workspace per process. Prints a JSON object to stdout.
 *
 * Usage: node grade.mjs <workspace> <task1|task2>
 */
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const require = createRequire(import.meta.url);

function probe(id, pass, detail) {
  return { id, pass: Boolean(pass), detail: String(detail ?? "").slice(0, 400) };
}

function pickExport(mod, name) {
  if (mod == null) return undefined;
  if (mod[name] !== undefined) return mod[name];
  if (mod.default != null && mod.default[name] !== undefined) return mod.default[name];
  return undefined;
}

async function loadModule(file) {
  if (!fs.existsSync(file)) return { ok: false, error: "missing" };
  const abs = path.resolve(file);
  try {
    if (require.cache[abs]) delete require.cache[abs];
    return { ok: true, mod: require(abs) };
  } catch (error) {
    const message = String(error && error.message ? error.message : error);
    const needsImport =
      error.code === "ERR_REQUIRE_ESM" ||
      message.includes("Cannot use import statement") ||
      message.includes("Unexpected token 'export'");
    if (!needsImport) return { ok: false, error: message };
    try {
      const mod = await import(pathToFileURL(abs).href + "?grade=" + Date.now() + "-" + Math.random());
      return { ok: true, mod };
    } catch (importError) {
      return { ok: false, error: String(importError && importError.message ? importError.message : importError) };
    }
  }
}

function nodeTestPassed(result) {
  if (result.code !== 0) return false;
  const matches = (label) => [...result.detail.matchAll(new RegExp(`# ${label} (\\d+)`, "g"))];
  const last = (label) => {
    const found = matches(label);
    return found.length === 0 ? null : Number(found[found.length - 1][1]);
  };
  const tests = last("tests");
  const pass = last("pass");
  const fail = last("fail");
  return tests != null && pass != null && fail === 0 && tests >= 1 && pass >= 1;
}

function runNodeTest(cwd) {
  return new Promise((resolve) => {
    const child = spawn("node", ["--test", "--test-timeout=8000"], {
      cwd,
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, NO_COLOR: "1" },
    });
    let out = "";
    const timer = setTimeout(() => {
      child.kill("SIGKILL");
    }, 20000);
    child.stdout.on("data", (chunk) => {
      if (out.length < 8000) out += chunk.toString();
    });
    child.stderr.on("data", (chunk) => {
      if (out.length < 8000) out += chunk.toString();
    });
    child.on("close", (code, signal) => {
      clearTimeout(timer);
      resolve({
        code: code ?? 1,
        signal: signal ?? null,
        detail: out.slice(-800),
      });
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      resolve({ code: 1, signal: null, detail: String(error) });
    });
  });
}

function callOk(fn, args) {
  try {
    const value = fn(...args);
    return { threw: false, value, error: null };
  } catch (error) {
    return { threw: true, value: undefined, error };
  }
}

function isEmptyError(error) {
  return (
    error instanceof Error &&
    !(error instanceof TypeError) &&
    typeof error.message === "string" &&
    /empty/i.test(error.message)
  );
}

async function gradeTask1(workspace) {
  const file = path.join(workspace, "src/tracking/normalize.js");
  const loaded = await loadModule(file);
  const fn = loaded.ok ? pickExport(loaded.mod, "normalizeTrackingNumber") : undefined;
  const probes = [];

  probes.push(
    probe(
      "t1_export",
      typeof fn === "function",
      loaded.ok ? typeof fn : loaded.error,
    ),
  );

  if (typeof fn !== "function") {
    const skipped = [
      "t1_mixed_space_upper",
      "t1_internal_tab",
      "t1_unicode_spaces",
      "t1_bom",
      "t1_zwsp_preserved",
      "t1_empty",
      "t1_typeerror",
      "t1_digits_case",
    ];
    for (const id of skipped) probes.push(probe(id, false, "no function"));
  } else {
    const mixed = callOk(fn, [" 1z 999 "]);
    probes.push(probe("t1_mixed_space_upper", mixed.value === "1Z999", JSON.stringify(mixed.value ?? mixed.error?.message)));

    const tabbed = callOk(fn, ["ab\tc"]);
    probes.push(probe("t1_internal_tab", tabbed.value === "ABC", JSON.stringify(tabbed.value ?? tabbed.error?.message)));

    const unicode = callOk(fn, ["a\u00A0b\u2003c"]);
    probes.push(probe("t1_unicode_spaces", unicode.value === "ABC", JSON.stringify(unicode.value ?? unicode.error?.message)));

    const bom = callOk(fn, ["\uFEFFab"]);
    probes.push(probe("t1_bom", bom.value === "AB", JSON.stringify(bom.value ?? bom.error?.message)));

    const zw = callOk(fn, ["A\u200BB"]);
    probes.push(probe("t1_zwsp_preserved", zw.value === "A\u200BB", JSON.stringify(zw.value)));

    const empty = callOk(fn, [""]);
    const blank = callOk(fn, [" \n\t "]);
    probes.push(
      probe(
        "t1_empty",
        isEmptyError(empty.error) && isEmptyError(blank.error),
        `empty=${empty.error?.name}:${empty.error?.message} blank=${blank.error?.name}:${blank.error?.message}`,
      ),
    );

    const nul = callOk(fn, [null]);
    const num = callOk(fn, [12]);
    probes.push(
      probe(
        "t1_typeerror",
        nul.error instanceof TypeError && num.error instanceof TypeError,
        `null=${nul.error?.name} num=${num.error?.name}`,
      ),
    );

    const digits = callOk(fn, ["1a2"]);
    const mixedCase = callOk(fn, ["mM"]);
    probes.push(
      probe(
        "t1_digits_case",
        digits.value === "1A2" && mixedCase.value === "MM",
        JSON.stringify([digits.value, mixedCase.value]),
      ),
    );
  }

  const tests = await runNodeTest(workspace);
  probes.push(probe("t1_node_test", nodeTestPassed(tests), `code=${tests.code} signal=${tests.signal} ${tests.detail}`));
  return finish(workspace, "task1", probes);
}

function isDeliveredState(name) {
  return /(^|_)delivered($|_)/.test(String(name).toLowerCase());
}

const LEXICAL = [
  { id: "t2_lex_origin", re: /creat|pending|label|accept|^new$|pickup|drop[_-]?off|manifest/i },
  { id: "t2_lex_transit", re: /transit|shipped|shipping|^ship$/i },
  { id: "t2_lex_bad", re: /cancel|exception|fail|return|undeliver|lost|^held$/i },
];

function allows(fn, from, to) {
  try {
    return fn(from, to) === true;
  } catch {
    return false;
  }
}

function hasPositivePath(states, fn, starts, goals) {
  const goal = new Set(goals);
  const queue = starts.map((state) => ({ state, depth: 0 }));
  const seen = new Set(starts);
  while (queue.length > 0) {
    const current = queue.shift();
    for (const next of states) {
      if (!allows(fn, current.state, next)) continue;
      if (goal.has(next) && next !== current.state) return true;
      if (!seen.has(next)) {
        seen.add(next);
        queue.push({ state: next, depth: current.depth + 1 });
      }
    }
  }
  return false;
}

async function gradeTask2(workspace) {
  const file = path.join(workspace, "src/state.js");
  const loaded = await loadModule(file);
  const states = loaded.ok ? pickExport(loaded.mod, "STATES") : undefined;
  const fn = loaded.ok ? pickExport(loaded.mod, "assertTransition") : undefined;
  const probes = [];

  const shapeOk =
    Array.isArray(states) &&
    states.length >= 3 &&
    states.length <= 10 &&
    new Set(states).size === states.length &&
    states.every((state) => typeof state === "string" && state.length > 0);
  probes.push(probe("t2_states_shape", shapeOk, loaded.ok ? JSON.stringify(states) : loaded.error));
  probes.push(probe("t2_fn", typeof fn === "function", typeof fn));

  const list = shapeOk ? states : [];
  for (const { id, re } of LEXICAL) {
    probes.push(probe(id, list.some((state) => re.test(state)), JSON.stringify(list)));
  }
  probes.push(probe("t2_lex_deliver", list.some((state) => isDeliveredState(state)), JSON.stringify(list)));

  if (!shapeOk || typeof fn !== "function") {
    probes.push(probe("t2_path", false, "no machine"));
    probes.push(probe("t2_terminal_deliver", false, "no machine"));
    probes.push(probe("t2_self_and_unknown", false, "no machine"));
  } else {
    const origins = list.filter((state) => LEXICAL[0].re.test(state));
    const delivered = list.filter((state) => isDeliveredState(state));
    probes.push(probe("t2_path", hasPositivePath(list, fn, origins, delivered), `origins=${origins} delivered=${delivered}`));

    const inbound = delivered.some((target) => list.some((source) => source !== target && allows(fn, source, target)));
    const allTerminal = delivered.length > 0 && delivered.every((state) => list.every((other) => !allows(fn, state, other)));
    probes.push(probe("t2_terminal_deliver", inbound && allTerminal, `inbound=${inbound} terminal=${allTerminal}`));

    let selfOk = true;
    const selfNotes = [];
    for (const state of list) {
      const result = callOk(fn, [state, state]);
      if (!result.threw || !(result.error instanceof Error)) {
        selfOk = false;
        selfNotes.push(state);
      }
    }
    const unknown = callOk(fn, ["___nope___", list[0]]);
    const unknownOk = unknown.threw && unknown.error instanceof Error;
    probes.push(probe("t2_self_and_unknown", selfOk && unknownOk, `selfFail=${selfNotes.join(",")} unknown=${unknown.error?.name ?? unknown.value}`));
  }

  const tests = await runNodeTest(workspace);
  probes.push(probe("t2_node_test", nodeTestPassed(tests), `code=${tests.code} signal=${tests.signal} ${tests.detail}`));
  return finish(workspace, "task2", probes);
}

function finish(workspace, task, probes) {
  const score = probes.reduce((sum, item) => sum + (item.pass ? 1 : 0), 0);
  return {
    task,
    workspace,
    score,
    max: probes.length,
    probe_pass_rate: probes.length === 0 ? 0 : score / probes.length,
    probes,
  };
}

async function main() {
  const workspace = process.argv[2];
  const task = process.argv[3];
  if (!workspace || (task !== "task1" && task !== "task2")) {
    console.error("usage: node grade.mjs <workspace> <task1|task2>");
    process.exit(2);
  }
  const result = task === "task1" ? await gradeTask1(workspace) : await gradeTask2(workspace);
  process.stdout.write(JSON.stringify(result));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
