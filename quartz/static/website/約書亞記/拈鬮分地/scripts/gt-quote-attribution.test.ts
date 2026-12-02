import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

interface GtQuote {
  source: 'GT';
  file: string;
  line: number;
  endLine?: number;
  author?: string;
  quote: string;
}

const geometry = JSON.parse(readFileSync(new URL('../src/data/geometry-v1.json', import.meta.url), 'utf8'));
const rawDirectory = new URL('../../../../../raw_data/', import.meta.url);
// CI 沒有知識庫：找不到 raw_data 時略過，和其他庫內核對一樣。
const hasVault = existsSync(rawDirectory);
const separators = '[-‐‑‒–—―─━﹘﹣－]';
const tail = new RegExp(`${separators}{2,}(?![^\\n]*${separators}{2,})\\s*(.*)$`, 'u');
const bullets = /^\s*[●◎○◯◉◦•‧▪▫◆◇■□►▶▸※]/u;

function* gtQuotes(data: unknown): Generator<GtQuote> {
  if (!data || typeof data !== 'object') return;
  if ('source' in data && data.source === 'GT' && 'quote' in data) yield data as GtQuote;
  for (const value of Object.values(data)) yield* gtQuotes(value);
}

describe.skipIf(!hasVault)('幾何資料的拾穗引句', () => {
  it('所有 GT 引句都按原檔同一段署名，正文為引註行內的逐字連續子字串', () => {
    const records = [...gtQuotes(geometry)];
    expect(records.length).toBeGreaterThan(0);

    const sources = new Map<string, string[]>();
    const publishedNames = new Set<string>();
    for (const name of readdirSync(rawDirectory)) {
      if (!/^ccbiblestudy_GT_.*\.txt$/.test(name)) continue;
      const lines = readFileSync(new URL(name, rawDirectory), 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/);
      sources.set('raw_data/' + name, lines);
      for (const line of lines) {
        const byline = line.match(tail)?.[1].trim();
        if (byline) publishedNames.add(byline);
      }
    }

    for (const record of records) {
      const context = `${record.file}:${record.line}`;
      const lines = sources.get(record.file);
      expect(lines, context).toBeDefined();
      const index = record.line - 1;
      expect(lines![index]?.trim(), context).toBeTruthy();
      // Use actual line numbers to select the paragraph, even for identical text elsewhere.
      const paragraphLines = lines!.slice(0, index + 1).reverse();
      const precedingBlank = paragraphLines.findIndex(line => !line.trim());
      const followingBlank = lines!.slice(index).findIndex(line => !line.trim());
      const start = precedingBlank < 0 ? 0 : index - precedingBlank + 1;
      const end = followingBlank < 0 ? lines!.length : index + followingBlank;
      const lastLine = lines![end - 1].trim();
      const explicit = lastLine.match(tail);
      const author = explicit ? explicit[1].trim() : end - start > 1 && publishedNames.has(lastLine) ? lastLine : '';
      if (author) expect(record.author, context).toBe(author);
      else expect(record, context).not.toHaveProperty('author');

      const source = lines!.slice(index, record.endLine ?? record.line).join('\n');
      expect(record.quote.trim(), context).toBeTruthy();
      expect(source, context).toContain(record.quote);
      expect(record.quote, context).not.toMatch(bullets);
      for (const line of record.quote.split('\n')) {
        const suffix = line.match(tail)?.[1].trim();
        expect(suffix !== undefined && (suffix === '' || publishedNames.has(suffix)), context).toBe(false);
      }
    }
  });

  it('辨認跨行署名，無署名的換行正文與獨立段落不會誤掛名', () => {
    const records = [...gtQuotes(geometry)];
    const at = (file: string, line: number) => {
      const results = records.filter(record => record.file.endsWith(file) && record.line === line);
      expect(results.length, `${file}:${line}`).toBeGreaterThan(0);
      return results;
    };
    for (const quote of at('joshua_15.txt', 791)) {
      expect(quote.author).toBe('約書亞記研經資料(蔡哲民等)');
      expect(quote.quote).toBe('「西迦迦」：字義是「叢林」。有學者認為是昆蘭廢墟（Khirbet Qumran）。');
    }
    for (const quote of [...at('joshua_15.txt', 807), ...at('joshua_19.txt', 41)]) {
      expect(quote).not.toHaveProperty('author');
    }
    for (const quote of at('judges_1.txt', 325)) {
      expect(quote.author).toBe('華爾頓《舊約聖經背景注釋》');
    }
  });
});
