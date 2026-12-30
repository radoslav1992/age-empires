/**
 * The game is written in English. On a page with <html lang="bg"> every text is looked up in src/bg.ts, by its
 * English wording. The Worker and the tests have no page, so for them this file changes nothing.
 */
export const BG = (globalThis as { document?: { documentElement: { lang: string } } }).document?.documentElement.lang === 'bg';

let texts: Record<string, string> = {};
/** Has to be done before the first text is shown. English players never load the dictionary. */
export async function loadTexts(): Promise<void> { if (BG) texts = (await import('./bg')).TEXTS; }

export type Value = string | number | undefined;
/** Puts values into the holes {0}, {1} and so on. */
export const fill = (text: string, values: Value[]) => text.replace(/\{(\d)\}/g, (hole, i) => String(values[+i] ?? hole));
export const t = (text: string, ...values: Value[]) => fill(texts[text] ?? text, values);
/** One text for exactly one, and another for every other number. */
export const tn = (n: number, one: string, many: string, ...values: Value[]) => t(n === 1 ? one : many, ...values);

/** A unit in the middle of a sentence, where English keeps the capital letter and Bulgarian does not. */
export const low = (name: string) => (BG ? t(name).toLowerCase() : name);

/** Marks a text in a table that is made before the dictionary is there. It goes through `t` where it is shown. */
export const later = (text: string) => text;

/** A number with decimals, written the way of the language. */
export const decimals = (n: number, digits = 1) => (BG ? n.toFixed(digits).replace('.', ',') : n.toFixed(digits));
/** For whole numbers, `toLocaleString`, and dates. */
export const LOCALE = BG ? 'bg-BG' : 'en-US';
