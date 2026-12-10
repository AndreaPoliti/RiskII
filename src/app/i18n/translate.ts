import { MESSAGES_IT } from './messages.it';

/** Locale of the shipped catalog; plural rules and number formats follow it. */
export const LOCALE = 'it';

/** Plural forms of one message, keyed by Intl.PluralRules category. */
interface PluralForms {
  readonly one?: string;
  readonly other: string;
}

type Catalog = typeof MESSAGES_IT;

/** Dot path to every message of a catalog branch: a string or a set of plural forms. */
type PathsOf<T> = {
  [K in keyof T & string]: T[K] extends string | PluralForms ? K : `${K}.${PathsOf<T[K]>}`;
}[keyof T & string];

/** Key of one message in the catalog, such as 'lobby.saves.title'. */
export type MessageKey = PathsOf<Catalog>;

/** Values for the `{placeholder}` slots of a message; `count` also picks the plural form. */
export type MessageParams = Readonly<Record<string, string | number>>;

const PLURAL_RULES = new Intl.PluralRules(LOCALE);
const NUMBER_FORMAT = new Intl.NumberFormat(LOCALE);
const LIST_FORMAT = new Intl.ListFormat(LOCALE, { type: 'conjunction' });
const PLACEHOLDER = /\{(\w+)\}/g;

/** Returns the catalog entry at a dot path, or undefined when the path holds none. */
function lookup(key: string): string | PluralForms | undefined {
  let node: unknown = MESSAGES_IT;

  for (const segment of key.split('.')) {
    if (typeof node !== 'object' || node === null || !(segment in node)) {
      return undefined;
    }

    node = (node as Record<string, unknown>)[segment];
  }

  if (typeof node === 'string') {
    return node;
  }

  if (typeof node === 'object' && node !== null && 'other' in node) {
    return node as PluralForms;
  }

  return undefined;
}

/** Picks the plural form the locale gives `count`, falling back to `other`. */
function selectForm(forms: PluralForms, count: number): string {
  const category = PLURAL_RULES.select(count);

  return category === 'one' && forms.one !== undefined ? forms.one : forms.other;
}

/** Writes a param as text: numbers in the locale format, strings as they are. */
function formatParam(value: string | number): string {
  return typeof value === 'number' ? NUMBER_FORMAT.format(value) : value;
}

/**
 * Returns the catalog text of a key with its placeholders filled. A placeholder
 * with no param stays visible, so a missing value shows up on screen and in tests.
 */
export function translate(key: MessageKey, params: MessageParams = {}): string {
  const entry = lookup(key);

  if (entry === undefined) {
    throw new Error(`Missing message: ${key}`);
  }

  const count = params['count'];
  const text = typeof entry === 'string' ? entry : selectForm(entry, Number(count ?? 0));

  return text.replace(PLACEHOLDER, (slot, name: string) =>
    name in params ? formatParam(params[name]) : slot,
  );
}

/** Joins names into one list with the locale conjunction, such as "Asia e Africa". */
export function formatList(items: readonly string[]): string {
  return LIST_FORMAT.format(items);
}
