// The CLI (npm only, Node only). Most tests call runCli() in-process; the last ones spawn
// src/bin.ts to check the real streams and exit codes.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import process from "node:process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { runCli } from "../src/cli.ts";
import { createGenerator, data } from "../src/mod.ts";

const BIN = fileURLToPath(new URL("../src/bin.ts", import.meta.url));
const { version } = JSON.parse(
	readFileSync(new URL("../package.json", import.meta.url), "utf8"),
);

function cli(...args: string[]): { code: number; stdout: string; stderr: string } {
	const out: string[] = [];
	const err: string[] = [];
	const code = runCli(args, { out: (s) => out.push(s), err: (s) => err.push(s) });
	return { code, stdout: out.join("\n"), stderr: err.join("\n") };
}

/** Runs a valid invocation and returns its stdout. */
function ok(...args: string[]): string {
	const r = cli(...args);
	assert.equal(r.stderr, "", args.join(" "));
	assert.equal(r.code, 0, args.join(" "));
	return r.stdout;
}

/** Runs an invalid invocation: exit code 2, a matching message, nothing on stdout. */
function fails(message: RegExp, ...args: string[]): void {
	const r = cli(...args);
	assert.equal(r.code, 2, args.join(" "));
	assert.equal(r.stdout, "", args.join(" "));
	assert.match(r.stderr, message);
	assert.match(r.stderr, /--help/);
}

/** The CLI's defaults (the playground's, not the library's). */
const DEFAULTS = { colorsCount: 0, digitsCount: 2, capitalize: true };

test("no arguments: one capitalized adjective-noun-noun-digits string", () => {
	const words = (list: readonly string[]) =>
		new Set(list.map((w) => w[0].toUpperCase() + w.slice(1)));
	const [adj, noun1, noun2, digits, ...rest] = ok().split("-");
	assert.ok(words(data.adjs).has(adj), adj);
	assert.ok(words(data.nouns).has(noun1), noun1);
	assert.ok(words(data.nouns).has(noun2), noun2);
	assert.match(digits, /^\d{2}$/);
	assert.deepEqual(rest, []);
});

test("an option changes that option only, the other defaults stay", () => {
	assert.match(ok("--digits", "0"), /^[A-Z][a-z]+(-[A-Z][a-z]+){2}$/);
	assert.match(ok("--colors", "1"), /^([A-Z][a-z]+-){4}\d{2}$/);
	assert.match(ok("--no-capitalize"), /^([a-z]+-){3}\d{2}$/);
	assert.match(ok("--join-with", ""), /^([A-Z][a-z]+){3}\d{2}$/);
	assert.match(ok("--join-with=--"), /^([A-Z][a-z]+--){3}\d{2}$/);
});

test("every word option reaches the library", () => {
	assert.match(
		ok(
			...["--adj", "2", "--colors", "0", "--nouns", "1", "--syllables", "2"],
			...["--digits", "3", "--special-chars", "4", "--join-with", " "],
			"--no-capitalize",
		),
		/^([a-z]+ ){3}[a-z]{4} \d{3} [^\w\s]{4}$/,
	);
	const long = ok("--adj", "50", "--randomize-case", "--join-with", "");
	assert.match(long, /[a-z]/);
	assert.match(long, /[A-Z]{3}/); // capitalize alone never makes three in a row
	assert.match(ok("--capitalize"), /^([A-Z][a-z]+-){3}\d{2}$/);
});

test("--count prints one result per line, --json always an array", () => {
	assert.equal(ok("-n", "3").split("\n").length, 3);
	assert.equal(ok("--count", "3", "sentence").split("\n").length, 3);
	assert.equal(JSON.parse(ok("--json")).length, 1);
	const items = JSON.parse(ok("paragraph", "--json", "-n", "2"));
	assert.equal(items.length, 2);
	for (const item of items) assert.equal(typeof item, "string");
});

test("--seed makes the output reproducible", () => {
	for (const args of [[], ["sentence"], ["paragraph"]]) {
		const seeded = ok(...args, "--seed", "42", "-n", "20");
		assert.equal(ok(...args, "--seed", "42", "-n", "20"), seeded);
		assert.notEqual(ok(...args, "--seed", "43", "-n", "20"), seeded);
		assert.notEqual(ok(...args, "-n", "20"), ok(...args, "-n", "20"));
	}
});

