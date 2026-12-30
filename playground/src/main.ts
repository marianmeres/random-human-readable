/**
 * Playground app for `@marianmeres/random-human-readable`.
 *
 * Built with `@marianmeres/vanilla`: explicit reactive state (`observable` /
 * `computed`), markup that lives in `<template>`s (`fromTemplate` / `refs`),
 * and a single delegated listener tree (`delegate`). All wiring is torn down by
 * the view's `track()`-based lifecycle.
 *
 * This is browser code: `playground/tsconfig.json` types it against the DOM (the
 * root `tsconfig.json` targets Node, for the library, its tests and scripts).
 *
 * Bundle with: `pnpm run playground:build` (→ `playground/dist/bundle.js`).
 */
import {
	computed,
	createView,
	delegate,
	fromTemplate,
	observable,
	reactTo,
	refs,
} from "@marianmeres/vanilla";
import { getRandomHumanReadable, type Options } from "../../src/mod.ts";
import { VERSION } from "./version.generated.ts";

/* ---- Config --------------------------------------------------------------- */

interface SliderDef {
	key: keyof Options;
	label: string;
	min: number;
	max: number;
	value: number;
	/** Visually de-emphasized (the original "secondary" columns). */
	muted?: boolean;
}

/** The sliders, in display order. Their defaults are the CLI's too (`src/cli.ts`). */
const SLIDERS: SliderDef[] = [
	{ key: "adjCount", label: "adjectives", min: 0, max: 5, value: 1 },
	{ key: "colorsCount", label: "colors", min: 0, max: 5, value: 0 },
	{ key: "nounsCount", label: "nouns", min: 0, max: 5, value: 2 },
	{
		key: "syllablesCount",
		label: "syllables",
		min: 0,
		max: 10,
		value: 0,
		muted: true,
	},
	{
		key: "digitsCount",
		label: "digits",
		min: 0,
		max: 10,
		value: 2,
		muted: true,
	},
	{
		key: "specialCharsCount",
		label: "special chars",
		min: 0,
		max: 10,
		value: 0,
		muted: true,
	},
];

/** The boolean switches. Each key is also its checkbox's `data-ref`. */
const FLAGS: (keyof Options)[] = ["randomizeCase", "capitalize"];

/**
 * The `joinWith` choices, in display order; the first is the library's default. Built
 * as `<option>`s here rather than in the markup, so the blank values (a space, the
 * empty string) stay exact and get a readable label.
 */
const JOINERS: { value: string; label: string }[] = [
	{ value: "-", label: "- (hyphen)" },
	{ value: "_", label: "_ (underscore)" },
	{ value: " ", label: "space" },
	{ value: "", label: "nothing" },
];

const RESULT_COUNT = 10;
/** Must match the literal in the anti-FOUC inline script in index.html. */
const THEME_KEY = "rhr-playground-theme";
/** The options that differ from DEFAULTS, as JSON. */
const OPTS_KEY = "rhr-playground-options";

/** What the playground starts with, and what "reset to defaults" restores. */
const DEFAULTS: Readonly<Record<string, unknown>> = Object.freeze({
	randomizeCase: false,
	capitalize: true,
	joinWith: JOINERS[0].value,
	...Object.fromEntries(SLIDERS.map((s) => [s.key, s.value])),
});

/* ---- Persistence: the options survive a reload ------------------------------
 * Only the options that differ from DEFAULTS are stored, so a default changed in
 * a later version reaches everyone who never touched that option. A stored value
 * its control can no longer show (a slider range or the joiner list changed since)
 * is dropped, and that option falls back to its default. Storage that is blocked,
 * full or holds garbage is never an error: the options just aren't remembered. */

const isValidOpt = (key: string, v: unknown): boolean => {
	const slider = SLIDERS.find((s) => s.key === key);
	if (slider) {
		return (
			Number.isInteger(v) &&
			(v as number) >= slider.min &&
			(v as number) <= slider.max
		);
	}
	if ((FLAGS as string[]).includes(key)) return typeof v === "boolean";
	if (key === "joinWith") return JOINERS.some((j) => j.value === v);
	return false;
};

