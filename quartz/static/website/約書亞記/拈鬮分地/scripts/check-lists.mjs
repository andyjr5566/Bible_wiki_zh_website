import fs from "node:fs";

const parse = (path) => JSON.parse(fs.readFileSync(path, "utf8"));
const placesDoc = parse("spec/places.yaml");
const samples = parse("spec/samples.json");
const verses = parse("src/data/verses.json");
const cities = parse("spec/lists/cities.yaml");
const events = parse("spec/lists/events.yaml");
const scenePlaces = parse("spec/lists/scene-places.yaml");

const places = new Map(placesDoc.places.map((place) => [place.id, place]));
const allotmentIds = new Set(samples.allotments.map((allotment) => allotment.id));
const errors = [];
const cityMismatches = [];
const countOnlyGroups = [];
const unresolved = [];

function checkPlaceId(id, context) {
  if (id === null) return;
  if (!places.has(id)) errors.push(`Unknown place id ${id} at ${context}`);
}
function checkTribeId(id, context) {
  if (id === null) return;
  if (!allotmentIds.has(id)) errors.push(`Unknown allotment id ${id} at ${context}`);
}
function checkQuote(ref, quote, context) {
  const source = verses[ref];
  if (typeof source !== "string") errors.push(`Missing verse ${ref} at ${context}`);
  else if (typeof quote !== "string" || !quote || !source.includes(quote)) {
    errors.push(`Quote is not a continuous verse substring at ${context}`);
  }
}

let cityCount = 0;
let landmarkCount = 0;
for (const group of cities.groups) {
  checkTribeId(group.tribeId, `city group ${group.id}`);
  if (group.aggregatePlaceId) checkPlaceId(group.aggregatePlaceId, `city group ${group.id} aggregate`);
  const seen = new Set();
  let named = 0;
  let landmarks = 0;
  for (const row of group.cities) {
    checkTribeId(row.tribeId, `city ${group.id} order ${row.order}`);
    checkPlaceId(row.placeId, `city ${group.id} order ${row.order}`);
    const cityPlace = places.get(row.placeId);
    const cityRefs = cityPlace ? [...cityPlace.refs, ...Object.values(cityPlace.aliasRefs ?? {}).flat()] : [];
    if (cityPlace && !cityRefs.includes(row.ref)) errors.push(`City reference is not in places.yaml refs or aliases for ${row.placeId}`);
    if (row.tribeId !== group.tribeId) errors.push(`Tribe mismatch in city group ${group.id}`);
    if (row.group !== group.id) errors.push(`Group mismatch in city group ${group.id}`);
    if (!Number.isInteger(row.order) || row.order < 1) errors.push(`Invalid city order in ${group.id}`);
    if (seen.has(row.placeId)) errors.push(`Duplicate place id ${row.placeId} in city group ${group.id}`);
    seen.add(row.placeId);
    if (row.kind === 'city') {
      named++;
      if (cityPlace?.category !== '城') errors.push(`Non-city place id ${row.placeId} in city group ${group.id}`);
    } else if (row.kind === 'landmark') landmarks++;
    else errors.push(`Invalid kind for ${row.placeId} in ${group.id}: ${row.kind}`);
    if (group.outsideTribeRef && row.ref !== group.outsideTribeRef) {
      errors.push(`Missing row reference for outside territory in ${group.id}`);
    }
  }
  cityCount += named;
  landmarkCount += landmarks;
  if (group.outsideTribeRef && !verses[group.outsideTribeRef]) errors.push(`Invalid outside territory verse in ${group.id}`);
  if (group.countOnly && (group.statedCountValue === undefined || group.cities.length || !group.aggregatePlaceId)) {
    errors.push(`Invalid count-only group ${group.id}`);
  }
  if (group.statedCountValue !== undefined) {
    const source = verses[group.countRef];
    if (!source || !source.includes(group.statedCountText)) errors.push(`Count text mismatch in city group ${group.id}`);
    if (group.countOnly) countOnlyGroups.push({id: group.id, ref: group.countRef, text: group.statedCountText});
    else if (named !== group.statedCountValue) cityMismatches.push({
      id: group.id, text: group.statedCountText, expected: group.statedCountValue, actual: named, landmarks
    });
  }
}

const allowedKinds = new Set(["做苦工", "攻取", "存留", "仍住在當中", "未得之地", "總結"]);
for (const [index, event] of events.events.entries()) {
  const context = `event ${index + 1} ${event.ref}`;
  checkPlaceId(event.placeId, context);
  checkTribeId(event.tribeId, context);
  checkQuote(event.ref, event.quote, context);
  if (!allowedKinds.has(event.kind)) errors.push(`Unknown event kind ${event.kind} at ${context}`);
  if (event.book !== event.ref.slice(0, 1)) errors.push(`Book does not match reference at ${context}`);
  if (event.placeId === null) unresolved.push({ref:event.ref,placeName:event.placeName ?? null});
}

let scenePlaceCount = 0;
for (const scene of scenePlaces.scenes) {
  const seen = new Set();
  for (const row of scene.places) {
    scenePlaceCount++;
    checkPlaceId(row.placeId, `scene ${scene.scene}`);
    if (seen.has(row.placeId)) errors.push(`Duplicate place id ${row.placeId} in scene ${scene.scene}`);
    seen.add(row.placeId);
    const place = places.get(row.placeId);
    if (place && row.natural !== scenePlaces.naturalCategories.includes(place.category)) {
      errors.push(`Natural feature flag mismatch for ${row.placeId} in scene ${scene.scene}`);
    }
    if (place && !place.refs.includes(row.firstRef)) errors.push(`Scene ref is not in places.yaml refs for ${row.placeId}`);
  }
}

console.log(`cities: ${cityCount} named cities, ${landmarkCount} boundary landmarks in ${cities.groups.length} groups`);
for (const item of countOnlyGroups) console.log(`COUNT ONLY ${item.id}: ${item.ref} ${item.text} (no individually named cities)`);
console.log(`events: ${events.events.length} rows`);
console.log(`scene-places: ${scenePlaceCount} place appearances in ${scenePlaces.scenes.length} scenes`);
console.log(`unresolved event places: ${unresolved.length}`);
for (const item of unresolved) console.log(`UNRESOLVED ${item.ref}: ${item.placeName ?? "no named place"}`);
console.log(`city count mismatches: ${cityMismatches.length}`);
for (const item of cityMismatches) console.log(`MISMATCH ${item.id}: Scripture ${item.text} (${item.expected}); named cities ${item.actual}; landmarks ${item.landmarks}`);
console.log(`errors: ${errors.length}`);
for (const error of errors) console.log(`ERROR ${error}`);
if (errors.length) process.exitCode = 1;
else console.log("PASS");
