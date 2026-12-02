import { expect, it } from 'vitest';
import basemap from '../src/data/basemap.json';
import places from '../src/data/ob-candidates.json';
import verses from '../src/data/verses.json';

it('骨架能載入經文、地名候選與底圖', async () => {
  expect(verses['書11:22']).toContain('亞衲族人');
  expect(Object.keys(verses).filter((key) => key.startsWith('書11:'))).toEqual(['書11:22']);
  // @ts-expect-error — 資料產生器是純 Node .mjs。
  const { buildVerses } = await import('./build-verses.mjs');
  const fromVault = buildVerses();
  if (fromVault) expect(verses).toEqual(fromVault);

  expect(places.find((place) => place.name === 'Gezer')?.verses).toEqual(
    expect.arrayContaining(['Josh.16.10', 'Josh.21.21', 'Judg.1.29', '1Chr.6.67']),
  );
  expect(places.find((place) => place.name === 'Anem')?.candidates).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ name: 'Tell Jenin', lon: 35.2988 }),
      expect.objectContaining({ name: 'Khirbet Anim', lat: 32.6764 }),
    ]),
  );
  expect(basemap.bbox).toEqual([33.6, 29.8, 37.2, 34.8]);
  expect(basemap.coastline.features.length).toBeGreaterThan(0);
  expect(basemap.lakes.features.length).toBeGreaterThan(0);
  expect(basemap.rivers.features.length).toBeGreaterThan(0);
});
