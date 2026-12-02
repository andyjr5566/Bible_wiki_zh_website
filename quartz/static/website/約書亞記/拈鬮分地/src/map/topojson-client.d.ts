declare module 'topojson-client' {
  export interface TopoFeature {
    type: 'Feature';
    id?: string | number;
    properties?: Record<string, unknown> | null;
    geometry: {
      type: 'LineString' | 'MultiLineString' | 'Polygon' | 'MultiPolygon' | 'Point';
      coordinates: unknown;
    } | null;
  }

  export interface TopoFeatureCollection {
    type: 'FeatureCollection';
    features: TopoFeature[];
  }

  export function feature(topology: unknown, object: unknown): TopoFeatureCollection;
}