test("--seed matches the README's createGenerator example", () => {
	const seed = (s: number) => () => {
		s = (s + 0x6d2b79f5) >>> 0;
		let t = s;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
	for (const n of [0, 42, 0xffffffff]) {
		const expected = createGenerator({ rng: seed(n) }).getRandomHumanReadable(
			DEFAULTS,
		);
		assert.equal(ok("--seed", String(n)), expected);
	}
});

test("without --seed the randomness does not come from Math.random", (t) => {
	const random = t.mock.method(Math, "random");
	ok("-n", "5");
	ok("sentence");
	ok("paragraph");
	assert.equal(random.mock.callCount(), 0);
});

test("sentence and paragraph", () => {
	assert.match(ok("sentence"), /^[A-Z][a-z ]+\.$/);
	const sentences = (s: string) => s.match(/\./g)?.length ?? 0;
	const exact = ["--min-sentences", "7", "--max-sentences", "7"];
	assert.equal(sentences(ok("paragraph", ...exact)), 7);
	for (const p of ok("paragraph", "-n", "50").split("\n")) {
		assert.ok(sentences(p) >= 1 && sentences(p) <= 5, p);
	}
});

test("--help and --version", () => {
	assert.match(ok("--help"), /^random-human-readable: /);
	assert.equal(ok("-h", "sentence"), ok("--help"));
	assert.equal(ok("--version"), version);
});

test("--help lists every option", () => {
	const source = readFileSync(new URL("../src/cli.ts", import.meta.url), "utf8");
	const flags = [...source.matchAll(/^\t+"?([a-z-]+)"?: \{ type: /gm)].map((m) => m[1]);
	assert.equal(flags.length, 16);
	const help = ok("--help");
	for (const flag of flags) assert.match(help, new RegExp(`^ .*--${flag} `, "m"));
});

test("invalid values", () => {
	for (const value of ["", "abc", "1.5", "1e3", " 1", "0x1", "99999999999999999999"]) {
		fails(/--adj must be an integer >= 0/, "--adj", value);
	}
	fails(/--digits must be an integer >= 0, got '-1'/, "--digits=-1");
	fails(/--count must be an integer >= 1, got '0'/, "-n", "0");
	fails(/--seed must be an integer from 0 to 4294967295/, "--seed", "4294967296");
	fails(/--min-sentences must be/, "paragraph", "--min-sentences", "0");
	fails(/--max-sentences must be/, "paragraph", "--max-sentences", "0");
	fails(/\(6\) is greater than .* \(5\)/, "paragraph", "--min-sentences", "6");
});

test("invalid invocations", () => {
	fails(/Unknown option '--nope'/, "--nope");
	fails(/argument missing/, "--adj");
	fails(/Unknown command 'word'/, "word");
	fails(/Unknown command 'toString'/, "toString");
	fails(/Unknown command ''/, "");
	fails(/Unexpected argument 'paragraph'/, "sentence", "paragraph");
	fails(/Nothing to generate/, "--adj", "0", "--nouns", "0", "--digits", "0");
});

test("a flag of another command is an error, not ignored", () => {
	fails(/--adj does not work with the 'sentence' command/, "sentence", "--adj", "2");
	fails(/--capitalize does not work with/, "paragraph", "--capitalize");
	fails(/--min-sentences only works with the 'paragraph'/, "--min-sentences", "2");
	fails(/--max-sentences only works/, "sentence", "--max-sentences", "2");
});

test("an unexpected error is not disguised as a usage error", () => {
	const out = () => {
		throw new Error("boom");
	};
	assert.throws(() => runCli([], { out }), /boom/);
});

test("bin: streams and exit codes", () => {
	const spawn = (...args: string[]) =>
		spawnSync(process.execPath, [BIN, ...args], { encoding: "utf8" });

	const good = spawn("-n", "2");
	assert.equal(good.status, 0);
	assert.match(good.stdout, /^(([A-Z][a-z]+-){3}\d{2}\n){2}$/);
	assert.equal(good.stderr, "");

	const bad = spawn("--nope");
	assert.equal(bad.status, 2);
	assert.equal(bad.stdout, "");
	assert.match(bad.stderr, /^Error: Unknown option '--nope'/);
});
