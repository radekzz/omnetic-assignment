import {Box, Heading, Link, Stack, Text} from '@chakra-ui/react';
import {useEffect, useState} from 'react';
import type {Todo} from './Tasks';
import {colors} from './theme/tokens';

export function TaskDetail({id}: {id: string}) {
  const [todo, setTodo] = useState<Todo>();
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(`/api/todos/${encodeURIComponent(id)}`, {
          signal: controller.signal,
        });
        if (response.status === 404) {
          setError('Task not found.');
          return;
        }
        if (!response.ok) throw new Error();
        setTodo(await response.json());
      } catch {
        if (!controller.signal.aborted) setError('Could not load the task. Refresh to try again.');
      }
    }
    void load();
    return () => controller.abort();
  }, [id]);

  return (
    <Box bg="white" borderRadius="16px" p={{base: '16px', sm: '24px'}}>
      <Link href="/" color={colors.fill.brand}>
        ← Back to tasks
      </Link>
      {error ? (
        <Text role="alert" mt="16px" color={colors.text.danger}>
          {error}
        </Text>
      ) : todo ? (
        <Stack gap="16px" mt="16px">
          <Stack direction="row" align="baseline" flexWrap="wrap">
            <Heading as="h1" size="lg" overflowWrap="anywhere">
              {todo.title}
            </Heading>
            <Text fontFamily="mono" fontSize="xs" color={colors.text.secondary}>
              {todo.key}
            </Text>
          </Stack>
          <Text whiteSpace="pre-wrap" overflowWrap="anywhere">
            {todo.description || 'No description.'}
          </Text>
        </Stack>
      ) : (
        <Text role="status" mt="16px">
          Loading task…
        </Text>
      )}
    </Box>
  );
}
