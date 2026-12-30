// The CLI behind the npm `bin` (`bin.ts`). Node only, not exported from `mod.ts` and not
// published to JSR: the library itself stays free of runtime APIs.

import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { createGenerator, type Options } from "./random-human-readable.ts";

const USAGE = `
random-human-readable: Generate random but human-readable strings.

Usage: npx @marianmeres/random-human-readable [command] [options]

Prints one result per line to stdout and nothing else.

Commands:
  (none)               Words joined into one string: adjectives, colors, nouns, then
                       syllables, digits and special chars (always in this order)
  sentence             A placeholder sentence (lorem ipsum alternative)
  paragraph            A placeholder paragraph

Options:
  -n, --count <n>      How many results to generate (default: 1)
  --json               Print a JSON array of strings (an array even for one result)
  --seed <n>           Reproducible output: the same seed, options and package version
                       give the same results. Never use it for secrets
  --version            Print the version
  -h, --help           Show this help message

Options without a command:
  --adj <n>            Number of adjectives (default: 1)
  --colors <n>         Number of colors (default: 0)
  --nouns <n>          Number of nouns (default: 2)
  --syllables <n>      Number of nonsense syllables, as one part (default: 0)
  --digits <n>         Number of digits, as one part (default: 2)
  --special-chars <n>  Number of special characters, as one part (default: 0)
  --join-with <str>    Separator between the parts, may be empty (default: "-")
  --capitalize         Uppercase the first letter of each part (default: on, turn it
                       off with --no-capitalize)
  --randomize-case     Randomize the case of every letter that --capitalize leaves alone

Options for paragraph:
  --min-sentences <n>  Fewest sentences (default: 1)
  --max-sentences <n>  Most sentences (default: 5)

Without --seed the randomness is cryptographically secure (Web Crypto).

Exit codes: 0 success, 2 invalid arguments (message on stderr, nothing on stdout).

Examples:
  npx @marianmeres/random-human-readable
  npx @marianmeres/random-human-readable -n 5 --nouns 1 --digits 0 --no-capitalize
  npx @marianmeres/random-human-readable --join-with "" --special-chars 1
  npx @marianmeres/random-human-readable -n 3 --seed 42 --json
  npx @marianmeres/random-human-readable paragraph --min-sentences 3
`.trim();

/**
 * What the words mode starts from. Not the library's defaults: these are the playground's
 * (`DEFAULTS` in playground/src/main.ts), so keep the two in step.
 */
const DEFAULTS: Readonly<Options> = {
	adjCount: 1,
	colorsCount: 0,
	nounsCount: 2,
	syllablesCount: 0,
	digitsCount: 2,
	specialCharsCount: 0,
	randomizeCase: false,
	capitalize: true,
	joinWith: "-",
};

/** The word count flags and the library option each one sets. */
const COUNT_FLAGS = {
	adj: "adjCount",
	colors: "colorsCount",
	nouns: "nounsCount",
	syllables: "syllablesCount",
	digits: "digitsCount",
	"special-chars": "specialCharsCount",
} as const satisfies Record<string, keyof Options>;

type CountFlag = keyof typeof COUNT_FLAGS;

/** The flags that apply to one command only ("" is no command); the rest apply to all. */
const COMMAND_FLAGS: Record<string, readonly string[]> = {
	"": [...Object.keys(COUNT_FLAGS), "join-with", "capitalize", "randomize-case"],
	sentence: [],
	paragraph: ["min-sentences", "max-sentences"],
};

/** The seeded generator keeps 32 bits of state, so larger seeds would only wrap around. */
const MAX_SEED = 0xffffffff;

/** Injectable output for {@link runCli}. */
export interface CliIo {
	/** stdout line writer. Default `console.log`. */
	out?: (line: string) => void;
	/** stderr line writer. Default `console.error`. */
	err?: (line: string) => void;
}

/** Invalid invocation → exit code 2. */
class UsageError extends Error {}

/**
 * Runs the CLI and returns its exit code: 0 success, 2 invalid arguments. Never calls
 * `process.exit`.
 *
 * @param args - Arguments without the runtime and script
 */
export function runCli(args: string[], io: CliIo = {}): number {
	const { out = console.log, err = console.error } = io;
	try {
		out(run(args));
		return 0;
	} catch (error) {
		if (!(error instanceof UsageError)) throw error;
		err(`Error: ${error.message}`);
		err("Run with --help for usage.");
		return 2;
	}
}

