import {Box, Button, Checkbox, Link, Menu, Portal, Stack, Text} from '@chakra-ui/react';
import {Link as RouterLink} from 'react-router';
import type {Todo} from '../../api/zentaskApi';
import {useReturnState} from '../../routes/navigation';
import {colors, monoFontFamily} from '../../theme/tokens';

export function TaskRow({
  todo,
  busy,
  error,
  onAction,
}: {
  todo: Todo;
  busy: boolean;
  error?: string;
  onAction: (action: 'completion' | 'delete') => void;
}) {
  const href = `/todos/${todo.id}`;
  const returnState = useReturnState();

  function act(action: 'completion' | 'delete') {
    if (busy || (action === 'delete' && !window.confirm(`Delete “${todo.title}”?`))) return;
    onAction(action);
  }

  return (
    <Box as="li" overflowWrap="anywhere" py="12px">
      <Stack direction="row" align="start" gap="12px">
        <Checkbox.Root
          checked={todo.completed}
          disabled={busy}
          onCheckedChange={() => act('completion')}
        >
          <Checkbox.HiddenInput aria-label={`Completed: ${todo.title}`} />
          <Checkbox.Control
            boxSize="20px"
            mt="2px"
            border="1px solid"
            borderColor={colors.border.gray}
            bg={colors.fill.white}
            borderRadius="full"
            _checked={{
              bg: colors.fill.brand,
              borderColor: colors.fill.brand,
              color: colors.text.white,
            }}
          >
            <Checkbox.Indicator />
          </Checkbox.Control>
        </Checkbox.Root>
        <Box flex="1" minW="0">
          <Text fontWeight="medium" fontSize="sm">
            <Link asChild color={todo.completed ? colors.text.tertiary : colors.text.primary}>
              <RouterLink to={href}>{todo.title}</RouterLink>
            </Link>{' '}
            <Text
              as="span"
              fontFamily={monoFontFamily}
              fontWeight="normal"
              fontSize="11px"
              color={colors.text.tertiary}
              ms="4px"
            >
              {todo.key}
            </Text>
          </Text>
          {todo.description && (
            <Text fontSize="xs" color={colors.text.tertiary} mt="2px">
              {todo.description}
            </Text>
          )}
        </Box>
        <Menu.Root>
          <Menu.Trigger asChild>
            <Button
              size="xs"
              variant="ghost"
              fontSize="18px"
              color={colors.text.secondary}
              minW="24px"
              h="24px"
              px="8px"
              py="2px"
              borderRadius="6px"
              aria-label={`Quick actions: ${todo.title}`}
              disabled={busy}
            >
              ⋮
            </Button>
          </Menu.Trigger>
          <Portal>
            <Menu.Positioner>
              <Menu.Content
                minW="150px"
                borderRadius="8px"
                p="4px"
                boxShadow="0 4px 16px rgb(0 17 65 / 18%)"
              >
                <Menu.Item value="completion" onSelect={() => act('completion')}>
                  {todo.completed ? 'Mark as incomplete' : 'Complete'}
                </Menu.Item>
                <Menu.Item value="edit" asChild>
                  <RouterLink to={`${href}/edit`} state={returnState}>
                    Edit
                  </RouterLink>
                </Menu.Item>
                <Menu.Item value="delete" color={colors.text.danger} onSelect={() => act('delete')}>
                  Delete
                </Menu.Item>
              </Menu.Content>
            </Menu.Positioner>
          </Portal>
        </Menu.Root>
      </Stack>
      {error && (
        <Text role="alert" color={colors.text.danger}>
          {error}
        </Text>
      )}
    </Box>
  );
}
