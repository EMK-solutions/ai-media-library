export interface MetadataScanSummary {
  created: number;
  updated: number;
  unchanged: number;
  failed: number;
  cancelled: number;
  total: number;
  gpsGeocodingEnabled: boolean;
  geoDataUpdated: number;
  /** Ratings that differ from the file since this scan. */
  ratingConflicts?: number;
}
