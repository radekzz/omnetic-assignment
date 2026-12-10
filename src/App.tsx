import {Box, Text} from '@chakra-ui/react';
import {useEffect, useState} from 'react';
import {AuthForm} from './auth/AuthForm';
import {checkSession, type AuthMode, type User} from './auth/api';
import {TaskScreen} from './tasks/screens/TaskScreen';
import {colors, fontFamily} from './theme/tokens';

export default function App() {
  const [user, setUser] = useState<User | null>();
  const [error, setError] = useState<string>();
  const [mode, setMode] = useState<AuthMode>('login');

  useEffect(() => {
    let active = true;
    checkSession().then(
      (session) => {
        if (active) setUser(session);
      },
      () => {
        if (active) setError('Could not check your session. Refresh to try again.');
      }
    );
    return () => {
      active = false;
    };
  }, []);

  return (
    <Box
      as="main"
      className="app-shell"
      bg={colors.fill.gray}
      color={colors.text.primary}
      fontFamily={fontFamily}
    >
      {error ? (
        <Text role="alert" pt="24px">
          {error}
        </Text>
      ) : user === undefined ? (
        <Text role="status" pt="24px">
          Loading…
        </Text>
      ) : user ? (
        <TaskScreen
          user={user}
          onSignedOut={() => {
            setMode('login');
            setUser(null);
          }}
        />
      ) : (
        <Box px="10px">
          <AuthForm key={mode} mode={mode} onSignedIn={setUser} onSwitch={setMode} />
        </Box>
      )}
    </Box>
  );
}
