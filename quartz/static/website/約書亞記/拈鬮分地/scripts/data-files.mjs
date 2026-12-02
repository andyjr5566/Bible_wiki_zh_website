import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SITE = fileURLToPath(new URL('..', import.meta.url));

export function isMain(url) {
  return Boolean(process.argv[1] && resolve(process.argv[1]) === fileURLToPath(url));
}

export function writeJson(file, value) {
  const json = `${JSON.stringify(value)}\n`;
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, json, 'utf8');
  return Buffer.byteLength(json);
}

export async function fetchSource(directory, name, url) {
  const file = resolve(directory, name);
  if (!existsSync(file)) {
    const response = await fetch(url, { signal: AbortSignal.timeout(60_000) });
    if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
    const bytes = Buffer.from(await response.arrayBuffer());
    if (!bytes.length) throw new Error(`${url}: empty response`);
    mkdirSync(directory, { recursive: true });
    const temp = `${file}.${randomUUID()}.part`;
    try {
      writeFileSync(temp, bytes);
      renameSync(temp, file);
    } finally {
      rmSync(temp, { force: true });
    }
  }
  const bytes = readFileSync(file);
  console.log(`${name}: ${bytes.length} bytes, SHA-256 ${createHash('sha256').update(bytes).digest('hex')}`);
}
