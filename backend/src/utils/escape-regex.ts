/**
 * Escapes regular expression metacharacters so user / LLM supplied text can be
 * used as a literal inside a RegExp.
 */
export const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
