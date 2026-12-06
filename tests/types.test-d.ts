// Compile-time-only assertions about getRandomHumanReadable's return type.
// This file is type-checked by `pnpm run typecheck` (tsconfig.json includes tests/)
// but executes nothing: its name does not match the `*.test.ts` run pattern.

import { createGenerator, getRandomHumanReadable } from "../src/random-human-readable.ts";

type Equals<A, B> =
	(<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;

const assertType = <_T extends true>(): void => {};

// Assert on calls, not on `ReturnType<typeof fn>`: for a generic function ReturnType
// ignores the type parameters' defaults and yields `unknown`.

// No args -> default joinWith "-" -> string
{
	const r = getRandomHumanReadable();
	assertType<Equals<typeof r, string>>();
}

// Options without joinWith -> default "-" -> string
{
	const r = getRandomHumanReadable({ adjCount: 2 });
	assertType<Equals<typeof r, string>>();
}

// joinWith: string -> string
{
	const r = getRandomHumanReadable({ joinWith: "_" });
	assertType<Equals<typeof r, string>>();
}

// joinWith: false -> string[]
{
	const r = getRandomHumanReadable({ joinWith: false });
	assertType<Equals<typeof r, string[]>>();
}

// joinWith: undefined -> string (default applied)
{
	const r = getRandomHumanReadable({ joinWith: undefined });
	assertType<Equals<typeof r, string>>();
}

// createGenerator returns the same surface
{
	const g = createGenerator();
	const s = g.getRandomHumanReadable();
	assertType<Equals<typeof s, string>>();
	const arr = g.getRandomHumanReadable({ joinWith: false });
	assertType<Equals<typeof arr, string[]>>();
	const o = g.getRandomHumanReadable({ adjCount: 2 });
	assertType<Equals<typeof o, string>>();
}
