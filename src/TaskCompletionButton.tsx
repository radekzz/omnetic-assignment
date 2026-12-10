import {Button, Stack, Text} from '@chakra-ui/react';
import {useState} from 'react';
import type {Todo} from './TaskForm';
import {setTaskCompletion} from './taskMutations';
import {colors} from './theme/tokens';

export function TaskCompletionButton({todo, onSave}: {todo: Todo; onSave: (todo: Todo) => void}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const label = todo.completed ? 'Mark as incomplete' : 'Mark as completed';

  async function changeCompletion() {
    if (busy) return;
    setBusy(true);
    setError(false);
    try {
      onSave(await setTaskCompletion(todo));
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
        variant="ghost"
        borderRadius="full"
        loading={busy}
        onClick={changeCompletion}
        aria-label={`${label}: ${todo.title}`}
      >
        {label}
      </Button>
      {error && (
        <Text role="alert" color={colors.text.danger}>
          Could not update the task status. Please try again.
        </Text>
      )}
    </Stack>
  );
}
