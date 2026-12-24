interface ApiErrorInfo {
  status?: number;
  code?: string;
  details?: unknown;
}

export class ApiError extends Error {
  readonly status?: number;
  readonly code?: string;
  readonly details?: unknown;

  constructor(message: string, { status, code, details }: ApiErrorInfo = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

// Backend message for an unknown or expired session (HTTP 404).
const SESSION_NOT_FOUND = "Session not found";

// A refused request of somebody who was signed in, but no longer is. The sign-in dialog is open.
export const LOGIN_ENDED = "Your sign-in has ended. Please sign in again.";

// Errors reach the UI either as `Error` (direct API calls) or as the plain serialized
// `{ message }` object that `createAsyncThunk(...).unwrap()` throws, so check the shape.
const messageOf = (error: unknown): string | undefined =>
  typeof error === "object" && error !== null && "message" in error
    ? String((error as { message: unknown }).message)
    : undefined;

export const getErrorMessage = (error: unknown, fallback: string) => messageOf(error) || fallback;

export const isAdminKeyRequired = (error: unknown) => messageOf(error) === "Admin key required";

export const isLoginEnded = (error: unknown) => messageOf(error) === LOGIN_ENDED;

export const isNotFound = (error: unknown) => error instanceof ApiError && error.status === 404;

// Google sign-in for an address that already has an account with a password.
export const passwordRequired = (error: unknown) =>
  error instanceof ApiError && error.code === "password_required"
    ? (error.details as { canStartFresh: boolean })
    : null;

export const isSessionNotFound = (error: unknown) => messageOf(error) === SESSION_NOT_FOUND;
