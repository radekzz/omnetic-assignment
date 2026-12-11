import type {FetchBaseQueryError} from '@reduxjs/toolkit/query';

export const networkErrorMessage = 'Could not reach the server. Please try again.';

const statusMessages: Record<number, string> = {
  401: 'Sign in to continue.',
  403: 'You are not allowed to do that.',
  404: 'Not found.',
  409: 'This change conflicts with existing data.',
  422: 'Check the highlighted fields.',
  429: 'Too many attempts. Try again later.',
};

function isFetchBaseQueryError(error: unknown): error is FetchBaseQueryError {
  return typeof error === 'object' && error !== null && 'status' in error;
}

type ErrorBody = {code?: unknown; message?: unknown; errors?: unknown};

function body(error: FetchBaseQueryError): ErrorBody | undefined {
  return typeof error.data === 'object' && error.data !== null
    ? (error.data as ErrorBody)
    : undefined;
}

/** HTTP status of an RTK Query error, or undefined for network and client-side failures. */
export function getErrorStatus(error: unknown): number | undefined {
  return isFetchBaseQueryError(error) && typeof error.status === 'number'
    ? error.status
    : undefined;
}

/**
 * Message to show for a failed request. Prefers the contract's `Error.message`, falls back to a
 * generic message per known status, and to `fallback` for anything else (e.g. 500).
 */
export function getErrorMessage(error: unknown, fallback: string): string {
  if (!isFetchBaseQueryError(error)) return fallback;
  if (error.status === 'FETCH_ERROR' || error.status === 'TIMEOUT_ERROR') {
    return networkErrorMessage;
  }
  if (typeof error.status !== 'number') return fallback;
  const data = body(error);
  // 5xx / `internal_error` (generic "Something went wrong") gets the caller's context-specific
  // fallback, e.g. "Could not save the task. Please try again."
  if (error.status >= 500 || data?.code === 'internal_error') return fallback;
  const message = data?.message;
  if (error.status >= 400 && error.status < 500 && typeof message === 'string' && message) {
    return message;
  }
  return statusMessages[error.status] ?? fallback;
}

/** Per-field messages from a `ValidationError` body (422, or 409 username_taken). */
export function getFieldErrors(error: unknown): Record<string, string> {
  if (!isFetchBaseQueryError(error)) return {};
  const errors = body(error)?.errors;
  if (typeof errors !== 'object' || errors === null || Array.isArray(errors)) return {};
  return Object.fromEntries(
    Object.entries(errors).filter(
      (entry): entry is [string, string] => typeof entry[1] === 'string'
    )
  );
}
