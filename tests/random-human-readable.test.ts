import assert from "node:assert/strict";
import { test } from "node:test";
import {
	createGenerator,
	data,
	getRandomAdj,
	getRandomColor,
	getRandomConsonant,
	getRandomDigit,
	getRandomHumanReadable,
	getRandomNoun,
	getRandomParagraph,
	getRandomSentence,
	getRandomSource,
	getRandomSpecialChar,
	getRandomSyllable,
	getRandomVowel,
	randomizeCase,
	setRandomSource,
} from "../src/random-human-readable.ts";

// Small deterministic PRNG (mulberry32) used to verify rng injection.
const mulberry32 = (seed: number): (() => number) => {
	let s = seed >>> 0;
	return () => {
		s = (s + 0x6d2b79f5) >>> 0;
		let t = s;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
};

const times = (n: number, cb: () => void) => {
	n = Math.abs(n);
	if (Number.isNaN(n)) throw new TypeError(`Expecting number`);
	while (n-- > 0) cb();
};

const none = {
	adjCount: 0,
	colorsCount: 0,
	nounsCount: 0,
	syllablesCount: 0,
	digitsCount: 0,
	specialCharsCount: 0,
	randomizeCase: false,
	capitalize: false,
	joinWith: "" as string | false,
};

test("sanity check", () => {
	assert.ok(data.adjs.includes(getRandomAdj()));
	assert.ok(data.colors.includes(getRandomColor()));
	assert.ok(data.nouns.includes(getRandomNoun()));
	assert.deepStrictEqual(getRandomSyllable().length, 2);
	assert.ok(/abcdefg/i.test(randomizeCase("abcdefg")));
	// 64 letters: two random casings match once in 2^64 runs (7 letters did once in 128)
	const letters = "abcdefgh".repeat(8);
	assert.notStrictEqual(randomizeCase(letters), randomizeCase(letters));
});

test("main fn works", () => {
	const log: Record<string, boolean> = {};
	times(100, () => {
		log[getRandomHumanReadable() as string] = true;
	});
	assert.deepStrictEqual(Object.keys(log).length, 100);
	Object.keys(log).forEach((k) => {
		assert.deepStrictEqual(
			k.split("-").length,
			4,
			`Expecting '${k}' to have 4 parts`,
		);
	});
});

test("get sentence", () => {
	assert.ok(typeof getRandomSentence() === "string");
});

test("digits", () => {
	assert.ok(
		/^\d{3}$/.test(getRandomHumanReadable({ ...none, digitsCount: 3 }) as string),
	);
});

test("special chars", () => {
	assert.ok(
		/^[\W]{500}$/.test(
			getRandomHumanReadable({
				...none,
				specialCharsCount: 500,
			}) as string,
		),
	);
});

test("random paragraph", () => {
	assert.ok(typeof getRandomParagraph() === "string");
});

test("single-char helpers return values from their alphabets", () => {
	times(50, () => {
		assert.ok("aeiouy".includes(getRandomVowel()));
		assert.ok("bcdfghjklmnpqrstvwxz".includes(getRandomConsonant()));
		assert.ok("0123456789".includes(getRandomDigit()));
		assert.ok(/[\W]/.test(getRandomSpecialChar()));
	});
});

test("syllables segment is one joined chunk of 2N chars", () => {
	const out = getRandomHumanReadable({
		...none,
		syllablesCount: 4,
		joinWith: false,
	}) as string[];
	assert.deepStrictEqual(out.length, 1);
	assert.deepStrictEqual(out[0].length, 8);
});

test("randomizeCase option mixes case in the output", () => {
	let mixed = false;
	times(20, () => {
		const s = getRandomHumanReadable({
			...none,
			adjCount: 3,
			randomizeCase: true,
			joinWith: "",
		}) as string;
		if (/[a-z]/.test(s) && /[A-Z]/.test(s)) mixed = true;
	});
	assert.ok(mixed, "expected at least one mixed-case output across 20 trials");
});

test("capitalize option uppercases the first letter of each part", () => {
	const g = createGenerator({
		adjs: ["alpha"],
		colors: ["red"],
		nouns: ["thing"],
	});
	assert.deepStrictEqual(
		g.getRandomHumanReadable({ capitalize: true }),
		"Alpha-Red-Thing-Thing",
	);
	assert.deepStrictEqual(
		g.getRandomHumanReadable({ capitalize: true, joinWith: "" }),
		"AlphaRedThingThing",
	);
	assert.deepStrictEqual(
		g.getRandomHumanReadable({ capitalize: true, joinWith: false }),
		["Alpha", "Red", "Thing", "Thing"],
	);
	// off by default
	assert.deepStrictEqual(g.getRandomHumanReadable(), "alpha-red-thing-thing");
});

test("capitalize option treats the syllables segment as one word", () => {
	times(20, () => {
		const s = getRandomHumanReadable({
			...none,
			syllablesCount: 4,
			digitsCount: 2,
			capitalize: true,
			joinWith: "-",
		}) as string;
		assert.ok(/^[A-Z][a-z]{7}-\d{2}$/.test(s), `Unexpected '${s}'`);
	});
});

test("capitalize wins the first letter when combined with randomizeCase", () => {
	let mixed = false;
	times(20, () => {
		const parts = getRandomHumanReadable({
			...none,
			adjCount: 3,
			randomizeCase: true,
			capitalize: true,
			joinWith: false,
		}) as string[];
		for (const p of parts) assert.ok(/^[A-Z]/.test(p), `Unexpected '${p}'`);
		if (parts.some((p) => /[a-z]/.test(p) && /[A-Z]/.test(p.slice(1)))) mixed = true;
	});
	assert.ok(mixed, "expected the rest of some word to still be random-cased");
});

test("capitalize tolerates empty words in custom lists", () => {
	const g = createGenerator({ adjs: [""] });
	assert.deepStrictEqual(
		g.getRandomHumanReadable({
			...none,
			adjCount: 2,
			capitalize: true,
			joinWith: "-",
		}),
		"-",
	);
	// the sentence helper shares the same first-letter helper
	assert.deepStrictEqual(
		g.getRandomSentence([{ ...none, adjCount: 1 }], 0).endsWith("."),
		true,
	);
});

test("joinWith: false returns array; joinWith: undefined uses default", () => {
	const arr = getRandomHumanReadable({ joinWith: false });
	assert.ok(Array.isArray(arr));
	const str = getRandomHumanReadable({ joinWith: undefined });
	assert.deepStrictEqual(typeof str, "string");
	assert.ok((str as string).includes("-"));
});

test("invalid count inputs throw TypeError", () => {
	assert.throws(() => getRandomHumanReadable({ adjCount: Infinity }), TypeError);
	assert.throws(() => getRandomHumanReadable({ adjCount: NaN }), TypeError);
	assert.throws(() => getRandomHumanReadable({ adjCount: -1 }), TypeError);
	assert.throws(() => getRandomHumanReadable({ adjCount: 1.5 }), TypeError);
	assert.throws(() => getRandomHumanReadable({ syllablesCount: -2 }), TypeError);
});

test("invalid joinWith throws TypeError", () => {
	assert.throws(
		() => getRandomHumanReadable({ joinWith: null as unknown as false }),
		TypeError,
	);
	assert.throws(
		() => getRandomHumanReadable({ joinWith: 0 as unknown as false }),
		TypeError,
	);
});

test("getRandomSentence covers both branches and validates probability", () => {
	assert.deepStrictEqual(getRandomSentence([], 0).endsWith("."), true);
	assert.ok(/ (and|or) /.test(getRandomSentence([], 0)));
	assert.deepStrictEqual(getRandomSentence([], 1).split(" ").length >= 1, true);
	assert.ok(!/ (and|or) /.test(getRandomSentence([], 1)));
	assert.throws(() => getRandomSentence([], 1.1), RangeError);
	assert.throws(() => getRandomSentence([], -0.1), RangeError);
	assert.throws(() => getRandomSentence([], NaN as number), RangeError);
});

test("getRandomParagraph validates min/max and probability", () => {
	assert.throws(() => getRandomParagraph(5, 2), RangeError);
	assert.throws(() => getRandomParagraph(-1, 3), TypeError);
	assert.throws(() => getRandomParagraph(1, 1.5), TypeError);
	assert.throws(() => getRandomParagraph(1, 5, 2), RangeError);
	const single = getRandomParagraph(1, 1);
	assert.ok(single.endsWith("."));
});

test("custom rhrOptions are honored by getRandomSentence", () => {
	const s = getRandomSentence([{ ...none, adjCount: 0, nounsCount: 1 }], 1);
	assert.deepStrictEqual(s.split(" ").length, 1);
});

test("bias smoke: every sampled word exists in its source list", () => {
	times(200, () => {
		assert.ok(data.adjs.includes(getRandomAdj()));
		assert.ok(data.colors.includes(getRandomColor()));
		assert.ok(data.nouns.includes(getRandomNoun()));
	});
});

test("source word lists contain no duplicates", () => {
	assert.deepStrictEqual(new Set(data.adjs).size, data.adjs.length);
	assert.deepStrictEqual(new Set(data.colors).size, data.colors.length);
	assert.deepStrictEqual(new Set(data.nouns).size, data.nouns.length);
});

test("source word lists do not share words", () => {
	const all = [...data.adjs, ...data.colors, ...data.nouns];
	assert.deepStrictEqual(
		all.filter((w, i) => all.indexOf(w) !== i),
		[],
	);
});

test("source word lists contain only plain lowercase words of 3 to 12 letters", () => {
	const all = [...data.adjs, ...data.colors, ...data.nouns];
	assert.deepStrictEqual(
		all.filter((w) => !/^[a-z]{3,12}$/.test(w)),
		[],
	);
});

test("createGenerator: custom rng makes output deterministic", () => {
	const g1 = createGenerator({ rng: mulberry32(42) });
	const g2 = createGenerator({ rng: mulberry32(42) });
	const seq1 = Array.from({ length: 20 }, () => g1.getRandomHumanReadable());
	const seq2 = Array.from({ length: 20 }, () => g2.getRandomHumanReadable());
	assert.deepStrictEqual(seq1, seq2);
	const g3 = createGenerator({ rng: mulberry32(43) });
	const seq3 = Array.from({ length: 20 }, () => g3.getRandomHumanReadable());
	assert.ok(JSON.stringify(seq1) !== JSON.stringify(seq3));
});

test("createGenerator: custom word lists are honored", () => {
	const g = createGenerator({
		adjs: ["alpha"],
		colors: ["red"],
		nouns: ["thing"],
	});
	assert.deepStrictEqual(g.getRandomAdj(), "alpha");
	assert.deepStrictEqual(g.getRandomColor(), "red");
	assert.deepStrictEqual(g.getRandomNoun(), "thing");
	assert.deepStrictEqual(g.getRandomHumanReadable(), "alpha-red-thing-thing");
	assert.deepStrictEqual(g.data.adjs, ["alpha"]);
});

test("createGenerator: empty lists rejected", () => {
	assert.throws(() => createGenerator({ adjs: [] }), TypeError);
	assert.throws(() => createGenerator({ colors: [] }), TypeError);
	assert.throws(() => createGenerator({ nouns: [] }), TypeError);
	assert.throws(
		() => createGenerator({ rng: 123 as unknown as () => number }),
		TypeError,
	);
});

test("createGenerator: full surface is exposed and works", () => {
	const g = createGenerator({ rng: mulberry32(1) });
	assert.ok("aeiouy".includes(g.getRandomVowel()));
	assert.ok("bcdfghjklmnpqrstvwxz".includes(g.getRandomConsonant()));
	assert.deepStrictEqual(g.getRandomSyllable().length, 2);
	assert.ok("0123456789".includes(g.getRandomDigit()));
	assert.ok(g.getRandomSpecialChar().length === 1);
	assert.deepStrictEqual(g.randomizeCase("aaaa").length, 4);
	assert.ok(typeof g.getRandomSentence() === "string");
	assert.ok(typeof g.getRandomParagraph(1, 2) === "string");
});

test("setRandomSource: swaps the default-generator rng deterministically", () => {
	const original = getRandomSource();
	try {
		const seeded = mulberry32(7);
		setRandomSource(seeded);
		assert.deepStrictEqual(getRandomSource(), seeded);
		setRandomSource(mulberry32(7));
		const a = Array.from({ length: 5 }, () => getRandomAdj());
		setRandomSource(mulberry32(7));
		const b = Array.from({ length: 5 }, () => getRandomAdj());
		assert.deepStrictEqual(a, b);
	} finally {
		setRandomSource(original);
	}
});

test("setRandomSource: rejects non-function", () => {
	assert.throws(() => setRandomSource(123 as unknown as () => number), TypeError);
});
