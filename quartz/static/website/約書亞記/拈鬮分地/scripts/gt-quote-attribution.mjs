import { readdirSync, readFileSync } from 'node:fs';

const sourcePattern = /^ccbiblestudy_GT_[^/\\]+\.txt$/;
const dashRun = /[-‐‑‒–—―─━﹘﹣－]{2,}/gu;
const listPrefix = /^(?:[^\S\n]*[●◎○◯◉◦•‧▪▫◆◇■□►▶▸※])+[^\S\n]*/u;

function lastSeparator(line) {
  return Array.from(line.matchAll(dashRun)).at(-1);
}

function readLines(file) {
  return readFileSync(file, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/);
}

export function createGtQuoteCleaner(directory) {
  const authors = new Set();
  const sources = new Map();
  for (const filename of readdirSync(directory).filter(name => sourcePattern.test(name))) {
    const lines = readLines(new URL(filename, directory));
    sources.set('raw_data/' + filename, lines);
    for (const line of lines) {
      const separator = lastSeparator(line);
      const author = separator && line.slice(separator.index + separator[0].length).trim();
      if (author) authors.add(author);
    }
  }

  return function clean(record) {
    const lines = sources.get(record.file);
    const first = record.line - 1;
    const last = (record.endLine ?? record.line) - 1;
    const where = `${record.file}:${record.line}`;
    if (!lines || !Number.isInteger(first) || !Number.isInteger(last) ||
        first < 0 || last < first || last >= lines.length || !lines[first].trim()) {
      throw Error(`Invalid GT citation: ${where}`);
    }

    let paragraphStart = first;
    let bodyEnd = first;
    while (paragraphStart > 0 && lines[paragraphStart - 1].trim()) paragraphStart--;
    while (bodyEnd + 1 < lines.length && lines[bodyEnd + 1].trim()) bodyEnd++;
    if (last > bodyEnd) throw Error(`GT citation crosses a paragraph break: ${where}`);

    let endLine = lines[bodyEnd];
    let separator = lastSeparator(endLine);
    let author = separator && endLine.slice(separator.index + separator[0].length).trim();
    if (!separator && bodyEnd > paragraphStart && authors.has(endLine.trim())) {
      author = endLine.trim();
      endLine = lines[--bodyEnd];
      separator = lastSeparator(endLine);
      if (separator && endLine.slice(separator.index + separator[0].length).trim()) separator = undefined;
    }

    const quote = record.quote.replace(/\r\n/g, '\n');
    const source = lines.slice(first, last + 1).join('\n');
    const start = source.indexOf(quote);
    if (start < 0) throw Error(`GT quote does not match the cited lines: ${where}`);
    const body = lines.slice(first, bodyEnd).concat(endLine.slice(0, separator?.index ?? endLine.length)).join('\n');
    const text = (start + quote.length > body.length ? quote.slice(0, Math.max(0, body.length - start)).trimEnd() : quote)
      .replace(listPrefix, '');
    if (first > bodyEnd || !text.trim() || !body.includes(text)) throw Error(`Invalid GT quote body: ${where}`);

    record.quote = text;
    if (author) record.author = author;
    else delete record.author;
  };
}

export function normalizeGtQuotes(data, directory = new URL('../../../../../raw_data/', import.meta.url)) {
  const clean = createGtQuoteCleaner(directory);
  function visit(value) {
    if (!value || typeof value !== 'object') return;
    if (value.source === 'GT' && typeof value.quote === 'string') clean(value);
    for (const child of Object.values(value)) visit(child);
  }
  visit(data);
}
