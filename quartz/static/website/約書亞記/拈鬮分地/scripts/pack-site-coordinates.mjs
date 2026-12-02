// Consecutive IEEE 754 coordinates typically share high bits. Store XORs as
// unsigned varints, then transport the bytes as Base64 inside the single file.
export function packXY(points) {
  const bytes = [];
  const view = new DataView(new ArrayBuffer(8));
  const previous = new Uint32Array(4);
  for (const point of points) {
    for (let i = 0; i < 2; i++) {
      view.setFloat64(0, point[i]);
      for (let word = 0; word < 2; word++) {
        const slot = i * 2 + word;
        const bits = view.getUint32(word * 4);
        let value = (bits ^ previous[slot]) >>> 0;
        previous[slot] = bits;
        while (value > 127) {
          bytes.push((value & 127) | 128);
          value >>>= 7;
        }
        bytes.push(value);
      }
    }
  }
  return Buffer.from(bytes).toString('base64');
}

export function unpackXY(payload) {
  const binary = atob(payload);
  const view = new DataView(new ArrayBuffer(8));
  const previous = new Uint32Array(4);
  let cursor = 0;
  const readWord = () => {
    let value = 0;
    let shift = 0;
    for (;;) {
      const byte = binary.charCodeAt(cursor++);
      value |= (byte & 127) << shift;
      if (byte < 128) return value >>> 0;
      shift += 7;
    }
  };
  const points = [];
  while (cursor < binary.length) {
    const point = [];
    for (let i = 0; i < 2; i++) {
      for (let word = 0; word < 2; word++) {
        const slot = i * 2 + word;
        previous[slot] ^= readWord();
        view.setUint32(word * 4, previous[slot]);
      }
      point.push(view.getFloat64(0));
    }
    points.push(point);
  }
  return points;
}

export function emitGeometry(value) {
  if (Array.isArray(value)) {
    if (value.length >= 16 && value.every(point => Array.isArray(point) && point.length === 2
        && point.every(Number.isFinite))) {
      const packed = `unpackXY("${packXY(value)}")`;
      const json = JSON.stringify(value);
      return packed.length < json.length ? packed : json;
    }
    return '[' + value.map(emitGeometry).join(',') + ']';
  }
  if (value !== null && typeof value === 'object') {
    return '{' + Object.entries(value).map(([key, child]) => JSON.stringify(key) + ':' + emitGeometry(child)).join(',') + '}';
  }
  return JSON.stringify(value);
}
