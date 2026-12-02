import { resolve } from 'node:path';
import { fetchSource, isMain, SITE } from './data-files.mjs';

export const OPENBIBLE_DIR = resolve(SITE, 'collect/openbible');
const REVISION = '7eb18a5ee62f27b9b93bd6689ea272d76dd23b8f';
const URL = `https://raw.githubusercontent.com/openbibleinfo/Bible-Geocoding-Data/${REVISION}/data/ancient.jsonl`;

export async function fetchOpenBible(directory = OPENBIBLE_DIR) {
  await fetchSource(directory, 'ancient.jsonl', URL);
}

if (isMain(import.meta.url)) await fetchOpenBible(process.argv[2]);
