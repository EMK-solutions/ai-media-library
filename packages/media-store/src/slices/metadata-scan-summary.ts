export interface MetadataScanSummary {
  created: number;
  updated: number;
  unchanged: number;
  failed: number;
  cancelled: number;
  total: number;
  gpsGeocodingEnabled: boolean;
  geoDataUpdated: number;
}