/** Returns what goes to stdout; throws {@link UsageError} on invalid arguments. */
function run(args: string[]): string {
	const { values, positionals } = parse(args);

	if (values.help) return USAGE;
	if (values.version) return getVersion();

	const [command = "", ...rest] = positionals;
	// an explicit empty argument (an unset shell variable) is a mistake, not "no command"
	if (positionals[0] === "" || !Object.hasOwn(COMMAND_FLAGS, command)) {
		throw new UsageError(
			`Unknown command '${command}', expected 'sentence', 'paragraph' or none.`,
		);
	}
	if (rest.length) throw new UsageError(`Unexpected argument '${rest[0]}'.`);
	assertFlagsApply(Object.keys(values), command);

	const count = toInt("count", values.count, 1) ?? 1;
	const seed = toInt("seed", values.seed, 0, MAX_SEED);
	const generator = createGenerator({
		rng: seed === undefined ? secureRandom : seededRandom(seed),
	});

	let generate: () => string;
	if (command === "sentence") {
		generate = () => generator.getRandomSentence();
	} else if (command === "paragraph") {
		const min = toInt("min-sentences", values["min-sentences"], 1) ?? 1;
		const max = toInt("max-sentences", values["max-sentences"], 1) ?? 5;
		if (min > max) {
			throw new UsageError(
				`--min-sentences (${min}) is greater than --max-sentences (${max}).`,
			);
		}
		generate = () => generator.getRandomParagraph(min, max);
	} else {
		const options: Options = {
			...DEFAULTS,
			joinWith: values["join-with"] ?? DEFAULTS.joinWith,
			capitalize: values.capitalize ?? DEFAULTS.capitalize,
			randomizeCase: values["randomize-case"] ?? DEFAULTS.randomizeCase,
		};
		for (const flag of Object.keys(COUNT_FLAGS) as CountFlag[]) {
			const key = COUNT_FLAGS[flag];
			options[key] = toInt(flag, values[flag], 0) ?? DEFAULTS[key];
		}
		// E.g. `--adj 0 --nouns 0 --digits 0`: an empty line would pass for a result.
		// Probed on a generator of its own, so the seeded one is not advanced.
		const probe = createGenerator({ rng: () => 0 });
		if (!probe.getRandomHumanReadable({ ...options, joinWith: false }).length) {
			throw new UsageError("Nothing to generate: every part's count is 0.");
		}
		generate = () => generator.getRandomHumanReadable(options);
	}

	const results = Array.from({ length: count }, generate);
	return values.json ? JSON.stringify(results) : results.join("\n");
}

function parse(args: string[]) {
	try {
		return parseArgs({
			args,
			strict: true,
			allowPositionals: true,
			allowNegative: true, // `--no-capitalize`: it is on by default
			options: {
				count: { type: "string", short: "n" },
				json: { type: "boolean" },
				seed: { type: "string" },
				version: { type: "boolean" },
				help: { type: "boolean", short: "h" },
				adj: { type: "string" },
				colors: { type: "string" },
				nouns: { type: "string" },
				syllables: { type: "string" },
				digits: { type: "string" },
				"special-chars": { type: "string" },
				"join-with": { type: "string" },
				capitalize: { type: "boolean" },
				"randomize-case": { type: "boolean" },
				"min-sentences": { type: "string" },
				"max-sentences": { type: "string" },
			},
		});
	} catch (error) {
		throw new UsageError((error as Error).message);
	}
}

/** A flag that belongs to another command is an error, never silently ignored. */
function assertFlagsApply(flags: string[], command: string): void {
	for (const [owner, owned] of Object.entries(COMMAND_FLAGS)) {
		if (owner === command) continue;
		const flag = flags.find((f) => owned.includes(f));
		if (flag) {
			throw new UsageError(
				owner
					? `--${flag} only works with the '${owner}' command.`
					: `--${flag} does not work with the '${command}' command.`,
			);
		}
	}
}

/** Parses a flag's integer value; `undefined` (flag not given) passes through. */
function toInt(
	flag: string,
	value: string | undefined,
	min: number,
	max: number = Number.MAX_SAFE_INTEGER,
): number | undefined {
	if (value === undefined) return undefined;
	const n = /^\d+$/.test(value) ? Number(value) : Number.NaN;
	if (n >= min && n <= max) return n;
	const range = max === Number.MAX_SAFE_INTEGER ? `>= ${min}` : `from ${min} to ${max}`;
	throw new UsageError(`--${flag} must be an integer ${range}, got '${value}'.`);
}

/** `Math.random` replacement good enough for passwords. */
function secureRandom(): number {
	return crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
}

/** mulberry32, the same generator as in the README's `createGenerator` example. */
function seededRandom(seed: number): () => number {
	let s = seed;
	return () => {
		s = (s + 0x6d2b79f5) >>> 0;
		let t = s;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
	};
}

/** Version from package.json, one level above both `src/` and the published `dist/`. */
function getVersion(): string {
	const url = new URL("../package.json", import.meta.url);
	return JSON.parse(readFileSync(url, "utf8")).version;
}
