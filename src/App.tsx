import {Box, Button, Field, Heading, Image, Input, Stack, Text} from '@chakra-ui/react';
import {useEffect, useState, type FormEvent} from 'react';
import {formatDate} from './formatDate';
import {colors, fontFamily} from './theme/tokens';
import logo from './assets/logo.svg?url';

type User = {id: string; username: string};
type RegistrationError = {message: string; errors?: Record<string, string>};

async function checkSession(): Promise<User | null> {
  const response = await fetch('/api/auth/me');
  if (response.status === 401) return null;
  if (!response.ok) throw new Error('Could not check your session. Refresh to try again.');
  return response.json();
}

function Register({onRegistered}: {onRegistered: (user: User) => void}) {
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<RegistrationError>();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError(undefined);
    try {
      const csrf = await fetch('/api/auth/csrf');
      if (!csrf.ok) throw new Error();
      const {token} = await csrf.json();
      const response = await fetch('/api/auth/register', {
        method: 'POST',
        headers: {'Content-Type': 'application/json', 'X-CSRF-Token': token},
        body: JSON.stringify(form),
      });
      if (!response.ok) {
        setError(await response.json());
        return;
      }
      onRegistered(await response.json());
    } catch {
      setError({message: 'Registration is unavailable. Please try again.'});
    } finally {
      setBusy(false);
    }
  }

  return (
    <Box maxW="440px" mx="auto" pt="24px">
      <Image src={logo} alt="Zentask" h="32px" mx="auto" mb="24px" />
      <Box bg="white" borderRadius="16px" p={{base: '16px', sm: '24px'}}>
        <Heading as="h1" size="lg">
          Create your account!
        </Heading>
        <Text fontSize="sm" color={colors.text.secondary} mt="8px" mb="24px">
          Welcome to Zentask! Pick a username and password to start organising your tasks.
        </Text>
        <form onSubmit={submit}>
          <Stack gap="16px">
            <Field.Root required invalid={Boolean(error?.errors?.username)}>
              <Field.Label>
                Username <Field.RequiredIndicator />
              </Field.Label>
              <Input size="sm" name="username" autoComplete="username" maxLength={40} />
              <Field.ErrorText>{error?.errors?.username}</Field.ErrorText>
            </Field.Root>
            <Field.Root required invalid={Boolean(error?.errors?.password)}>
              <Field.Label>
                Password <Field.RequiredIndicator />
              </Field.Label>
              <Stack direction="row" w="full">
                <Input
                  size="sm"
                  name="password"
                  autoComplete="new-password"
                  type={showPassword ? 'text' : 'password'}
                />
                <Button
                  size="sm"
                  variant="outline"
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? 'Hide' : 'Show'} password
                </Button>
              </Stack>
              <Field.ErrorText>{error?.errors?.password}</Field.ErrorText>
            </Field.Root>
            {error && (
              <Text role="alert" color={colors.text.danger}>
                {error.message}
              </Text>
            )}
            <Button
              type="submit"
              loading={busy}
              bg={colors.fill.brand}
              color="white"
              borderRadius="full"
              _hover={{bg: colors.fill.brandHover}}
            >
              Register →
            </Button>
          </Stack>
        </form>
      </Box>
    </Box>
  );
}

function EmptyTaskList({user}: {user: User}) {
  return (
    <Box maxW="760px" mx="auto">
      <Stack direction="row" justify="space-between" align="center" py="24px">
        <Image src={logo} alt="Zentask" h="28px" />
        <Text>{user.username}</Text>
      </Stack>
      <Box bg="white" borderRadius="16px" p={{base: '16px', sm: '24px'}}>
        <Heading as="h1" size="lg">
          Hello {user.username}!
        </Heading>
        <Text fontSize="sm" color={colors.text.secondary}>
          {formatDate(new Date())}
        </Text>
        <Box textAlign="center" py="32px">
          <Text fontWeight="semibold">You are amazing!</Text>
          <Text fontSize="sm">There is no more task to do.</Text>
        </Box>
      </Box>
    </Box>
  );
}

export default function App() {
  const [user, setUser] = useState<User | null>();
  const [error, setError] = useState<string>();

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
      px="16px"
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
        <EmptyTaskList user={user} />
      ) : (
        <Register onRegistered={setUser} />
      )}
    </Box>
  );
}
