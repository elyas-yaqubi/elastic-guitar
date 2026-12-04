// Every API error has the same shape: { error: { code, message } }.
// Handlers throw ApiError; the shared response helper turns it into JSON.

export class ApiError extends Error {
  constructor(
    public readonly statusCode: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export interface ErrorBody {
  error: { code: string; message: string };
}

/** Converts any thrown value into a status code + safe error body. */
export function toErrorBody(err: unknown): { statusCode: number; body: ErrorBody } {
  if (err instanceof ApiError) {
    return {
      statusCode: err.statusCode,
      body: { error: { code: err.code, message: err.message } },
    };
  }
  // Never leak internal details (stack traces, SQL errors) to the client.
  return {
    statusCode: 500,
    body: { error: { code: 'INTERNAL', message: 'Something went wrong. Please try again.' } },
  };
}
