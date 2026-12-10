import {Box, Button, Heading, Link, Stack, Text} from '@chakra-ui/react';
import {useEffect, useState} from 'react';
import {TaskForm, type Todo} from './TaskForm';
import {TaskCompletionButton} from './TaskCompletionButton';
import {TaskDeleteButton} from './TaskDeleteButton';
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
          {!todos.some((todo) => !todo.completed) && (
            <Box textAlign="center" py="16px">
              <Text fontWeight="semibold">You are amazing!</Text>
              <Text fontSize="sm">There is no more task to do.</Text>
            </Box>
          )}
          {([false, true] as const).map((completed) => {
            const group = todos.filter((todo) => todo.completed === completed);
            if (!group.length) return null;
            return (
              <Box
                as="section"
                aria-label={completed ? 'Completed' : 'To-do'}
                key={String(completed)}
              >
                <Heading as="h2" size="sm">
                  {completed ? 'Completed' : 'To-do'}
                </Heading>
                <Stack as="ul" gap="12px" mt="12px" listStyle="none">
                  {group.map((todo) => (
                    <Box as="li" key={todo.id} overflowWrap="anywhere">
                      <Text fontWeight="medium">
                        <Link href={`/tasks/${todo.id}`}>{todo.title}</Link>{' '}
                        <Text
                          as="span"
                          fontFamily="mono"
                          fontSize="xs"
                          color={colors.text.secondary}
                        >
                          {todo.key}
                        </Text>
                      </Text>
                      {todo.description && (
                        <Text fontSize="sm" color={colors.text.secondary}>
                          {todo.description}
                        </Text>
                      )}
                      <TaskCompletionButton
                        todo={todo}
                        onSave={(saved) => {
                          setTodos((items) =>
                            items?.map((item) => (item.id === saved.id ? saved : item))
                          );
                        }}
                      />
                      <TaskDeleteButton
                        todo={todo}
                        onDelete={() => {
                          setTodos((items) => items?.filter((item) => item.id !== todo.id));
                        }}
                      />
                    </Box>
                  ))}
                </Stack>
              </Box>
            );
          })}
        </>
      ) : (
        !error && <Text role="status">Loading tasks…</Text>
      )}
    </Stack>
  );
}
