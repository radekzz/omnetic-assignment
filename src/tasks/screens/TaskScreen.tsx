import {Box, Button, Image, Stack, Text} from '@chakra-ui/react';
import {useState} from 'react';
import logo from '../../assets/wordmark.svg?url';
import {postAuth, type User} from '../../auth/api';
import {prototypeCard} from '../../theme/prototypeStyles';
import {colors} from '../../theme/tokens';
import {Tasks} from './Tasks';
import {TaskDetail} from './TaskDetail';

export function TaskScreen({user, onSignedOut}: {user: User; onSignedOut: () => void}) {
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
