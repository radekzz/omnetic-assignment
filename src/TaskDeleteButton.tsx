import {Button, Stack, Text} from '@chakra-ui/react';
import {useState} from 'react';
import type {Todo} from './TaskForm';
import {colors} from './theme/tokens';

export function TaskDeleteButton({todo, onDelete}: {todo: Todo; onDelete: () => void}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  async function deleteTask() {
    if (busy || !window.confirm(`Delete “${todo.title}”?`)) return;
    setBusy(true);
    setError(false);
    try {
      const csrf = await fetch('/api/auth/csrf');
      if (!csrf.ok) throw new Error();
      const {token} = await csrf.json();
      const response = await fetch(`/api/todos/${todo.id}`, {
        method: 'DELETE',
        headers: {'X-CSRF-Token': token},
      });
      if (!response.ok) throw new Error();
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
        variant="outline"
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
