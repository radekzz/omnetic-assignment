// The password toggle and the mode switch are none of the prototype's button variants, so they
// stay raw Chakra buttons and are imported under a name that says so.
import {
  Box,
  Button as ChakraButton,
  Field,
  Heading,
  Image,
  Input,
  Stack,
  Text,
} from '@chakra-ui/react';
import {useState, type FormEvent} from 'react';
import {useLocation, useNavigate} from 'react-router';
import {colors} from '../theme/tokens';
import logo from '../assets/wordmark.svg?url';
import {Button, Card} from '../components/ui';
import {prototypeField, prototypeHeading} from '../theme/prototypeStyles';
import {getErrorMessage, getFieldErrors} from '../api/errors';
import {useLoginMutation, useRegisterMutation} from '../api/zentaskApi';

export type AuthMode = 'login' | 'register';
type AuthError = {message: string; errors: Record<string, string>};

/**
 * Sign-in and registration form. On success the API layer stores the new session and the
 * PublicOnly route guard redirects to the page the user originally asked for.
 */
export function AuthForm({mode}: {mode: AuthMode}) {
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<AuthError>();
  const [login] = useLoginMutation();
  const [register] = useRegisterMutation();
  const navigate = useNavigate();
  const location = useLocation();
  const registering = mode === 'register';

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = new FormData(event.currentTarget);
    const credentials = {
      username: String(form.get('username') ?? ''),
      password: String(form.get('password') ?? ''),
    };
    setBusy(true);
    setError(undefined);
    try {
      await (
        registering ? register({registerRequest: credentials}) : login({loginRequest: credentials})
      ).unwrap();
    } catch (failure) {
      setError({
        message: getErrorMessage(
          failure,
          registering
            ? 'Could not register. Please try again.'
            : 'Could not sign in. Please try again.'
        ),
        errors: getFieldErrors(failure),
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Box maxW="440px" mx="auto" pt="10px">
      <Image src={logo} alt="Zentask" h="32px" mx="auto" mb="24px" />
      <Card p="24px">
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
                <ChakraButton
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
                </ChakraButton>
              </Box>
              <Field.ErrorText>{error?.errors?.password}</Field.ErrorText>
            </Field.Root>
            {error && (
              <Text role="alert" color={colors.text.danger}>
                {error.message}
              </Text>
            )}
            <Button variant="primary" type="submit" loading={busy}>
              {registering ? 'Register' : 'Log in'} →
            </Button>
          </Stack>
        </form>
        <Text textAlign="center" fontSize="sm" mt="16px" color={colors.text.secondary}>
          {registering ? 'Already have an account?' : 'Don’t have an account?'}{' '}
          <ChakraButton
            h="auto"
            minW={0}
            p={0}
            verticalAlign="baseline"
            fontSize="inherit"
            variant="plain"
            color={colors.fill.brand}
            disabled={busy}
            onClick={() =>
              navigate(registering ? '/login' : '/register', {
                // Swap the form synchronously so input typed right after the click
                // lands in the new form, as with the previous in-place mode switch.
                flushSync: true,
                state: location.state,
              })
            }
          >
            {registering ? 'Log in' : 'Register'}
          </ChakraButton>
        </Text>
      </Card>
    </Box>
  );
}
