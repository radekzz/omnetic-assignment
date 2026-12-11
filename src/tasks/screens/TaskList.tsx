import {Box, Button, Heading, Image, Stack, Text} from '@chakra-ui/react';
import {useState} from 'react';
import {useNavigate} from 'react-router';
import {TaskRow} from '../components/TaskRow';
import {getErrorMessage, getErrorStatus} from '../../api/errors';
import {
  useDeleteTodoMutation,
  useListTodosQuery,
  useUpdateTodoMutation,
  zentaskApi,
  type Todo,
} from '../../api/zentaskApi';
import {useAppDispatch} from '../../app/hooks';
import {useSignedInUser} from '../../routes/guards';
import {useReturnState} from '../../routes/navigation';
import {formatDate} from '../../utils/formatDate';
import {colors, fontSizes} from '../../theme/tokens';
import {prototypeCard, prototypeHeading, prototypePrimaryButton} from '../../theme/prototypeStyles';
import emptyTasks from '../../assets/empty-tasks.svg?url';

type RowAction = 'completion' | 'delete';

function without<T>(items: Record<string, T>, key: string) {
  const rest = {...items};
  delete rest[key];
  return rest;
}

export function TaskList() {
  const {username} = useSignedInUser();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const returnState = useReturnState();
  const {data: todos, isError} = useListTodosQuery();
  const [updateTodo] = useUpdateTodoMutation();
  const [deleteTodo] = useDeleteTodoMutation();
  // Row state lives here: an optimistic toggle moves the row to the other section, which
  // remounts it, so a rollback error must survive the row component.
  const [busy, setBusy] = useState<Record<string, boolean>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});

  async function act(todo: Todo, action: RowAction) {
    if (busy[todo.id]) return;
    setBusy((items) => ({...items, [todo.id]: true}));
    setErrors((items) => without(items, todo.id));
    try {
      if (action === 'delete') {
        await deleteTodo({id: todo.id}).unwrap();
      } else {
        await updateTodo({id: todo.id, updateTodoRequest: {completed: !todo.completed}}).unwrap();
      }
    } catch (failure) {
      // The task is gone on the server (e.g. deleted in another tab): drop the stale row.
      if (getErrorStatus(failure) === 404) {
        dispatch(zentaskApi.util.invalidateTags([{type: 'Todo', id: 'LIST'}]));
      }
      const fallback =
        action === 'delete'
          ? 'Could not delete the task. Please try again.'
          : 'Could not update the task status. Please try again.';
      setErrors((items) => ({...items, [todo.id]: getErrorMessage(failure, fallback)}));
    } finally {
      setBusy((items) => without(items, todo.id));
    }
  }

  return (
    <Box {...prototypeCard}>
      <Stack gap="24px">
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
            onClick={() => navigate('/todos/new', {state: returnState})}
          >
            Add task +
          </Button>
        </Stack>
        {isError && (
          <Text role="alert" color={colors.text.danger}>
            Could not load tasks. Refresh to try again.
          </Text>
        )}
        {todos ? (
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
                        busy={Boolean(busy[todo.id])}
                        error={errors[todo.id]}
                        onAction={(action) => void act(todo, action)}
                      />
                    ))}
                  </Stack>
                </Box>
              );
            })}
          </>
        ) : (
          !isError && <Text role="status">Loading tasks…</Text>
        )}
      </Stack>
    </Box>
  );
}
