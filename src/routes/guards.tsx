import {Text} from '@chakra-ui/react';
import {Navigate, Outlet, useLocation, useOutletContext} from 'react-router';
import type {User} from '../api/zentaskApi';
import {useSession} from '../auth/session';
import {safeFrom} from './navigation';

function SessionLoading() {
  return (
    <Text role="status" pt="24px">
      Loading…
    </Text>
  );
}

function SessionError() {
  return (
    <Text role="alert" pt="24px">
      Could not check your session. Refresh to try again.
    </Text>
  );
}

export function RequireAuth() {
  const session = useSession();
  const location = useLocation();
  if (session.status === 'loading') return <SessionLoading />;
  if (session.status === 'error') return <SessionError />;
  if (session.status === 'anonymous') {
    return <Navigate to="/login" replace state={{from: location.pathname + location.search}} />;
  }
  return <Outlet context={session.user} />;
}

export function PublicOnly() {
  const session = useSession();
  const location = useLocation();
  if (session.status === 'loading') return <SessionLoading />;
  if (session.status === 'error') return <SessionError />;
  if (session.status === 'authenticated') {
    return <Navigate to={safeFrom(location.state)} replace />;
  }
  return <Outlet />;
}

/** The signed-in user, provided by RequireAuth to its direct child route. */
export function useSignedInUser() {
  return useOutletContext<User>();
}
