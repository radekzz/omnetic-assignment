import {Box, Button, Field, Heading, Input, Link, Stack, Text, Textarea} from '@chakra-ui/react';
import {useEffect, useState, type FormEvent} from 'react';
import {colors} from './theme/tokens';

export type Todo = {
  id: string;
  key: string;
  title: string;
  description: string;
  completed: boolean;
};

async function loadTodos(): Promise<Todo[]> {
  const response = await fetch('/api/todos');
  if (!response.ok) throw new Error();
  return response.json();
}

export function Tasks() {
  const [todos, setTodos] = useState<Todo[]>();
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    loadTodos().then(
      (items) => {
        if (active) setTodos(items);
      },
      () => {
        if (active) setError('Could not load tasks. Refresh to try again.');
      }
    );
    return () => {
      active = false;
    };
  }, []);

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const body = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError('');
    try {
      const csrf = await fetch('/api/auth/csrf');
      if (!csrf.ok) throw new Error();
      const {token} = await csrf.json();
      const response = await fetch('/api/todos', {
        method: 'POST',
        headers: {'Content-Type': 'application/json', 'X-CSRF-Token': token},
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        const failure = await response.json();
        setError(failure.message ?? 'Could not create the task.');
        return;
      }
      const todo: Todo = await response.json();
      setTodos((items) => [...(items ?? []), todo]);
      setAdding(false);
    } catch {
      setError('Could not create the task. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Stack gap="16px" mt="16px">
      {error && (
        <Text role="alert" color={colors.text.danger}>
          {error}
        </Text>
      )}
      {adding ? (
        <form onSubmit={create}>
          <Stack gap="16px">
            <Heading as="h2" size="md">
              New task
            </Heading>
            <Field.Root required>
              <Field.Label>
                Task name <Field.RequiredIndicator />
              </Field.Label>
              <Input name="title" maxLength={200} autoFocus />
            </Field.Root>
            <Field.Root>
              <Field.Label>Description (Optional)</Field.Label>
              <Textarea name="description" maxLength={10000} />
            </Field.Root>
            <Stack direction="row" justify="space-between">
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => {
                  setError('');
                  setAdding(false);
                }}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                loading={busy}
                bg={colors.fill.brand}
                color="white"
                borderRadius="full"
              >
                Create task →
              </Button>
            </Stack>
          </Stack>
        </form>
      ) : todos ? (
        <>
          <Button
            alignSelf="end"
            bg={colors.fill.brand}
            color="white"
            borderRadius="full"
            onClick={() => setAdding(true)}
          >
            Add task +
          </Button>
          {todos.length === 0 ? (
            <Box textAlign="center" py="16px">
              <Text fontWeight="semibold">You are amazing!</Text>
              <Text fontSize="sm">There is no more task to do.</Text>
            </Box>
          ) : (
            <Box>
              <Heading as="h2" size="sm">
                To-do
              </Heading>
              <Stack as="ul" gap="12px" mt="12px" listStyle="none">
                {todos.map((todo) => (
                  <Box as="li" key={todo.id} overflowWrap="anywhere">
                    <Text fontWeight="medium">
                      <Link href={`/tasks/${todo.id}`}>{todo.title}</Link>{' '}
                      <Text as="span" fontFamily="mono" fontSize="xs" color={colors.text.secondary}>
                        {todo.key}
                      </Text>
                    </Text>
                    {todo.description && (
                      <Text fontSize="sm" color={colors.text.secondary}>
                        {todo.description}
                      </Text>
                    )}
                  </Box>
                ))}
              </Stack>
            </Box>
          )}
        </>
      ) : (
        !error && <Text role="status">Loading tasks…</Text>
      )}
    </Stack>
  );
}
