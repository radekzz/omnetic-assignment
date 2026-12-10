import {Box, Button, Checkbox, Link, Menu, Portal, Stack, Text} from '@chakra-ui/react';
import {useState} from 'react';
import type {Todo} from './TaskForm';
import {removeTask, setTaskCompletion} from './taskMutations';
import {colors} from './theme/tokens';

export function TaskRow({
  todo,
  onSave,
  onDelete,
}: {
  todo: Todo;
  onSave: (todo: Todo) => void;
  onDelete: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const href = `/tasks/${todo.id}`;

  async function act(action: 'completion' | 'delete') {
    if (busy || (action === 'delete' && !window.confirm(`Delete “${todo.title}”?`))) return;
    setBusy(true);
    setError('');
    try {
      if (action === 'delete') {
        await removeTask(todo.id);
        onDelete();
      } else {
        onSave(await setTaskCompletion(todo));
      }
    } catch {
      setError(
        action === 'delete' ? 'Could not delete the task.' : 'Could not update the task status.'
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Box as="li" overflowWrap="anywhere">
      <Stack direction="row" align="start" gap="12px">
        <Checkbox.Root
          checked={todo.completed}
          disabled={busy}
          onCheckedChange={() => void act('completion')}
        >
          <Checkbox.HiddenInput aria-label={`Completed: ${todo.title}`} />
          <Checkbox.Control
            borderRadius="full"
            _checked={{
              bg: colors.fill.success,
              borderColor: colors.fill.success,
              color: colors.text.white,
            }}
          >
            <Checkbox.Indicator />
          </Checkbox.Control>
        </Checkbox.Root>
        <Box flex="1" minW="0">
          <Text fontWeight="medium" fontSize="sm">
            <Link href={href} color={todo.completed ? colors.text.secondary : colors.text.primary}>
              {todo.title}
            </Link>{' '}
            <Text as="span" fontFamily="mono" fontSize="xs" color={colors.text.secondary} ms="4px">
              {todo.key}
            </Text>
          </Text>
          {todo.description && (
            <Text fontSize="xs" color={colors.text.secondary}>
              {todo.description}
            </Text>
          )}
        </Box>
        <Menu.Root>
          <Menu.Trigger asChild>
            <Button
              size="xs"
              variant="ghost"
              aria-label={`Quick actions: ${todo.title}`}
              disabled={busy}
            >
              ⋮
            </Button>
          </Menu.Trigger>
          <Portal>
            <Menu.Positioner>
              <Menu.Content>
                <Menu.Item value="completion" onSelect={() => void act('completion')}>
                  {todo.completed ? 'Mark as incomplete' : 'Complete'}
                </Menu.Item>
                <Menu.Item value="edit" asChild>
                  <a href={`${href}?edit=1`}>Edit</a>
                </Menu.Item>
                <Menu.Item
                  value="delete"
                  color={colors.text.danger}
                  onSelect={() => void act('delete')}
                >
                  Delete
                </Menu.Item>
              </Menu.Content>
            </Menu.Positioner>
          </Portal>
        </Menu.Root>
      </Stack>
      {error && (
        <Text role="alert" color={colors.text.danger}>
          {error} Please try again.
        </Text>
      )}
    </Box>
  );
}