const changedOpts = (o: Partial<Options>): Record<string, unknown> =>
	Object.fromEntries(Object.entries(o).filter(([k, v]) => v !== DEFAULTS[k]));

const loadOpts = (): Partial<Options> => {
	const out: Record<string, unknown> = { ...DEFAULTS };
	try {
		const stored = JSON.parse(localStorage.getItem(OPTS_KEY) ?? "{}");
		for (const [k, v] of Object.entries(stored)) if (isValidOpt(k, v)) out[k] = v;
	} catch {
		/* blocked storage or bad JSON: defaults */
	}
	return out as Partial<Options>;
};

const saveOpts = (o: Partial<Options>): void => {
	const changed = changedOpts(o);
	try {
		if (Object.keys(changed).length) {
			localStorage.setItem(OPTS_KEY, JSON.stringify(changed));
		} else {
			localStorage.removeItem(OPTS_KEY);
		}
	} catch {
		/* blocked or full storage: not remembered */
	}
};

/* ---- State (module-level: outlives any view) ------------------------------ */

const opts = observable<Partial<Options>>(loadOpts());
opts.subscribe(saveOpts);
// Bumped by "Refresh" to re-roll the results without changing the options.
const nonce = observable(0);

// Re-roll whenever the options OR the refresh nonce change. `computed` caches
// and only fans out when the array reference changes (every roll → new array).
const results = computed([opts, nonce], () =>
	Array.from(
		{ length: RESULT_COUNT },
		() => getRandomHumanReadable(opts.get()) as string,
	),
);

/* ---- Theme (page-level, class-based: matches the design-tokens `.dark`) ----
 * The class is set pre-paint by the inline script in index.html; this keeps it
 * and the browser chrome color (<meta name="theme-color">) in sync afterwards. */

const prefersDark = (): boolean =>
	globalThis.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false;

const applyTheme = (dark: boolean): void => {
	const root = document.documentElement;
	root.classList.toggle("dark", dark);
	const bg = getComputedStyle(root).getPropertyValue("--stuic-color-background").trim();
	if (bg) {
		document.querySelector('meta[name="theme-color"]')?.setAttribute("content", bg);
	}
};

let isDark = (() => {
	const stored = localStorage.getItem(THEME_KEY);
	return stored ? stored === "dark" : prefersDark();
})();
applyTheme(isDark);

const toggleTheme = (): void => {
	isDark = !isDark;
	applyTheme(isDark);
	localStorage.setItem(THEME_KEY, isDark ? "dark" : "light");
};

/* ---- Clipboard ------------------------------------------------------------ */

let copyTimer: ReturnType<typeof setTimeout> | undefined;

const clearCopied = (scope: ParentNode): void => {
	for (const e of scope.querySelectorAll(".result.copied"))
		e.classList.remove("copied");
};

// Fallback for non-secure contexts (e.g. a plain-IP http LAN address) where
// the async Clipboard API is unavailable. Selects the iOS-friendly way, since
// a plain `.select()` is unreliable on iOS Safari. Returns whether it copied.
const legacyCopy = (text: string): boolean => {
	const ta = document.createElement("textarea");
	ta.value = text;
	ta.readOnly = true;
	ta.contentEditable = "true";
	ta.style.cssText = "position:fixed;top:0;left:0;opacity:0";
	document.body.appendChild(ta);
	const range = document.createRange();
	range.selectNodeContents(ta);
	const sel = globalThis.getSelection();
	sel?.removeAllRanges();
	sel?.addRange(range);
	ta.setSelectionRange(0, text.length);
	let ok = false;
	try {
		ok = document.execCommand("copy");
	} catch {
		/* give up silently */
	}
	ta.remove();
	return ok;
};

