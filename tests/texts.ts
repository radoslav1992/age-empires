import { globSync, readFileSync } from 'node:fs';
import { parseSync } from 'vite';
import { CHAPTERS, RANKS } from '../src/game/Chronicle';
import { BUILDING_LIST, COMFORTS, decree, ERAS, PROVINCES, QUESTS, raiders, ROUTES, TECHS, THEMES, UNITS } from '../src/game/data';
import { FESTIVALS } from '../src/game/festivals';
import { ORDERS } from '../src/game/Orders';
import { SHELVES } from '../src/game/treasures';
import { SUPPORT_EMAIL } from '../src/services/contact';
import { FRIEND_LIMIT } from '../src/services/friends';
import { MAX_NAME, PACKS, WITHDRAW_DAYS } from '../src/services/packs';

type Node = { type: string; [key: string]: unknown };
/** Constants that error messages of the server contain. */
const KNOWN: Record<string, string | number> = { MAX_NAME, SUPPORT_EMAIL, WITHDRAW_DAYS, FRIEND_LIMIT };

/** The fixed texts an argument can turn out to be. Whatever else it can be comes from a table. */
function wordings(n: Node | undefined): string[] {
  if (n?.type === 'Literal') return typeof n.value === 'string' ? [n.value] : [];
  if (n?.type === 'ConditionalExpression') return [...wordings(n.consequent as Node), ...wordings(n.alternate as Node)];
  if (n?.type === 'TemplateLiteral' && JSON.stringify(n).includes('"name":"t"')) throw new Error('A text is translated in parts: ' + JSON.stringify(n.quasis));
  if (n?.type === 'LogicalExpression') return [...wordings(n.left as Node), ...wordings(n.right as Node)];
  return [];
}

/** An error message, which may contain constants. */
function message(n: Node): string[] {
  if (n.type === 'ConditionalExpression') return [...message(n.consequent as Node), ...message(n.alternate as Node)];
  if (n.type !== 'TemplateLiteral') return wordings(n);
  const values = (n.expressions as Node[]).map((e) => KNOWN[e.name as string]);
  if (values.includes(undefined as never)) throw new Error('Add the constant of this message to KNOWN');
  return [(n.quasis as { value: { cooked: string } }[]).map((q, i) => q.value.cooked + (values[i] ?? '')).join('')];
}

/** Every text that the code passes to t(), tn() or later(), and every error of the server, with the file it is in. */
export function textsInCode(files: string): Map<string, string> {
  const found = new Map<string, string>();
  for (const file of globSync(files)) {
    const visit = (n: unknown): void => {
      if (Array.isArray(n)) return n.forEach(visit);
      if (!n || typeof n !== 'object') return;
      const { type, callee, arguments: args } = n as { type: string; callee?: Node; arguments?: Node[] };
      const texts = type === 'CallExpression' && ['t', 'later', 'translate'].includes(callee!.name as string) ? wordings(args![0])
        : type === 'CallExpression' && callee!.name === 'tn' ? [...wordings(args![1]), ...wordings(args![2])]
        : type === 'NewExpression' && callee!.name === 'HttpError' ? message(args![1]) : [];
      for (const text of texts) if (text) found.set(text, file);
      Object.values(n).forEach(visit);
    };
    visit(parseSync(file, readFileSync(file, 'utf8')).program);
  }
  return found;
}

/** Every text in the tables of the rules, which are written in English and translated where they are shown. */
export function textsInTables(): Map<string, string> {
  const found = new Map<string, string>();
  const collect = (table: string, value: unknown): void => {
    if (!value || typeof value !== 'object') return;
    for (const [k, v] of Object.entries(value)) {
      if (typeof v === 'string' && ['name', 'townHall', 'blurb', 'lore', 'effect', 'title', 'hint', 'lesson', 'perk', 'deed', 'what', 'note'].includes(k)) found.set(v, table);
      else collect(table, v);
    }
  };
  const tables = { ERAS, BUILDING_LIST, UNITS, TECHS, PROVINCES, raiders: raiders(0), QUESTS, THEMES, COMFORTS, ROUTES, SHELVES, FESTIVALS, CHAPTERS, ORDERS, PACKS };
  for (const [name, table] of Object.entries(tables)) collect(name, table);
  for (const e of ERAS) found.set(`the ${e.name}`, 'ERAS');
  for (const r of RANKS) found.set(r, 'RANKS');
  found.set('Guest', 'the name of every guest');
  for (const n of [0, 1, 2]) found.set(decree(n).hint, 'decree');
  return found;
}
