import { onLand } from './geometry-v1-spatial.mjs';

const newPlaces = [
  'gilgal', 'shiloh', 'baalath-beer', 'leshem', 'timnath-serah', 'bezer', 'golan', 'ramoth-gilead',
  'almon', 'anathoth', 'abdon', 'kartan', 'bezek', 'arad', 'acco', 'ahlab',
];
const reviewedCities = [
  'salecah', 'beth-haram', 'beth-nimrah', 'azmon', 'chesalon', 'amam', 'baalah-negeb',
  'shaaraim', 'shamir', 'engedi', 'ataroth-east', 'hazar-addar',
];
const labelOnly = new Set(['judah-hills', 'judah-wilderness', 'naphtali-hills']);
const naturalPlaces = [
  'pisgah', 'achor', 'mount-ephron', 'mount-jearim', 'mount-seir', 'valley-of-iphtahel', ...labelOnly,
];
const namedAlternatives = {
  'baalath-beer': ['mcd11f7', 'ma9cf6e'],
  'ramoth-gilead': ['mae0f0a', 'm74c680', 'm3bbe68'],
  bezek: ['m93008b', 'mf2c1fd'],
  'city-of-palms': ['m27a1e0', 'm28cd4b'],
  achor: ['m099496'],
};
const sitePairs = [
  ['beth-horon', 'lower-beth-horon', '低', '書18:13–14 接續下伯和崙。黃迦勒指出「究竟是上伯和崙或是下伯和崙未能確定」，書21:22 也只寫伯和崙。'],
  ['beeshterah', 'ashtaroth', '低', '《串珠聖經注釋》說比施提拉「或許是『亞斯她錄』」。黃迦勒所列以得來和基列拉末的方位也與 Tell Ashtara 相合。'],
  ['jarmuth', 'remeth', '低', '華爾頓對讀「利篾＝耶末」，指向伯善以北的雅爾穆塔山一帶。黃迦勒列的伯利恆以西、希伯崙西北方位落在猶大同名城一帶，與書21:29 的以薩迦分城不合。'],
  ['hammoth-dor', 'hammath', null, '拾穗在哈末多珥條下寫「於19：35為『哈末』」。Hamat Tiberias 的溫泉也符合註釋所列方位。'],
  ['dimnah', 'rimmon-zebulun', null, '黃迦勒把丁拿和西布倫的臨門都放在亞柯東南約25公里、約念東北約23公里。《串珠聖經注釋》也說丁拿「或許是臨摩挪」。'],
  ['city-of-palms', 'jericho', null, '黃迦勒說棕樹城「即指耶利哥城」，華爾頓辨為「綠洲古城耶利哥(蘇丹遺址)」。死海南端的他瑪、瑣珥另列。'],
  ['aphik', 'aphek-asher', null, 'OpenBible 將亞弗革列作 Aphek 1 的異名。拾穗說書19:30 的亞弗「大概指亞柯平原近河一地方」，黃迦勒將士1:31 的亞弗革放在亞柯南偏東，符合 Tel Afek。'],
  ['gath-rimmon-manasseh', 'ibleam', '低', '黃迦勒把這座迦特臨門放在「米吉多東南南方約18公里，伯善西南西方約21公里」，兩個方位都指向以伯蓮遺址。代上6:70 的比連另作名稱對照。'],
  ['hazar-susah', 'sansannah', null, '華爾頓說三撒拿「可能是尼革平原的香薩尼亞特廢墟」，OpenBible 也把哈薩蘇撒列作三撒拿的異名。兩筆候選落在同一處。'],
];

const placeId = name => 'place-' + name;
const modes = {'點': '點', '同一帶': '一帶', '代表點': '地物'};

