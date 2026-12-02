import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import mapshaper from 'mapshaper';
import { fetchSource, isMain, SITE, writeJson } from './data-files.mjs';

export const NATURAL_EARTH_DIR = resolve(SITE, 'collect/natural-earth');
export const BBOX = [33.6, 29.8, 37.2, 34.8];
const URL = 'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson';
const LAYERS = {
  coastline: 'ne_10m_coastline.geojson',
  lakes: 'ne_10m_lakes.geojson',
  rivers: 'ne_10m_rivers_lake_centerlines.geojson',
};

export async function fetchNaturalEarth(directory = NATURAL_EARTH_DIR) {
  await Promise.all(Object.values(LAYERS).map((file) => fetchSource(directory, file, `${URL}/${file}`)));
}

export async function buildBasemap(directory = NATURAL_EARTH_DIR) {
  const map = { bbox: BBOX };
  for (const [layer, file] of Object.entries(LAYERS)) {
    const input = readFileSync(resolve(directory, file), 'utf8');
    const fields = layer === 'coastline' ? '-filter-fields' : '-filter-fields name';
    const commands = [
      '-i input.geojson',
      `-clip bbox=${BBOX.join(',')}`,
      '-simplify dp interval=180m keep-shapes',
      fields,
      '-o format=geojson geojson-type=FeatureCollection precision=0.0001 result.geojson',
    ].join(' ');
    const output = await mapshaper.applyCommands(commands, { 'input.geojson': input });
    map[layer] = JSON.parse(output['result.geojson'].toString());
    if (!map[layer].features.length) throw new Error(`No Natural Earth features within bbox: ${layer}`);
  }
  return map;
}

export async function writeBasemap(directory, output = resolve(SITE, 'src/data/basemap.json')) {
  const map = await buildBasemap(directory);
  console.log(`basemap.json: 海岸 ${map.coastline.features.length} 筆、湖 ${map.lakes.features.length} 筆、河 ${map.rivers.features.length} 筆、${writeJson(output, map)} bytes`);
}

if (isMain(import.meta.url)) {
  const { values, positionals } = parseArgs({ options: { download: { type: 'boolean' } }, allowPositionals: true });
  const [directory, output] = positionals;
  if (values.download) await fetchNaturalEarth(directory);
  await writeBasemap(directory, output);
}
