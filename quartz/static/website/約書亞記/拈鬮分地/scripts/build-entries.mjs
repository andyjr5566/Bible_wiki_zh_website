import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { isMain, SITE, writeJson } from './data-files.mjs';

export const WIKI_BASE = 'https://andyjr5566.github.io/Bible_wiki_zh_website';
const read = path => JSON.parse(readFileSync(resolve(SITE, path), 'utf8').replace(/^\uFEFF/, ''));
const output = resolve(SITE, 'src/data/entries.json');

export function findEntryVault(start = SITE) {
  for (let dir = start; ; dir = dirname(dir)) {
    if (existsSync(resolve(dir, 'raw_scripture')) && existsSync(resolve(dir, 'link_folder'))) return dir;
    if (dirname(dir) === dir) return null;
  }
}

const people = {
  reuben: '流便', gad: '迦得（萬幸）', 'manasseh-east': '瑪拿西', 'manasseh-west': '瑪拿西',
  judah: '猶大支派', ephraim: '以法蓮', benjamin: '便雅憫', simeon: '西緬',
  zebulun: '西布倫（同住）', issachar: '以薩迦（價值）', asher: '亞設（有福）',
  naphtali: '拿弗他利', dan: '但支派',
};
const surveyEntry = ['事件', '七支派勘地分作七分'];
const lotEntry = ['主題', '拈鬮分地（go.ral）'];
const leviteEntry = ['主題', '利未人的四十八座城'];
const timnathEntry = ['事件', '約書亞最後分得地業'];
const takenEntry = ['主題', '未得之地'];
const transjordanEntry = ['事件', '兩支派半求河東之地為業'];
const calebEntry = ['事件', '迦勒求得希伯崙'];
const geshurMaacahEntry = ['人物', '基述人和瑪迦人'];
const cards = {
  'episode-caleb': calebEntry,
  'episode-joseph-complaint': ['事件', '約瑟子孫嫌分地太少'],
  'episode-timnath-serah': timnathEntry,
  'episode-transjordan-num32': transjordanEntry,
  'episode-zelophehad': ['人物', '西羅非哈的女兒'],
  'taken-summary': takenEntry,
  'place-geshur': geshurMaacahEntry,
  'place-maacah': geshurMaacahEntry,
  'levite-table-intro': leviteEntry,
  'problem-chronicles-levites': leviteEntry,
  'problem-judah-on-jordan': ['人物', people.naphtali],
  'problem-reuben-gad': transjordanEntry,
  'problem-shihor': ['地點', '西曷河'],
  'problem-taanach': ['地點', '他納'],
  'problem-zebulun-sea': ['人物', people.zebulun],
  'scene-01': takenEntry,
  'scene-02': transjordanEntry,
  'scene-03': calebEntry,
  'scene-04': ['人物', people.judah],
  'scene-05': lotEntry,
  'scene-06': surveyEntry,
  'scene-07': surveyEntry,
  'scene-08': surveyEntry,
  'scene-09': surveyEntry,
  'scene-10': ['人物', people.benjamin],
  'scene-11': ['人物', people.simeon],
  'scene-12': ['人物', people.zebulun],
  'scene-13': ['人物', people.issachar],
  'scene-14': ['人物', people.asher],
  'scene-15': ['人物', people.naphtali],
  'scene-16': ['人物', people.dan],
  'scene-17': lotEntry,
  'scene-18': timnathEntry,
  'scene-19': ['文化', '逃城'],
  'scene-20': leviteEntry,
  'scene-21': ['神學', '神的應許應驗'],
};

export function entryRecord(type, name) {
  const path = `/link_folder/${encodeURIComponent(type)}/${encodeURIComponent(name)}`;
  return {type, name, path, url: WIKI_BASE + path};
}

export function buildEntries(vault) {
  const entries = {};
  const omitted = [];
  const put = (id, type, name) => {
    if (!statSync(resolve(vault, 'link_folder', type, name + '.md'), {throwIfNoEntry: false})?.isFile()) {
      omitted.push(id);
      return;
    }
    entries[id] = entryRecord(type, name);
  };
  for (const {id, entry} of read('spec/places.yaml').places) {
    if (entry) put(id, entry.type, entry.name);
  }
  const content = read('src/data/content.json');
  for (const [id, target] of Object.entries(cards)) {
    if (Object.hasOwn(content, id) && !Object.hasOwn(entries, id)) put(id, ...target);
  }
  for (const [id, name] of Object.entries(people)) {
    if (Object.hasOwn(content, 'allot-' + id)) put('allot-' + id, '人物', name);
  }
  for (const id of Object.keys(content)) {
    if (/^seg-kanah-0[1-4]$/.test(id)) put(id, '地點', '加拿河');
  }
  for (const {id} of read('spec/samples.json').leviteCities) put(id, ...leviteEntry);
  put('archive-levite', ...leviteEntry);
  return {entries: Object.fromEntries(Object.entries(entries).sort(([a], [b]) => a.localeCompare(b))), omitted};
}

if (isMain(import.meta.url)) {
  const vault = findEntryVault();
  if (vault) {
    const {entries, omitted} = buildEntries(vault);
    writeJson(output, entries);
    console.log(`entries.json: ${Object.keys(entries).length} entries; omitted ${omitted.length}`, omitted);
  } else if (!existsSync(output)) {
    throw Error('entries.json is missing. Generate it inside the vault.');
  } else {
    console.log('Vault unavailable. Using the checked-in entry manifest.');
  }
}
