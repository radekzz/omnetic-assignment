import {Button, Stack, Text} from '@chakra-ui/react';
import {useState} from 'react';
import type {Todo} from '../types';
import {removeTask} from '../api';
import {colors} from '../../theme/tokens';
import {prototypeButton} from '../../theme/prototypeStyles';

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
        {...prototypeButton}
        color={colors.text.danger}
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
