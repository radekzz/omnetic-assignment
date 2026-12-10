import {Box, Button, Field, Heading, Image, Input, Stack, Text} from '@chakra-ui/react';
import {useEffect, useState, type FormEvent} from 'react';
import {colors, fontFamily} from './theme/tokens';
import logo from './assets/wordmark.svg?url';
import {
  prototypeCard,
  prototypeField,
  prototypeHeading,
  prototypePrimaryButton,
} from './prototypeStyles';
import {Tasks} from './Tasks';
import {TaskDetail} from './TaskDetail';

type User = {id: string; username: string};
type AuthError = {message: string; errors?: Record<string, string>};
type AuthMode = 'login' | 'register';

async function postAuth(action: AuthMode | 'logout', body?: Record<string, FormDataEntryValue>) {
  const csrf = await fetch('/api/auth/csrf');
  if (!csrf.ok) throw new Error();
  const {token} = await csrf.json();
  return fetch(`/api/auth/${action}`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json', 'X-CSRF-Token': token},
    body: JSON.stringify(body),
  });
}

async function checkSession(): Promise<User | null> {
  const response = await fetch('/api/auth/me');
  if (response.status === 401) return null;
  if (!response.ok) throw new Error('Could not check your session. Refresh to try again.');
  return response.json();
}

function AuthForm({
  mode,
  onSignedIn,
  onSwitch,
}: {
  mode: AuthMode;
  onSignedIn: (user: User) => void;
  onSwitch: (mode: AuthMode) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<AuthError>();
  const registering = mode === 'register';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError(undefined);
    try {
      const response = await postAuth(mode, form);
      if (!response.ok) {
        setError(await response.json());
        return;
      }
      onSignedIn(await response.json());
    } catch {
      setError({message: 'Could not reach the server. Please try again.'});
    } finally {
      setBusy(false);
    }
  }

  return (
    <Box maxW="440px" mx="auto" pt="10px">
      <Image src={logo} alt="Zentask" h="32px" mx="auto" mb="24px" />
      <Box {...prototypeCard} p="24px">
        <Heading as="h1" {...prototypeHeading}>
          {registering ? 'Create your account!' : 'It’s good to have you back!'}
        </Heading>
        <Text fontSize="sm" color={colors.text.secondary} mt="8px" mb="24px">
          {registering
            ? 'Welcome to Zentask! Pick a username and password to start organising your tasks.'
            : 'Welcome to our secure portal! To access the full functionality of our app, kindly provide your credentials below. Your privacy is our priority.'}
        </Text>
        <form onSubmit={submit}>
          <Stack gap="16px">
            <Field.Root gap="4px" required invalid={Boolean(error?.errors?.username)}>
              <Field.Label fontSize="12px" fontWeight="normal">
                Username <Field.RequiredIndicator order={-1} />
              </Field.Label>
              <Input {...prototypeField} name="username" autoComplete="username" maxLength={40} />
              <Field.ErrorText>{error?.errors?.username}</Field.ErrorText>
            </Field.Root>
            <Field.Root gap="4px" required invalid={Boolean(error?.errors?.password)}>
              <Field.Label fontSize="12px" fontWeight="normal">
                Password <Field.RequiredIndicator order={-1} />
              </Field.Label>
              <Box position="relative" w="full">
                <Input
                  {...prototypeField}
                  pe="40px"
                  name="password"
                  autoComplete={registering ? 'new-password' : 'current-password'}
                  type={showPassword ? 'text' : 'password'}
                />
                <Button
                  size="sm"
                  variant="ghost"
                  type="button"
                  position="absolute"
                  insetInlineEnd="0"
                  top="0"
                  h="43px"
                  minW="43px"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((visible) => !visible)}
                >
                  <Box
                    as="span"
                    aria-hidden="true"
                    fontSize="16px"
                    opacity={showPassword ? 0.5 : 1}
                  >
                    👁
                  </Box>
                </Button>
              </Box>
              <Field.ErrorText>{error?.errors?.password}</Field.ErrorText>
            </Field.Root>
            {error && (
              <Text role="alert" color={colors.text.danger}>
                {error.message}
              </Text>
            )}
            <Button type="submit" loading={busy} {...prototypePrimaryButton}>
              {registering ? 'Register' : 'Log in'} →
            </Button>
          </Stack>
        </form>
        <Text textAlign="center" fontSize="sm" mt="16px">
          {registering ? 'Already have an account?' : 'Don’t have an account?'}{' '}
          <Button
            h="auto"
            minW={0}
            p={0}
            verticalAlign="baseline"
            fontSize="inherit"
            variant="plain"
            color={colors.fill.brand}
            disabled={busy}
            onClick={() => onSwitch(registering ? 'login' : 'register')}
          >
            {registering ? 'Log in' : 'Register'}
          </Button>
        </Text>
      </Box>
    </Box>
  );
}

function TaskScreen({user, onSignedOut}: {user: User; onSignedOut: () => void}) {
  const taskId = /^\/tasks\/([^/]+)$/.exec(window.location.pathname)?.[1];
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function logout() {
    if (busy) return;
    setBusy(true);
    setError(false);
    try {
      const response = await postAuth('logout');
      if (!response.ok) throw new Error();
      onSignedOut();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Box maxW="760px" mx="auto" px="16px">
      <Stack direction="row" justify="space-between" align="center" gap="12px" py="20px">
        <Image src={logo} alt="Zentask" h="28px" flexShrink={0} />
        <Stack direction="row" align="center" minW="0">
          <Box
            aria-hidden="true"
            display={{base: 'none', sm: 'grid'}}
            placeItems="center"
            boxSize="24px"
            flexShrink={0}
            borderRadius="full"
            bg="linear-gradient(135deg, #c99a6b, #7a5233)"
            color={colors.text.white}
            fontSize="xs"
          >
            {user.username.slice(0, 2).toUpperCase()}
          </Box>
          <Text fontSize="sm" overflowWrap="anywhere" minW="0">
            {user.username}
          </Text>
          <Button
            size="sm"
            variant="outline"
            borderRadius={prototypeCard.borderRadius}
            borderColor={colors.border.gray}
            _hover={{bg: colors.fill.grayHover, borderColor: colors.text.tertiary}}
            transition="background-color 150ms ease, border-color 150ms ease"
            loading={busy}
            onClick={logout}
          >
            Log out
          </Button>
        </Stack>
      </Stack>
      {error && (
        <Text role="alert" color={colors.text.danger}>
          Could not log out. Please try again.
        </Text>
      )}
      {taskId ? (
        <TaskDetail id={taskId} />
      ) : (
        <Box {...prototypeCard}>
          <Tasks username={user.username} />
        </Box>
      )}
    </Box>
  );
}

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
      minH="100dvh"
      bg={colors.fill.gray}
      color={colors.text.primary}
      fontFamily={fontFamily}
      lineHeight="1.5"
      pb="48px"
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
