import {
  createApi,
  fetchBaseQuery,
  type BaseQueryApi,
  type BaseQueryFn,
  type FetchArgs,
  type FetchBaseQueryError,
  type FetchBaseQueryMeta,
} from '@reduxjs/toolkit/query/react';

const rawBaseQuery = fetchBaseQuery({baseUrl: '/', credentials: 'same-origin'});

type QueryResult = Awaited<ReturnType<typeof rawBaseQuery>>;
type TokenResult = {token: string} | {error: FetchBaseQueryError};

/** Endpoints whose 401 means "not signed in" rather than "session expired". */
const authEndpoints = new Set(['getCurrentUser', 'login', 'register', 'logout']);
/** Endpoints after which the server rotates the session and discards its CSRF token. */
const sessionRotatingEndpoints = new Set(['login', 'register', 'logout']);
const safeMethods = new Set(['GET', 'HEAD']);

// The CSRF token lives in module memory only (never in Web Storage).
let csrfToken: string | undefined;
let pendingToken: Promise<TokenResult> | undefined;
// Incremented on every reset so a token fetched before the reset is never cached afterwards.
let csrfGeneration = 0;

/** Drops the cached CSRF token and any in-flight token request. Also used by tests. */
export function resetCsrfToken() {
  csrfToken = undefined;
  pendingToken = undefined;
  csrfGeneration += 1;
}

function getCsrfToken(api: BaseQueryApi): Promise<TokenResult> {
  if (csrfToken) return Promise.resolve({token: csrfToken});
  if (!pendingToken) {
    const generation = csrfGeneration;
    // The shared request must not be cancelled when the mutation that started it is aborted.
    const detachedApi: BaseQueryApi = {...api, signal: new AbortController().signal};
    const request = (async (): Promise<TokenResult> => {
      const result = await rawBaseQuery({url: '/api/auth/csrf'}, detachedApi, {});
      if (result.error) return {error: result.error};
      const token = (result.data as {token?: unknown} | undefined)?.token;
      if (typeof token !== 'string' || !token) {
        return {error: {status: 'CUSTOM_ERROR', error: 'The server returned no CSRF token.'}};
      }
      if (generation === csrfGeneration) csrfToken = token;
      return {token};
    })().finally(() => {
      if (pendingToken === request) pendingToken = undefined;
    });
    pendingToken = request;
  }
  return pendingToken;
}

function isCsrfInvalid(error: FetchBaseQueryError | undefined) {
  return (
    error?.status === 403 &&
    typeof error.data === 'object' &&
    error.data !== null &&
    (error.data as {code?: unknown}).code === 'csrf_invalid'
  );
}

async function sendWithCsrf(
  request: FetchArgs,
  api: BaseQueryApi,
  extraOptions: object
): Promise<QueryResult> {
  const csrf = await getCsrfToken(api);
  if ('error' in csrf) return {error: csrf.error};
  const headers = new Headers(request.headers as HeadersInit | undefined);
  headers.set('X-CSRF-Token', csrf.token);
  return rawBaseQuery({...request, headers}, api, extraOptions);
}

/**
 * fetchBaseQuery plus the cross-cutting session rules of the contract:
 * - mutations carry `X-CSRF-Token` (fetched once, cached in memory, de-duplicated);
 * - a `403 csrf_invalid` drops the token and retries the request exactly once;
 * - login/register/logout rotate the session, so their success discards the token;
 * - a 401 from any non-auth endpoint means the session expired: the Session tag is invalidated
 *   so the current-user query refetches and the route guard sends the user to /login.
 */
export const baseQuery: BaseQueryFn<
  string | FetchArgs,
  unknown,
  FetchBaseQueryError,
  object,
  FetchBaseQueryMeta
> = async (args, api, extraOptions = {}) => {
  const request: FetchArgs = typeof args === 'string' ? {url: args} : args;
  const method = (request.method ?? 'GET').toUpperCase();

  let result: QueryResult;
  if (safeMethods.has(method)) {
    result = await rawBaseQuery(request, api, extraOptions);
  } else {
    result = await sendWithCsrf(request, api, extraOptions);
    if (isCsrfInvalid(result.error)) {
      resetCsrfToken();
      result = await sendWithCsrf(request, api, extraOptions);
    }
    if (!result.error && sessionRotatingEndpoints.has(api.endpoint)) resetCsrfToken();
  }

  if (result.error?.status === 401 && !authEndpoints.has(api.endpoint)) {
    api.dispatch(baseApi.util.invalidateTags(['Session']));
  }
  return result;
};

export const baseApi = createApi({
  reducerPath: 'api',
  baseQuery,
  tagTypes: ['Session', 'Todo'],
  endpoints: () => ({}),
});
