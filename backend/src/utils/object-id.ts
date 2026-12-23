const OBJECT_ID_PATTERN = /^[a-f\d]{24}$/i;

/**
 * True only for a 24 character hex string (mongoose's own check also accepts
 * any 12 character string, which is not what we want for LLM supplied ids).
 */
export const isObjectIdString = (value: unknown): value is string =>
  typeof value === "string" && OBJECT_ID_PATTERN.test(value);
