export class ApiError extends Error {
  statusCode: number;

  /** For errors the website reacts to, not just shows. */
  readonly code?: string;
  readonly details?: unknown;

  constructor(statusCode: number, message: string) {
    super(message);

    this.statusCode = statusCode;

    Error.captureStackTrace(this, this.constructor);
  }
}
