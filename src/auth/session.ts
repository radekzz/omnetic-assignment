import {getErrorStatus} from '../api/errors';
import {useGetCurrentUserQuery, type User} from '../api/zentaskApi';

export type Session =
  | {status: 'loading'}
  | {status: 'anonymous'}
  | {status: 'error'}
  | {status: 'authenticated'; user: User};

/** Current session derived from GET /api/auth/me: 401 means signed out, other errors fail. */
export function useSession(): Session {
  const {data, error} = useGetCurrentUserQuery();
  if (error) return getErrorStatus(error) === 401 ? {status: 'anonymous'} : {status: 'error'};
  if (data) return {status: 'authenticated', user: data};
  return {status: 'loading'};
}
