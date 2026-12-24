// Backend message for an unknown or expired session (HTTP 404).
const SESSION_NOT_FOUND = "Session not found";

// Errors reach the UI either as `Error` (direct API calls) or as the plain serialized
// `{ message }` object that `createAsyncThunk(...).unwrap()` throws, so check the shape.
const messageOf = (error: unknown): string | undefined =>
  typeof error === "object" && error !== null && "message" in error
    ? String((error as { message: unknown }).message)
    : undefined;

export const getErrorMessage = (error: unknown, fallback: string) => messageOf(error) || fallback;

export const isAdminKeyRequired = (error: unknown) => messageOf(error) === "Admin key required";

export const isSessionNotFound = (error: unknown) => messageOf(error) === SESSION_NOT_FOUND;
