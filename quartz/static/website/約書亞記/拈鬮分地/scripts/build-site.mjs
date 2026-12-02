import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { build } from 'vite';
import { SITE } from './data-files.mjs';
import { compactSiteData } from './site-data.mjs';
import { emitGeometry, unpackXY } from './pack-site-coordinates.mjs';

const data = compactSiteData();
const prefix = '\0jld:';
const plugin = {
  name: 'jld-compact-production-data',
  enforce: 'pre',
  resolveId(id) {
    const tail = id.replaceAll('\\', '/').split('/').at(-1);
    return Object.hasOwn(data, tail) || tail === 'hydro.json' ? prefix + tail.replace('?raw', '@raw') + '.mjs' : null;
  },
  load(id) {
    if (!id.startsWith(prefix)) return null;
    const name = id.slice(prefix.length, -4).replace('@raw', '?raw');
    if (name === 'hydro.json') {
      // The bank clip reads the same exact Jordan and lake paths as the map.
      return `import geometry from "./geometry-v1.json";
        export default {type:"FeatureCollection",features:["jordan","galilee","dead-sea"].map(id=>({
          type:"Feature",id,geometry:geometry.natural[id].geometry
        }))};`;
    }
    if (name === 'geometry-v1.json') {
      const original = data[name];
      const sameShore = Object.keys(original.natural).filter(id => {
        const feature = original.natural[id];
        return feature.waterMask && JSON.stringify(feature.geometry.coordinates) === JSON.stringify(feature.waterMask);
      });
      const natural = {...original.natural};
      for (const id of sameShore) natural[id] = {...natural[id], geometry: {type: natural[id].geometry.type}};
      return `${unpackXY.toString()}
        const data=${emitGeometry({...original, natural})};
        for(const id of ${JSON.stringify(sameShore)})data.natural[id].geometry.coordinates=data.natural[id].waterMask;
        export default data;`;
    }
    const value = name.endsWith('?raw') ? JSON.stringify(data[name]) : data[name];
    return 'export default ' + JSON.stringify(value) + ';';
  },
};

await build({root: SITE, plugins: [plugin]});
const html = readFileSync(resolve(SITE, 'dist/index.html'));
console.log(`index.html: ${html.length.toLocaleString('en-US')} bytes; gzip ${gzipSync(html).length.toLocaleString('en-US')} bytes`);
// 總監 2026-12-02：加了暗色底圖、整理區與 70 張卡後約 1.74 MB，上限改為 2,000,000 bytes。
if (html.length >= 2_000_000) {
  console.error('index.html must be smaller than 2,000,000 bytes.');
  process.exitCode = 1;
}
