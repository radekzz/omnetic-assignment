import {Box, Button, Heading, Link, Stack, Text} from '@chakra-ui/react';
import {useEffect, useState} from 'react';
import {TaskForm} from '../components/TaskForm';
import {TaskCompletionButton} from '../components/TaskCompletionButton';
import {TaskDeleteButton} from '../components/TaskDeleteButton';
import {loadTodo} from '../api';
import type {Todo} from '../types';
import {colors} from '../../theme/tokens';
import {
  prototypeBack,
  prototypeCard,
  prototypeHeading,
  prototypePrimaryButton,
} from '../../theme/prototypeStyles';

export function TaskDetail({id}: {id: string}) {
  const [todo, setTodo] = useState<Todo>();
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(
    () => new URLSearchParams(location.search).get('edit') === '1'
  );

  function closeEditor() {
    if (location.search) history.replaceState(null, '', location.pathname);
    setEditing(false);
  }

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await loadTodo(id, controller.signal);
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
    <Box {...prototypeCard}>
      {(!todo || !editing) && (
        <Stack direction="row" align="center" gap="12px" flexWrap="wrap">
          <Link
            href="/"
            aria-label="Back to tasks"
            display="inline-grid"
            placeItems="center"
            {...prototypeBack}
          >
            ←
          </Link>
          {todo && (
            <>
              <Heading as="h1" {...prototypeHeading}>
                {todo.title}
              </Heading>
              <Text fontFamily="monospace" fontSize="11px" color={colors.text.tertiary} ms="8px">
                {todo.key}
              </Text>
            </>
          )}
        </Stack>
      )}
      {error ? (
        <Text role="alert" mt="16px" color={colors.text.danger}>
          {error}
        </Text>
      ) : todo && editing ? (
        <Box>
          <TaskForm
            todo={todo}
            onCancel={closeEditor}
            onSave={(saved) => {
              setTodo(saved);
              closeEditor();
            }}
          />
        </Box>
      ) : todo ? (
        <Stack gap="24px" mt="24px">
          <Text
            whiteSpace="pre-wrap"
            overflowWrap="anywhere"
            fontSize="sm"
            color={todo.description ? colors.text.primary : colors.text.tertiary}
          >
            {todo.description || 'No description.'}
          </Text>
          <Stack
            direction="row"
            align="center"
            gap="12px"
            flexWrap="wrap"
            role="group"
            aria-label="Task actions"
          >
            <Button {...prototypePrimaryButton} onClick={() => setEditing(true)}>
              Edit →
            </Button>
            <TaskCompletionButton todo={todo} onSave={setTodo} />
            <TaskDeleteButton todo={todo} onDelete={() => window.location.assign('/')} />
          </Stack>
        </Stack>
      ) : (
        <Text role="status" mt="16px">
          Loading task…
        </Text>
      )}
    </Box>
  );
}
