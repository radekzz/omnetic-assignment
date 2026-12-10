import {Box, Button, Heading, Link, Stack, Text} from '@chakra-ui/react';
import {useEffect, useState} from 'react';
import {TaskForm, type Todo} from './TaskForm';
import {TaskCompletionButton} from './TaskCompletionButton';
import {TaskDeleteButton} from './TaskDeleteButton';
import {colors} from './theme/tokens';
import editIcon from './assets/icons/icon-edit.svg?url';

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
      {(!todo || !editing) && (
        <Stack direction="row" align="center" gap="12px" flexWrap="wrap">
          <Link
            href="/"
            aria-label="Back to tasks"
            display="inline-grid"
            placeItems="center"
            boxSize="28px"
            flexShrink={0}
            borderRadius="full"
            bg={colors.fill.gray}
            color={colors.text.primary}
            _hover={{bg: colors.fill.grayHover}}
          >
            ←
          </Link>
          {todo && (
            <>
              <Heading as="h1" size="lg" overflowWrap="anywhere">
                {todo.title}
              </Heading>
              <Text fontFamily="mono" fontSize="xs" color={colors.text.secondary}>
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
        <Stack gap="16px" mt="16px">
          <Text whiteSpace="pre-wrap" overflowWrap="anywhere">
            {todo.description || 'No description.'}
          </Text>
          <Stack
            direction="row"
            align="start"
            flexWrap="wrap"
            role="group"
            aria-label="Task actions"
          >
            <Button
              size="sm"
              bg={colors.fill.brand}
              color="white"
              borderRadius="full"
              _hover={{bg: colors.fill.brandHover}}
              onClick={() => setEditing(true)}
            >
              <Box
                as="span"
                aria-hidden="true"
                boxSize="16px"
                bg="currentColor"
                style={{mask: `url("${editIcon}") center / contain no-repeat`}}
              />
              Edit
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
