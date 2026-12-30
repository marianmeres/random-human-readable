# @marianmeres/random-human-readable — Agent Guide

## Quick Reference

- **Stack**: TypeScript (erasable-only), zero runtime deps, runtime-neutral library (no
  runtime APIs) plus a Node CLI. Node LTS (`.node-version`) for tooling and tests; pnpm, `node:test`, `tsc`, Biome
- **Registries**: npm gets `dist/` (manifest `package.json`, the version of record); JSR gets
  the `.ts` source (manifest `jsr.json`, no version)
- **CLI**: `npx @marianmeres/random-human-readable` (bin `random-human-readable`, npm only) |
  from source: `node src/bin.ts --help`
- **Test**: `pnpm test` | **Watch**: `pnpm run test:watch` | **Coverage**: `pnpm run test:coverage`
- **Gate**: `pnpm run ci` (typecheck + lint + test + playground stamp check; what CI runs).
  Lint warnings fail it too
- **Build npm**: `pnpm run build` (tsc → `dist/`) | **JSR dry run**: `pnpm run jsr:check`
- **Playground**: `pnpm run playground:dev` (dev, does not stamp) | `pnpm run playground:build`
  (`@marianmeres/bundle` → `playground/dist/bundle.js`, committed; `--stamp` sets the page's
  `<script src>` to `./dist/bundle.js?v=<hash>`, so a deploy changes the URL only when the
  bundle changed) | `pnpm run playground:check` (`--stamp-check`: page and bundle agree)
- **Format**: `pnpm run format` (Biome)
- **Release**: `pnpm run rp` / `pnpm run rpm` (patch / minor; publishes npm + JSR; human action)

## Project Structure

```
/src
  mod.ts                       — Entry point (re-exports)
  random-human-readable.ts     — All library implementation
  cli.ts                       — CLI: runCli(args, io) returns the exit code (node:util parseArgs)
  bin.ts                       — npm `bin` entry: runs runCli, sets process.exitCode
  adjs.ts                      — Adjectives word list (828 items)
  colors.ts                    — Color names list (109 items, plain English, not CSS keywords)
  nouns.ts                     — Nouns word list (2138 items)
/tests
  random-human-readable.test.ts — Runtime tests (node:test)
  cli.test.ts                  — CLI tests: runCli() in-process, plus a spawned src/bin.ts
  types.test-d.ts              — Compile-time type assertions (checked by `pnpm run typecheck`)
/scripts
  gen-playground-version.ts    — Writes playground/src/version.generated.ts (gitignored)
  gen-playground-theme.ts      — Regenerates playground/theme.css from design-tokens
/playground                    — Browser demo (https://rhr.meres.sk/): src/main.ts → dist/bundle.js (committed)
package.json                   — Manifest of record: version, npm exports and bin, scripts, dev deps
jsr.json                       — JSR manifest: exports, Deno lib, publish.include/exclude (no version)
tsconfig.json                  — Type gate (src, tests, scripts; noEmit)
tsconfig.build.json            — src → dist (ESM + .d.ts) for npm
playground/tsconfig.json       — DOM-typed config for the playground (bundle --strict)
```

## Public API

| Export                   | Signature                                            | Returns                                  |
| ------------------------ | ---------------------------------------------------- | ---------------------------------------- |
| `data`                   | `{ adjs, colors, nouns }`                            | Raw word lists                           |
| `getRandomHumanReadable` | `(options?: Partial<Options>) => string \| string[]` | Main generator                           |
| `getRandomSentence`      | `(rhrOptions?, probability?) => string`              | Random sentence                          |
| `getRandomParagraph`     | `(min?, max?, probability?) => string`               | Random paragraph                         |
| `getRandomAdj`           | `() => string`                                       | Random adjective                         |
| `getRandomColor`         | `() => string`                                       | Random color name                        |
| `getRandomNoun`          | `() => string`                                       | Random noun                              |
| `getRandomVowel`         | `() => string`                                       | Single vowel                             |
| `getRandomConsonant`     | `() => string`                                       | Single consonant                         |
| `getRandomSyllable`      | `() => string`                                       | CV syllable                              |
| `getRandomDigit`         | `() => string`                                       | Random digit (0-9)                       |
| `getRandomSpecialChar`   | `() => string`                                       | Random special char                      |
| `randomizeCase`          | `(str: string) => string`                            | Random case per char                     |
| `createGenerator`        | `(opts?: GeneratorOptions) => Generator`             | Factory bound to custom word lists / rng |
| `setRandomSource`        | `(rng: () => number) => void`                        | Swap default generator's rng             |
| `getRandomSource`        | `() => () => number`                                 | Read default generator's rng             |

## Options Interface

```typescript
interface Options {
	adjCount: number; // default: 1
	colorsCount: number; // default: 1
	nounsCount: number; // default: 2
	syllablesCount: number; // default: 0
	digitsCount: number; // default: 0
	specialCharsCount: number; // default: 0
	randomizeCase: boolean; // default: false
	capitalize: boolean; // default: false (first letter of each part; applied after randomizeCase)
	joinWith: string | false; // default: "-"
}
```

