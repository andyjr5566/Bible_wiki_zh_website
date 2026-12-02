import { execFileSync } from 'node:child_process';
import { readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { isMain, SITE } from './data-files.mjs';

const OUTPUT = resolve(SITE, 'src/data/content.json');
const SOURCES = new Set(['和合本', 'CT', 'GT', 'KC', 'BH', 'STEP', 'FHL', '本庫']);
const INTERNAL_COPY = /json|yaml|證據包|[佔占]位|資料尚未|已核對|TODO/i;
const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const isText = (value) => typeof value === 'string' && value.trim().length > 0;
const isRecord = (value) => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const owns = (value, name) => Object.hasOwn(value, name);

function checkPart(part, location, errors) {
  if (!isRecord(part)) {
    errors.push(`${location}：片段必須是對照表。`);
    return;
  }
  if (owns(part, 'text')) {
    if (Object.keys(part).length !== 1 || !isText(part.text) || /[「」]/.test(part.text) || INTERNAL_COPY.test(part.text)) {
      errors.push(`${location}：text 只能放正文，不能有逐字引號或內部用語。`);
    }
    return;
  }
  const { quote, source, file, ref, line, translation, subsource, url } = part;
  if (!isText(quote) || /[\r\n]/.test(quote) || !SOURCES.has(source) || !isText(ref)
    || !Number.isSafeInteger(line) || line < 1 || !isText(file) || /[\\:\u0000-\u001f]/.test(file)
    || file.split('/').some((piece) => !piece || piece === '..' || piece === '.')) {
    errors.push(`${location}：引句須為一行，並附合法的來源、經節、相對路徑和行號。`);
  }
  if (source === '和合本' && !file?.startsWith?.('raw_scripture/')) {
    errors.push(`${location}：和合本引句須取自 raw_scripture/。`);
  }
  const english = source === 'KC' || source === 'BH';
  if (english ? !isText(translation) : owns(part, 'translation')) {
    errors.push(`${location}：KC、BH 要有中譯，其他來源不可填 translation。`);
  }
  if ((isText(quote) && INTERNAL_COPY.test(quote)) || (isText(translation) && INTERNAL_COPY.test(translation))) {
    errors.push(`${location}：引句或中譯含內部用語。`);
  }
  if (source === 'GT' && subsource !== null && !isText(subsource)) {
    errors.push(`${location}：GT 須填段末署名或 null。`);
  }
  if (source === 'FHL' && (!isText(url) || !/^https?:\/\//i.test(url))) {
    errors.push(`${location}：FHL 須附原圖網址。`);
  }
  const allowed = new Set(['quote', 'source', 'file', 'ref', 'line']);
  if (english) allowed.add('translation');
  if (source === 'GT') allowed.add('subsource');
  if (source === 'FHL') allowed.add('url');
  if (Object.keys(part).some((key) => !allowed.has(key))) {
    errors.push(`${location}：引句含格式未定義的欄位。`);
  }
}

function validateCards(input) {
  const cards = Object.create(null);
  const errors = [];
  for (const [file, card] of input) {
    if (!isRecord(card) || typeof card.id !== 'string' || !ID.test(card.id)
      || !Array.isArray(card.paragraphs) || !card.paragraphs.length
      || Object.keys(card).some((key) => key !== 'id' && key !== 'paragraphs')) {
      errors.push(`${file}：每張卡須有合法的 id 和至少一段文字。`);
      continue;
    }
    if (owns(cards, card.id)) errors.push(`${file}：重複的 id ${card.id}。`);
    cards[card.id] = card;
    for (const [index, paragraph] of card.paragraphs.entries()) {
      const location = `${file} 第 ${index + 1} 段`;
      if (!isRecord(paragraph) || !Array.isArray(paragraph.evidenceIds) || !paragraph.evidenceIds.length
        || paragraph.evidenceIds.some((id) => !isText(id)) || !Array.isArray(paragraph.parts) || !paragraph.parts.length
        || Object.keys(paragraph).some((key) => key !== 'evidenceIds' && key !== 'parts')) {
        errors.push(`${location}：每段須有證據編號及文字片段。`);
        continue;
      }
      paragraph.parts.forEach((part, i) => checkPart(part, `${location} 第 ${i + 1} 個片段`, errors));
    }
  }
  if (errors.length) throw new Error(errors.join('\n'));
  return cards;
}

export function buildContent(directory = resolve(SITE, 'content')) {
  const input = JSON.parse(execFileSync('python', ['-I', resolve(SITE, 'scripts/read-content.py'), directory], {
    encoding: 'utf8', maxBuffer: 16 * 1024 * 1024,
  }));
  return validateCards(input);
}

function checkGenerated() {
  const data = JSON.parse(readFileSync(OUTPUT, 'utf8'));
  if (!isRecord(data)) throw new Error('content.json 須以卡片 id 索引。');
  const input = Object.entries(data);
  for (const [id, card] of input) {
    if (id !== card?.id) throw new Error(`${id}：索引與卡片 id 不符。`);
  }
  validateCards(input);
}

if (isMain(import.meta.url)) {
  try {
    if (process.argv.includes('--check-json')) {
      checkGenerated();
    } else {
      const cards = buildContent();
      const data = `${JSON.stringify(cards, null, 2)}\n`;
      if (process.argv.includes('--stdout')) {
        process.stdout.write(data);
      } else {
        const current = (() => {
          try { return readFileSync(OUTPUT, 'utf8'); }
          catch (error) { if (error.code !== 'ENOENT') throw error; }
        })();
        if (current !== data) {
          const temporary = `${OUTPUT}.${randomUUID()}.tmp`;
          try {
            writeFileSync(temporary, data, 'utf8');
            renameSync(temporary, OUTPUT);
          } finally {
            rmSync(temporary, { force: true });
          }
        }
        console.log(`content.json：${Object.keys(cards).length} 張卡。`);
      }
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
