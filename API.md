# API

- [CLI](#cli)
- [Functions](#functions)
- [Constants](#constants)
- [Types](#types)

## CLI

```
npx @marianmeres/random-human-readable [command] [options]
```

The binary is called `random-human-readable` once the package is installed. It ships with the
npm package only, not with the JSR one.

| Command     | Generates                    | Library equivalent       |
| ----------- | ---------------------------- | ------------------------ |
| _(none)_    | Words joined into one string | `getRandomHumanReadable` |
| `sentence`  | A placeholder sentence       | `getRandomSentence`      |
| `paragraph` | A placeholder paragraph      | `getRandomParagraph`     |

Options for every command:

| Option              | Does                                                                            |
| ------------------- | ------------------------------------------------------------------------------- |
| `-n`, `--count <n>` | How many results to generate. Default: `1`                                      |
| `--json`            | Print a JSON array of strings (an array even for one result)                    |
| `--seed <n>`        | Reproducible output, integer from `0` to `4294967295`. Never use it for secrets |
| `--version`         | Print the version                                                               |
| `-h`, `--help`      | Show the usage                                                                  |

Options without a command. The defaults are the CLI's own (they match the playground), and
the ones in bold differ from the library's:

| Option                | Library option      | Default |
| --------------------- | ------------------- | ------- |
| `--adj <n>`           | `adjCount`          | `1`     |
| `--colors <n>`        | `colorsCount`       | **`0`** |
| `--nouns <n>`         | `nounsCount`        | `2`     |
| `--syllables <n>`     | `syllablesCount`    | `0`     |
| `--digits <n>`        | `digitsCount`       | **`2`** |
| `--special-chars <n>` | `specialCharsCount` | `0`     |
| `--join-with <str>`   | `joinWith`          | `"-"`   |
| `--capitalize`        | `capitalize`        | **on**  |
| `--randomize-case`    | `randomizeCase`     | off     |

`--no-capitalize` turns the capitalization off. With `--randomize-case` alone the first letter
of each part stays uppercase; add `--no-capitalize` to randomize that one too.

Options for `paragraph`:

| Option                | Does                           |
| --------------------- | ------------------------------ |
| `--min-sentences <n>` | Fewest sentences. Default: `1` |
| `--max-sentences <n>` | Most sentences. Default: `5`   |

**Output:** one result per line on stdout, or one JSON array with `--json`. No banner, no
colors.

**Exit codes:** `0` success, `2` invalid arguments (message on stderr, nothing on stdout). An
option that belongs to another command, and counts that are all `0`, are invalid too.

**Randomness:** Web Crypto by default. With `--seed` it is mulberry32: the same seed, options
and package version give the same output. A release that changes the word lists or the
defaults changes it.

**Separator starting with a dash:** write it with `=`, as in `--join-with=--` (a single `-` is
fine either way).

Custom word lists, and the parts as an array (`joinWith: false`), are available in the library
only.

---

## Functions

### `getRandomHumanReadable(options?)`

Generates a random human-readable string by combining adjectives, colors, nouns,
syllables, digits, and special characters.

**Parameters:**

- `options` (`Partial<Options>`, optional) — Configuration object:
    - `adjCount` (non-negative integer) — Number of adjectives. Default: `1`
    - `colorsCount` (non-negative integer) — Number of color names. Default: `1`
    - `nounsCount` (non-negative integer) — Number of nouns. Default: `2`
    - `syllablesCount` (non-negative integer) — Number of random syllables (joined as one segment). Default: `0`
    - `digitsCount` (non-negative integer) — Number of random digits (joined as one segment). Default: `0`
    - `specialCharsCount` (non-negative integer) — Number of random special characters (joined as one segment). Default: `0`
    - `randomizeCase` (boolean) — Randomly upper/lowercase each character. Default: `false`
    - `capitalize` (boolean) — Uppercase the first letter of each generated part. Applied after `randomizeCase`, so with both set every part starts uppercase and the rest stays random. Default: `false`
    - `joinWith` (string | false) — Separator string, or `false` to return array. Default: `"-"`

All count options are validated: passing a negative, fractional, `NaN`, or non-finite value throws `TypeError`. Passing an invalid `joinWith` (anything other than a `string` or `false`) throws `TypeError`. Explicit `undefined` for any option falls back to the default.

**Returns:** `string | string[]` — Joined string when `joinWith` is a string, array of parts when `joinWith` is `false`.

**Example:**

```typescript
getRandomHumanReadable();
// => "brave-coral-mountain-river"

getRandomHumanReadable({ adjCount: 0, colorsCount: 0, nounsCount: 3, joinWith: "." });
// => "mountain.river.piano"

getRandomHumanReadable({ joinWith: false });
// => ["brave", "coral", "mountain", "river"]

getRandomHumanReadable({ capitalize: true, joinWith: "" });
// => "BraveCoralMountainRiver"
```

---

### `getRandomSentence(rhrOptions?, shorterSentenceProbability?)`

Generates a random sentence using human-readable word combinations.

**Parameters:**

- `rhrOptions` (`Partial<Options>[]`, optional) — Array of option sets to randomly pick from. Default: mixed presets
- `shorterSentenceProbability` (number in `[0, 1]`, optional) — Probability of generating a shorter sentence. Out-of-range values throw `RangeError`. Default: `0.33`

**Returns:** `string`

**Example:**

```typescript
getRandomSentence();
// => "Brave coral mountain and river piano."
```

---

### `getRandomParagraph(minSentences?, maxSentences?, shorterSentenceProbability?)`

Generates a random paragraph of sentences.

**Parameters:**

- `minSentences` (non-negative integer, optional) — Minimum sentence count (inclusive). Default: `1`
- `maxSentences` (non-negative integer, optional) — Maximum sentence count (inclusive). Must be `>= minSentences`, otherwise throws `RangeError`. Default: `5`
- `shorterSentenceProbability` (number in `[0, 1]`, optional) — Probability of shorter sentences. Default: `0.33`

**Returns:** `string`

**Example:**

```typescript
getRandomParagraph(2, 4);
// => "Brave coral mountain river. Calm fierce piano and river mountain."
```

---

### `getRandomAdj()`

Returns a random adjective from the built-in list (828 items).

**Returns:** `string`

---

### `getRandomColor()`

Returns a random color name from the built-in list (109 items). The names are plain English
words (`amber`, `teal`, `terracotta`), not necessarily valid CSS color keywords.

**Returns:** `string`

---

### `getRandomNoun()`

Returns a random noun from the built-in list (2138 items).

**Returns:** `string`

---

### `getRandomVowel()`

Returns a random vowel (`a`, `e`, `i`, `o`, `u`, `y`).

**Returns:** `string`

---

### `getRandomConsonant()`

Returns a random consonant.

**Returns:** `string`

---

### `getRandomSyllable()`

Returns a random CV (consonant + vowel) syllable.

**Returns:** `string`

---

### `getRandomDigit()`

Returns a random digit character (`"0"` through `"9"`).

**Returns:** `string`

---

### `getRandomSpecialChar()`

Returns a random special character (excluding underscore).

**Returns:** `string`

---

### `randomizeCase(str)`

Randomly upper- or lowercases each character in the string.

**Parameters:**

- `str` (string) — Input string

**Returns:** `string`

**Example:**

```typescript
randomizeCase("hello");
// => "hElLo" (varies)
```

---

### `createGenerator(opts?)`

Creates a generator bound to custom word lists and/or a custom random source. Returns the same surface as the module-level exports.

**Parameters:**

- `opts` (`GeneratorOptions`, optional):
    - `adjs` (`readonly string[]`, optional) — Custom adjective list. Falls back to the built-in.
    - `colors` (`readonly string[]`, optional) — Custom color list.
    - `nouns` (`readonly string[]`, optional) — Custom noun list.
    - `rng` (`() => number`, optional) — Custom random source returning `[0, 1)`. Falls back to `Math.random`.

Empty word lists or non-function `rng` throw `TypeError`.

**Returns:** `Generator` — an object exposing `data`, `getRandomAdj`, `getRandomColor`, `getRandomNoun`, `getRandomVowel`, `getRandomConsonant`, `getRandomSyllable`, `getRandomDigit`, `getRandomSpecialChar`, `randomizeCase`, `getRandomHumanReadable`, `getRandomSentence`, `getRandomParagraph`.

**Example:**

```typescript
import { createGenerator } from "@marianmeres/random-human-readable";

const gen = createGenerator({ rng: seededRng(42) });
gen.getRandomHumanReadable(); // deterministic given the seed
```

---

### `setRandomSource(rng)` / `getRandomSource()`

Replaces / reads the random source used by the default module-level generator.

**Parameters:**

- `rng` (`() => number`) — function returning `[0, 1)`. Non-functions throw `TypeError`.

`setRandomSource` rebuilds the default generator using the new rng. Custom generators created via `createGenerator({ rng })` are unaffected.

---

## Constants

### `data`

`{ adjs: readonly string[], colors: readonly string[], nouns: readonly string[] }` — Raw word lists used by the default module-level generator.

---

## Types

### `Options`

```typescript
interface Options {
	adjCount: number;
	colorsCount: number;
	nounsCount: number;
	syllablesCount: number;
	randomizeCase: boolean;
	capitalize: boolean;
	digitsCount: number;
	specialCharsCount: number;
	joinWith: string | false;
}
```

All fields accept `Partial<Options>` — unspecified fields (and explicit `undefined`) use defaults.

### `GeneratorOptions`

```typescript
interface GeneratorOptions {
	adjs?: readonly string[];
	colors?: readonly string[];
	nouns?: readonly string[];
	rng?: () => number;
}
```

### `Generator`

The type returned by `createGenerator`. Mirrors the module-level public surface.
