import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TEXTS } from '../src/bg';
import { SERVER_TEXTS } from '../worker/language';
import { textsInCode, textsInTables } from './texts';

describe('the Bulgarian texts', () => {
  const game = new Map([...textsInTables(), ...textsInCode('src/**/*.ts')]);
  const server = textsInCode('worker/**/*.ts');
  const ALL = { ...TEXTS, ...SERVER_TEXTS };
  const holes = (s: string) => [...new Set(s.match(/\{\d\}/g))].sort().join('');

  it('are complete', () => {
    expect(game.size).toBeGreaterThan(900);
    expect([...game].filter(([en]) => !TEXTS[en])).toEqual([]);
    expect([...server].filter(([en]) => !ALL[en])).toEqual([]);
  });

  it('keep every value of the English ones', () => {
    expect(Object.entries({ ...TEXTS, ...SERVER_TEXTS }).filter(([en, bg]) => holes(en) !== holes(bg))).toEqual([]);
    expect(Object.entries(TEXTS).filter(([en, bg]) => holes(en) !== holes(bg))).toEqual([]);
  });

  it('contain nothing the game does not say any more', () => {
    expect(Object.keys(ALL).filter((en) => !game.has(en) && !server.has(en))).toEqual([]);
  });

  it('are typed with one alphabet per word, and with a comma in decimals', () => {
    expect(Object.values(ALL).filter((bg) => /[а-яѝ][a-z]|[a-z][а-яѝ]|\d\.\d/i.test(bg))).toEqual([]);
  });

  it('are only loaded by the Bulgarian game', () => {
    const chunk = readdirSync('dist/assets').find((f) => readFileSync(`dist/assets/${f}`, 'utf8').includes('Сламена колиба'))!;
    expect(chunk).toMatch(/^bg-/);
    expect(readFileSync('dist/index.html', 'utf8')).not.toContain(chunk);
  });
});