const copy = async (btn: HTMLElement): Promise<void> => {
	const text = btn.textContent ?? "";
	if (!text) return;
	let ok = false;
	try {
		await navigator.clipboard.writeText(text);
		ok = true;
	} catch {
		ok = legacyCopy(text);
	}
	if (!ok) return; // never show false "Copied!" feedback
	const root = btn.closest(".results") ?? document;
	if (copyTimer) clearTimeout(copyTimer);
	clearCopied(root);
	btn.classList.add("copied");
	copyTimer = setTimeout(() => clearCopied(root), 2000);
};

/* ---- View ----------------------------------------------------------------- */

const app = createView((track) => {
	const el = fromTemplate("tpl-app");
	const r = refs(el);

	// Build the sliders from the template; remember their value/input nodes so
	// the opts -> DOM sync below can address them without re-querying.
	const outputOf: Record<string, HTMLElement> = {};
	const inputOf: Record<string, HTMLInputElement> = {};
	for (const def of SLIDERS) {
		const ctl = fromTemplate("tpl-control");
		const cr = refs(ctl);
		const input = cr.input as HTMLInputElement;
		input.id = `ctl-${def.key}`;
		(cr.label as HTMLLabelElement).htmlFor = input.id; // explicit label association
		cr.label.textContent = def.label;
		input.min = String(def.min);
		input.max = String(def.max);
		input.value = String(def.value);
		input.dataset.key = def.key;
		if (def.muted) ctl.classList.add("control--muted");
		outputOf[def.key] = cr.value;
		inputOf[def.key] = input;
		r.controls.appendChild(ctl);
	}

	const joinWith = r.joinWith as HTMLSelectElement;
	for (const j of JOINERS) joinWith.add(new Option(j.label, j.value));

	// One-directional sync: opts → DOM (value labels, slider positions, switches, joiner,
	// and the reset link, which takes no room from the layout while there is nothing to
	// reset: `visibility`, not `hidden`).
	track(
		reactTo([opts], () => {
			const o = opts.get() as Record<string, number | boolean>;
			for (const def of SLIDERS) {
				const v = String(o[def.key] as number);
				outputOf[def.key].textContent = v;
				if (inputOf[def.key].value !== v) inputOf[def.key].value = v;
			}
			for (const key of FLAGS) (r[key] as HTMLInputElement).checked = !!o[key];
			joinWith.value = String(o.joinWith);
			const atDefaults = Object.keys(changedOpts(o)).length === 0;
			r.reset.style.visibility = atDefaults ? "hidden" : "";
		}),
	);

	// Render the result list whenever the rolled strings change.
	track(
		results.subscribe((list) => {
			const allEmpty = list.every((s) => s === "");
			r.empty.hidden = !allEmpty;
			r.results.hidden = allEmpty;
			r.results.replaceChildren();
			if (allEmpty) return;
			for (const str of list) {
				const li = fromTemplate("tpl-result");
				refs(li).result.textContent = str;
				r.results.appendChild(li);
			}
		}),
	);

	// One delegated listener tree for the whole view (events bubble to `el`).
	track(
		delegate(el, {
			setCount: (_e, input) => {
				const { dataset, value } = input as HTMLInputElement;
				const { key } = dataset;
				if (!key) return;
				const v = parseInt(value, 10);
				if (v === (opts.get() as Record<string, number>)[key]) return; // no-op
				opts.update((o) => ({ ...o, [key]: v }));
			},
			setFlag: (_e, input) => {
				const { dataset, checked } = input as HTMLInputElement;
				const { ref } = dataset;
				if (!ref) return;
				opts.update((o) => ({ ...o, [ref]: checked }));
			},
			setJoinWith: (_e, select) => {
				const { value } = select as HTMLSelectElement;
				opts.update((o) => ({ ...o, joinWith: value }));
			},
			refresh: () => nonce.update((n) => n + 1),
			reset: () => opts.set({ ...DEFAULTS } as Partial<Options>),
			toggleTheme: () => toggleTheme(),
			copy: (_e, btn) => copy(btn),
		}),
	);

	r.version.textContent = `v${VERSION}`;

	return { el };
});

const root = document.getElementById("app");
if (!root) throw new Error("The page has no #app element.");
root.appendChild(app.el);
