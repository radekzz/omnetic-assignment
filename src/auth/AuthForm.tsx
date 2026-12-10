import {Box, Button, Field, Heading, Image, Input, Stack, Text} from '@chakra-ui/react';
import {useState, type FormEvent} from 'react';
import {colors} from '../theme/tokens';
import logo from '../assets/wordmark.svg?url';
import {
  prototypeCard,
  prototypeField,
  prototypeHeading,
  prototypePrimaryButton,
} from '../theme/prototypeStyles';
import {postAuth, type AuthError, type AuthMode, type User} from './api';

export function AuthForm({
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
