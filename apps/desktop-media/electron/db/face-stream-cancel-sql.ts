/** Checked from face-tab SQL so a scan can stop on the next row. */
export const FACE_STREAM_CANCELLED_FUNCTION = "face_stream_cancelled";

/** Prepared-statement surface shared by the main connection and the stats worker. */
export interface FaceStatsSql {
  prepare(sql: string): {
    get(...args: unknown[]): unknown;
    all(...args: unknown[]): unknown[];
  };
}

/** Residual predicate. Empty when this connection is not watching for cancel. */
export function faceStreamCancelSql(enabled: boolean | undefined): string {
  if (!enabled) return "";
  return `AND ${FACE_STREAM_CANCELLED_FUNCTION}() = 0`;
}
