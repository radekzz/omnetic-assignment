import {Box, Button, Heading, Link, Stack, Text} from '@chakra-ui/react';
import {useEffect, useState} from 'react';
import {TaskForm, type Todo} from './TaskForm';
import {colors} from './theme/tokens';

async function loadTodos(): Promise<Todo[]> {
  const response = await fetch('/api/todos');
  if (!response.ok) throw new Error();
  return response.json();
}

export function Tasks() {
  const [todos, setTodos] = useState<Todo[]>();
  const [adding, setAdding] = useState(false);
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

  return (
    <Stack gap="16px" mt="16px">
      {error && (
        <Text role="alert" color={colors.text.danger}>
          {error}
        </Text>
      )}
      {adding ? (
        <TaskForm
          onCancel={() => setAdding(false)}
          onSave={(todo) => {
            setTodos((items) => [...(items ?? []), todo]);
            setAdding(false);
          }}
        />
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
