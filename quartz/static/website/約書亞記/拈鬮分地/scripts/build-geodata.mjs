import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { NATURAL_EARTH_DIR, fetchNaturalEarth, writeBasemap } from './build-basemap.mjs';
import { writeCandidates } from './build-candidates.mjs';
import { SITE } from './data-files.mjs';
import { OPENBIBLE_DIR, fetchOpenBible } from './fetch-openbible.mjs';

const { values } = parseArgs({
  options: {
    download: { type: 'boolean' },
    openbible: { type: 'string', default: OPENBIBLE_DIR },
    'natural-earth': { type: 'string', default: NATURAL_EARTH_DIR },
    out: { type: 'string', default: resolve(SITE, 'src/data') },
  },
});
if (values.download) {
  await Promise.all([fetchOpenBible(values.openbible), fetchNaturalEarth(values['natural-earth'])]);
}
writeCandidates(resolve(values.openbible, 'ancient.jsonl'), resolve(values.out, 'ob-candidates.json'));
await writeBasemap(values['natural-earth'], resolve(values.out, 'basemap.json'));
