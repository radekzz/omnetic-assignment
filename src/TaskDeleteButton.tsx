import {Button, Stack, Text} from '@chakra-ui/react';
import {useState} from 'react';
import type {Todo} from './TaskForm';
import {removeTask} from './taskMutations';
import {colors} from './theme/tokens';

export function TaskDeleteButton({todo, onDelete}: {todo: Todo; onDelete: () => void}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function deleteTask() {
    if (busy || !window.confirm(`Delete “${todo.title}”?`)) return;
    setBusy(true);
    setError(false);
    try {
      await removeTask(todo.id);
      onDelete();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Stack align="start">
      <Button
        size="sm"
        bg={colors.fill.danger}
        _hover={{bg: colors.fill.dangerHover}}
        borderRadius="full"
        color={colors.text.white}
        loading={busy}
        onClick={deleteTask}
        aria-label={`Delete: ${todo.title}`}
      >
        Delete
      </Button>
      {error && (
        <Text role="alert" color={colors.text.danger}>
          Could not delete the task. Please try again.
        </Text>
      )}
    </Stack>
  );
}