export function applyNarrativeRulings(places, review) {
  const reviews = new Map([...review.newPlaces, ...review.registryReviews].map(row => [row.id, row]));
  const newlyPlaced = new Set();
  function adopt(name, rule, options = {}) {
    const id = placeId(name);
    const row = reviews.get(id);
    const place = places[id];
    if (!row?.proposal.coordinate || !place || place.placed) throw Error(`Invalid third-batch adoption: ${id}`);
    const {proposal} = row;
    const [lon, lat] = options.coordinate ?? proposal.coordinate;
    if (!onLand([lon, lat])) throw Error(`Third-batch point is off land: ${id}`);
    const adopted = options.adopted ?? proposal.adopted;
    const candidates = row.candidates.filter(candidate => !adopted.includes(candidate.id));
    const priorities = namedAlternatives[name] ?? [];
    const alternatives = [
      ...priorities.map(id => {
        const candidate = candidates.find(row => row.id === id);
        if (!candidate) throw Error(`Missing named alternative: ${id}`);
        return candidate;
      }),
      ...candidates.filter(candidate => !priorities.includes(candidate.id)),
    ];
    Object.assign(place, {
      placed: true, lon, lat, mode: options.mode ?? modes[proposal.mode],
      confidence: options.confidence ?? proposal.confidence, reason: options.reason ?? proposal.reason,
      adopted, spanKm: options.spanKm ?? proposal.spanKm,
      alternatives: [...new Map(alternatives.map(row => [row.id, row])).values()]
        .map(({id, site, label, coordinate}) => ({id, label: site ?? label, coordinate})),
      placementStatus: 'adopted', placementRuling: rule,
    });
    newlyPlaced.add(id);
    return place;
  }

  for (const name of newPlaces) adopt(name, 13);
  for (const name of reviewedCities) {
    adopt(name, 16, ['chesalon', 'engedi'].includes(name) ? {confidence: '中'} : {});
  }
  for (const name of naturalPlaces) {
    const point = adopt(name, 17);
    if (labelOnly.has(name)) {
      point.labelOnly = true;
      // The existing map renders 地區 and 曠野 using text, even without the explicit flag.
      if (point.category === '山') point.category = '地區';
    }
  }
  // 總監 2026-12-02：以法蓮山地第一版就已定位，也是一片山地，和第 17 條一樣只標地區名、不畫山的符號。
  for (const id of ['place-ephraim-hills']) {
    const point = places[id];
    if (!point?.placed) throw Error(`Missing placed hill country: ${id}`);
    point.labelOnly = true;
    if (point.category === '山') point.category = '地區';
  }

  for (const [name, anchor, confidence, reason] of sitePairs) {
    const id = placeId(name);
    const anchorId = placeId(anchor);
    const target = places[anchorId];
    if (!target?.placed || target.sameSiteAs?.length) throw Error(`Invalid third-batch site anchor: ${anchorId}`);
    const comparison = review.siteComparisons.find(group => group.placeIds.includes(id) && group.placeIds.includes(anchorId));
    const evidence = [...(comparison?.commentary ?? reviews.get(id).commentary)];
    if (name === 'dimnah') {
      if (!target.reason) throw Error('Missing the original Zebulun Rimmon evidence');
      evidence.push({source: 'CT', file: 'raw_data/ccbiblestudy_CT_joshua_19.txt', line: 120,
        ref: '書19:13', quote: '『臨門』不同於書十五32的「臨門」，位於亞柯東南方約25公里，約念東北方約23公里；'});
    }
    const siteEvidence = evidence.map(({source, author, file, line, endLine, ref, quote, excerpt}) =>
      ({source, author, file, line, endLine, ref, quote: excerpt ?? quote}));
    if (comparison?.openBibleQuote) siteEvidence.push({source: 'OpenBible', ...comparison.openBibleQuote});
    if (!siteEvidence.length) throw Error(`Missing same-site evidence: ${id}`);
    const point = adopt(name, 14, {coordinate: [target.lon, target.lat], adopted: target.adopted,
      mode: target.mode, spanKm: target.spanKm, confidence, reason});
    point.sameSiteAs = [anchorId];
    target.sameSiteAs = [id];
    point.sameSiteEvidence = target.sameSiteEvidence = siteEvidence;
    target.reason = [target.reason, reason].filter(Boolean).join(' ');
  }
  const registry = [...reviews.keys()].filter(id => !newlyPlaced.has(id));
  if (newlyPlaced.size !== 46 || registry.length !== 111 || registry.some(id => places[id]?.placed)) {
    throw Error('Third-batch place counts do not match the director rulings');
  }
}