## Critical Conventions

1. All library implementation in single file `src/random-human-readable.ts`
2. Entry point `src/mod.ts` only re-exports, and never the CLI: `node:*` imports live in
   `cli.ts` / `bin.ts` only (the library also runs in browsers)
3. Word lists are plain string arrays — no dependencies. They are hand-curated and alphabetical;
   the tests enforce `/^[a-z]{3,12}$/` and that no word repeats, within a list or across the
   three. By convention: single everyday English words only (no glued compounds such as
   `lightsalmon`), no quantities or insults among the adjectives, no people or body parts
   among the nouns (next to a color they read as an insult), nothing grim or vulgar
4. `joinWith: false` returns `string[]` instead of `string`
5. Module-level exports are bound to a default generator created from the built-in word lists and `Math.random`. Both can be swapped via `setRandomSource()` (rng only) or replaced wholesale via `createGenerator()` (rng + lists).
6. All count options validate to non-negative integers; `shorterSentenceProbability` validates to `[0, 1]`. Invalid input throws `TypeError`/`RangeError` rather than coercing.
7. Runtime policy: Node at the keyboard, npm as the registry. No `Deno.*`, `Bun.*`, `jsr:` or
   `npm:` specifiers in source, tests or scripts. The suite runs on Node (the gate) and on Deno
   (`pnpm run test:deno`, via `jsr.json`), so tests use only `node:test` + `node:assert/strict`. The CLI
   is Node only: `cli.ts`, `bin.ts` and `cli.test.ts` are left out of the JSR package and of
   `test:deno`.
8. Erasable TypeScript: no `enum`, `namespace`, constructor parameter properties; `import type`
   for type-only imports; relative imports keep their `.ts` extension (`tsc` rewrites them to
   `.js` for npm). Node strips types and never checks them: `pnpm run typecheck` is the only
   type gate.
9. Formatting: Biome (tabs, 4 wide, 90 columns, double quotes); manifests at 2 spaces. Vendored
   `playground/reboot.css` and generated `playground/theme.css` are excluded.

## CLI Contract

Keep `USAGE` in `src/cli.ts`, the CLI section of [API.md](./API.md) and `tests/cli.test.ts` in step.

- Commands: none (words), `sentence`, `paragraph`. Flags of the words mode are the `Options`
  names in kebab-case without `Count` (`specialCharsCount` → `--special-chars`)
- Defaults of the words mode are `DEFAULTS` in `src/cli.ts`, not the library's: they mirror the
  playground's `DEFAULTS` (`playground/src/main.ts`: no color, 2 digits, capitalize on). Change
  the two together. `--no-capitalize` turns off what is on by default
- stdout carries results only: one per line, or one JSON array of strings with `--json`
  (always an array). Messages go to stderr
- Exit codes: `0` success, `2` invalid arguments. Anything ambiguous is an error, never
  ignored: another command's flag, an unknown command, all counts `0`
- Randomness: Web Crypto, never `Math.random` (people make passwords with it); `--seed` is
  mulberry32, identical to the README's `createGenerator` example. Changing the word lists or
  the order of rng draws changes seeded output, and so does changing the defaults

## Validation Rules (enforced at runtime)

| Input                                     | Constraint                                        | Throws       |
| ----------------------------------------- | ------------------------------------------------- | ------------ |
| Any `*Count` option                       | Non-negative integer (`Number.isInteger && >= 0`) | `TypeError`  |
| `joinWith`                                | `string` or literal `false`                       | `TypeError`  |
| `shorterSentenceProbability`              | Number in `[0, 1]`                                | `RangeError` |
| `getRandomParagraph` min/max              | `minSentences <= maxSentences`                    | `RangeError` |
| `createGenerator` word lists              | Non-empty array                                   | `TypeError`  |
| `createGenerator` / `setRandomSource` rng | `typeof === "function"`                           | `TypeError`  |

Explicit `undefined` for any option falls back to its default (does not throw).

## Documentation Index

- [README.md](./README.md) — User-facing usage and quick examples
- [API.md](./API.md) — Complete API and CLI reference

## Before Making Changes

- [ ] Check existing patterns in the implementation file
- [ ] Run `pnpm run ci` and `pnpm run test:coverage` (must hit 100% branch coverage of `src/`)
- [ ] Run `pnpm run format`
- [ ] If an `Options` field is added: add its CLI flag too (see CLI Contract)
- [ ] If word lists change: update counts in [README.md](./README.md), [API.md](./API.md), and this file
- [ ] If the playground changes: `pnpm run playground:build` before committing, so the
      committed `playground/dist/bundle.js` and its `?v=` stamp in `playground/index.html` agree
      (`pnpm run ci` fails otherwise, in `playground:check`; `playground:dev` rewrites the
      bundle without stamping)
