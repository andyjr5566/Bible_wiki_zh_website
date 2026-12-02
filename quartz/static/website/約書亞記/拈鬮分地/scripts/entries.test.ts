import { readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error The CLI is plain JavaScript.
import { buildEntries, entryRecord, findEntryVault } from './build-entries.mjs';

const raw = readFileSync(new URL('../src/data/entries.json', import.meta.url), 'utf8');
const entries = JSON.parse(raw) as Record<string, {type: string; name: string; path: string; url: string}>;
const vault = findEntryVault() as string | null;

describe('知識庫條目連結', () => {
  it('使用可覆寫站根的 HTTP 連結路徑，沒有 Obsidian 桌面網址', () => {
    expect(raw).not.toContain('obsidian://');
    for (const [id, row] of Object.entries(entries)) {
      expect(row, id).toEqual(entryRecord(row.type, row.name));
      expect(new URL(row.url).protocol).toBe('https:');
    }
    expect(entries['episode-zelophehad'].type).toBe('人物');
    expect(entries['episode-timnath-serah'].name).toBe('約書亞最後分得地業');
    expect(entries['scene-08'].name).toBe('七支派勘地分作七分');
    expect(entries['place-geshur'].path).toBe(entries['place-maacah'].path);
    expect(entries['grant-gezer'].name).toBe('利未人的四十八座城');
  });

  it.skipIf(!vault)('逐筆檢查檔案存在，並比對現行規格與卡片', () => {
    for (const [id, {type, name}] of Object.entries(entries)) {
      expect(statSync(resolve(vault!, 'link_folder', type, name + '.md'), {throwIfNoEntry: false})?.isFile(), id).toBe(true);
    }
    expect(entries).toEqual(buildEntries(vault).entries);
  });
});
