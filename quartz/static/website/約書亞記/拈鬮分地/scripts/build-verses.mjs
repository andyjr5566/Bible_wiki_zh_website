import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMain, writeJson } from './data-files.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const OUTPUT = resolve(HERE, '../src/data/verses.json');
const CHAPTERS = [
  ['書', '約書亞記', [11, 13, 14, 15, 16, 17, 18, 19, 20, 21]],
  ['士', '士師記', [1]],
  ['代上', '歷代志上', [6]],
  ['民', '民數記', [32, 34, 35]],
];

export function findRawScripture(start = HERE) {
  for (let dir = resolve(start); ; dir = dirname(dir)) {
    const raw = resolve(dir, 'raw_scripture');
    if (existsSync(resolve(raw, '約書亞記'))) return raw;
    if (dir === dirname(dir)) return null;
  }
}

export function buildVerses(raw = findRawScripture()) {
  if (!raw) return null;
  const verses = {};
  for (const [abbr, book, chapters] of CHAPTERS) {
    for (const chapter of chapters) {
      const lines = readFileSync(resolve(raw, book, `第${chapter}章.txt`), 'utf8')
        .replace(/^\uFEFF/, '')
        .split(/\r?\n/)
        .filter((line) => line.length > 0);
      if (abbr === '書' && chapter === 11) {
        if (!lines[21]) throw new Error('缺少書11:22');
        verses['書11:22'] = lines[21];
      } else {
        if (!lines.length) throw new Error(`缺少${abbr}${chapter}的經文`);
        lines.forEach((line, index) => {
          verses[`${abbr}${chapter}:${index + 1}`] = line;
        });
      }
    }
  }
  return verses;
}

if (isMain(import.meta.url)) {
  const verses = buildVerses();
  if (verses) {
    writeJson(OUTPUT, verses);
    console.log(`verses.json: ${Object.keys(verses).length} 節`);
  } else {
    console.log('vault 外略過經文抽取，沿用已產生的 verses.json。');
  }
}
