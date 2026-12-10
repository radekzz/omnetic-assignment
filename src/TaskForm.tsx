import {Button, Field, Heading, Input, Stack, Text, Textarea} from '@chakra-ui/react';
import {useState, type FormEvent} from 'react';
import {colors} from './theme/tokens';
import {
  prototypeBack,
  prototypeButton,
  prototypeField,
  prototypeHeading,
  prototypePrimaryButton,
} from './prototypeStyles';

export type Todo = {
  id: string;
  key: string;
  title: string;
  description: string;
  completed: boolean;
};

export function TaskForm({
  todo,
  onSave,
  onCancel,
}: {
  todo?: Todo;
  onSave: (todo: Todo) => void;
  onCancel: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const body = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError('');
    try {
      const csrf = await fetch('/api/auth/csrf');
      if (!csrf.ok) throw new Error();
      const {token} = await csrf.json();
      const response = await fetch(todo ? `/api/todos/${todo.id}` : '/api/todos', {
        method: todo ? 'PATCH' : 'POST',
        headers: {'Content-Type': 'application/json', 'X-CSRF-Token': token},
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        const failure = await response.json();
        setError(failure.message ?? 'Could not save the task.');
        return;
      }
      onSave(await response.json());
    } catch {
      setError('Could not save the task. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <Stack gap="16px">
        <Stack direction="row" align="center" gap="12px" mb="8px">
          <Button
            size="xs"
            type="button"
            aria-label="Back"
            variant="ghost"
            {...prototypeBack}
            disabled={busy}
            onClick={onCancel}
          >
            ←
          </Button>
          <Heading as="h1" {...prototypeHeading}>
            {todo ? todo.title : 'New task'}
          </Heading>
          {todo && (
            <Text fontFamily="monospace" fontSize="11px" color={colors.text.tertiary}>
              {todo.key}
            </Text>
          )}
        </Stack>
        <Field.Root gap="4px" required>
          <Field.Label fontSize="12px" fontWeight="normal">
            Task name <Field.RequiredIndicator order={-1} />
          </Field.Label>
          <Input {...prototypeField} name="title" defaultValue={todo?.title} maxLength={200} />
        </Field.Root>
        <Field.Root gap="4px">
          <Field.Label fontSize="12px" fontWeight="normal">
            Description (Optional)
          </Field.Label>
          <Textarea
            {...prototypeField}
            h="98px"
            minH="98px"
            py="10px"
            resize="vertical"
            name="description"
            defaultValue={todo?.description}
            maxLength={10000}
          />
        </Field.Root>
        {error && (
          <Text role="alert" color={colors.text.danger}>
            {error}
          </Text>
        )}
        <Stack direction={{base: 'column-reverse', sm: 'row'}} justify="space-between">
          <Button
            type="button"
            variant="ghost"
            {...prototypeButton}
            disabled={busy}
            onClick={onCancel}
          >
            {todo ? 'Discard changes' : 'Cancel'}
          </Button>
          <Button type="submit" loading={busy} {...prototypePrimaryButton}>
            {todo ? 'Save changes' : 'Create task'} →
          </Button>
        </Stack>
      </Stack>
    </form>
  );
}
