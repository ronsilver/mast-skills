import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fuse } from "../skills/mast-kalman/scripts/fuse.mjs";

const catalog = new Map([
	["mast", ["`skipValidation` set to true selects `passive` only after input safety checks", "debate"]],
	["mast-actor-critic", ["maxRounds", "converged"]],
	["mast-brainstorm", ["details.top_ideas", "details.synthesis"]],
	["mast-debate", ["details.critic", "details.judge"]],
	["mast-debono", ["skipRed=true", "details.hats"]],
	["mast-kalman", ["scripts/fuse.mjs", "xFinal", "PFinal"]],
	["mast-passive", ["history_unavailable", "thoughtHistoryLength"]],
	["mast-tot", ["details.selectedBranch", "details.scores"]],
	["mast-validate", ["hardestIssue", "details.critic"]],
	["mast-workflow", ["invalid_stages", "details.stages"]],
]);
const skills = new URL("../skills/", import.meta.url);
const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");

test("all skill folders are covered and documented", () => {
	const folders = readdirSync(skills, { withFileTypes: true })
		.filter((entry) => entry.isDirectory())
		.map((entry) => entry.name);
	assert.deepEqual(folders.sort(), [...catalog.keys()].sort());
	for (const name of folders) {
		assert.ok(readme.includes(`(skills/${name}/SKILL.md)`), name);
	}
});

for (const [name, markers] of catalog) {
	test(`${name} installs in isolation`, (t) => {
		const root = mkdtempSync(join(tmpdir(), "mast-skill-"));
		t.after(() => rmSync(root, { recursive: true, force: true }));
		const dir = join(root, ".opencode", "skills", name);
		cpSync(new URL(`../skills/${name}`, import.meta.url), dir, {
			recursive: true,
		});
		const text = readFileSync(join(dir, "SKILL.md"), "utf8");
		const [, header, body] = text.match(/^---\n([\s\S]+?)\n---\n([\s\S]+)$/);
		assert.equal(header.match(/^name: (.+)$/m)?.[1], name);
		assert.ok(body.includes("blocked/sensitive_input"));
		assert.match(header, /^description: (?=.{50,1024}$).*Use when /m);
		assert.doesNotMatch(header, /^(model|agent|provider):/m);
		assert.doesNotMatch(body, /{{|{%|\.\.\/|subagent|mast-[a-z]+-/);
		for (const heading of ["Procedure", "Example", "Verification"]) {
			assert.ok(body.includes(`\n## ${heading}\n`), heading);
		}
		for (const marker of markers) assert.ok(body.includes(marker), marker);
		if (name === "mast-kalman") checkFusion(dir);
	});
}

test("fusion rejects missing, excessive and out-of-range observations", () => {
	const valid = { score: 0.5, confidence: 0.5, rationale: "example" };
	for (const entries of [
		[],
		Array(9).fill(valid),
		[{ ...valid, score: 2 }],
		[{ ...valid, confidence: -1 }],
		[{ ...valid, confidence: Number.NaN }],
		[{ ...valid, rationale: null }],
	]) {
		assert.throws(() => fuse(entries), /invalid_scores/);
	}
});

test("fusion separates convergence from acceptance and flags disagreement", () => {
	const low = { score: 0, confidence: 1, rationale: "failure" };
	const result = fuse([low]);
	assert.equal(result.converged, true);
	assert.equal(result.verdict, "revise");
	const high = { ...low, score: 1, rationale: "success" };
	assert.ok(fuse([low, high]).triggers.includes("K4:large_innovation"));
	assert.ok(fuse([high, low]).xFinal < fuse([low, high]).xFinal);
});

test("zero-confidence data cannot change a result or create a verdict", () => {
	const ignored = { score: 1, confidence: 0, rationale: "unverified" };
	const measured = { score: 0.2, confidence: 0.9, rationale: "trial" };
	assert.throws(() => fuse([ignored]), /insufficient_evidence/);
	assert.deepEqual(fuse([ignored, measured, ignored]), {
		...fuse([measured]),
		excludedIndices: [0, 2],
	});
});

test("blank rationales fail validation before filtering", () => {
	for (const confidence of [0, 1]) {
		for (const rationale of ["", "  ", "\t\n"]) {
			assert.throws(
				() => fuse([{ score: 1, confidence, rationale }]),
				/invalid_scores/,
			);
		}
	}
});

test("CLI returns a specific failure and no verdict for unusable input", () => {
	for (const [input, error] of [
		["{", "invalid_scores"],
		[JSON.stringify([{ score: 1, confidence: 1, rationale: " " }]), "invalid_scores"],
		[JSON.stringify([{ score: 1, confidence: 0, rationale: "unknown" }]), "insufficient_evidence"],
	]) {
		const run = spawnSync(process.execPath, ["scripts/fuse.mjs"], {
			cwd: new URL("mast-kalman/", skills),
			encoding: "utf8",
			input,
		});
		assert.equal(run.status, 1);
		assert.equal(run.stdout, "");
		assert.equal(run.stderr.trim(), error);
	}
});

test("standalone workflows retain rejection and share the filter rules", () => {
	const recipes = ["mast", "mast-workflow"].map((name) => {
		const text = readFileSync(new URL(`${name}/SKILL.md`, skills), "utf8");
		assert.match(text, /Stop\s+immediately on `reject`/);
		assert.ok(text.includes('["debate"]'));
		assert.ok(text.includes("blocked/invalid_max_rounds"));
		assert.ok(text.includes("blocked/no_feasible_ideas"));
		const recipe = text.match(/For `kalman`, require [\s\S]*?with no verdict\./);
		assert.ok(recipe);
		assert.ok(recipe[0].includes("blocked/insufficient_evidence"));
		return recipe[0];
	});
	assert.equal(recipes[0], recipes[1]);
});

function checkFusion(cwd) {
	const entries = [0.8, 0.6, 0.9].map((score) => ({
		score,
		confidence: 0.8,
		rationale: "example",
	}));
	const run = spawnSync(process.execPath, ["scripts/fuse.mjs"], {
		cwd,
		input: JSON.stringify(entries),
		encoding: "utf8",
	});
	assert.equal(run.status, 0, run.stderr);
	const result = JSON.parse(run.stdout);
	assert.equal(result.verdict, "accept");
	assert.ok(Math.abs(result.xFinal - 0.75508) < 0.00001);
	assert.ok(Math.abs(result.PFinal - 0.06837) < 0.00001);
	assert.deepEqual(result.triggers, []);
}
