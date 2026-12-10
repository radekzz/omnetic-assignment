import {Box, Button, Heading, Image, Stack, Text} from '@chakra-ui/react';
import {useEffect, useState} from 'react';
import {TaskForm, type Todo} from './TaskForm';
import {TaskRow} from './TaskRow';
import {formatDate} from './formatDate';
import {colors, fontSizes} from './theme/tokens';
import {prototypeHeading, prototypePrimaryButton} from './prototypeStyles';
import emptyTasks from './assets/empty-tasks.svg?url';

async function loadTodos(): Promise<Todo[]> {
  const response = await fetch('/api/todos');
  if (!response.ok) throw new Error();
  return response.json();
}

export function Tasks({username}: {username: string}) {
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
    <Stack gap="24px">
      {!adding && (
        <Stack direction="row" justify="space-between" align="start" gap="12px">
          <Box minW="0">
            <Heading as="h1" {...prototypeHeading}>
              Hello {username}!
            </Heading>
            <Text fontSize="sm" color={colors.text.tertiary}>
              {formatDate(new Date())}
            </Text>
          </Box>
          <Button
            flexShrink={0}
            {...prototypePrimaryButton}
            disabled={!todos}
            onClick={() => setAdding(true)}
          >
            Add task +
          </Button>
        </Stack>
      )}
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
          {!todos.some((todo) => !todo.completed) && (
            <Box textAlign="center" py="16px">
              <Image src={emptyTasks} alt="" w="150px" h="130px" mx="auto" mb="8px" />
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
                <Heading
                  as="h2"
                  fontSize={fontSizes.text.small}
                  fontWeight="semibold"
                  lineHeight="1.5"
                  pb="8px"
                  borderBottom="1px solid"
                  borderColor={colors.fill.grayHover}
                >
                  {completed ? 'Completed' : 'To-do'}
                </Heading>
                <Stack as="ul" gap={0} listStyle="none">
                  {group.map((todo) => (
                    <TaskRow
                      key={todo.id}
                      todo={todo}
                      onSave={(saved) => {
                        setTodos((items) =>
                          items?.map((item) => (item.id === saved.id ? saved : item))
                        );
                      }}
                      onDelete={() => {
                        setTodos((items) => items?.filter((item) => item.id !== todo.id));
                      }}
                    />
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
