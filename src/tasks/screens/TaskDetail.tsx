import {Box, Button, Heading, Link, Stack, Text} from '@chakra-ui/react';
import {Link as RouterLink, useNavigate, useParams} from 'react-router';
import {TaskForm} from '../components/TaskForm';
import {TaskCompletionButton} from '../components/TaskCompletionButton';
import {TaskDeleteButton} from '../components/TaskDeleteButton';
import {getErrorStatus} from '../../api/errors';
import {useGetTodoQuery} from '../../api/zentaskApi';
import {useLeaveForm, useReturnState} from '../../routes/navigation';
import {colors, monoFontFamily} from '../../theme/tokens';
import {
  prototypeBack,
  prototypeCard,
  prototypeHeading,
  prototypePrimaryButton,
} from '../../theme/prototypeStyles';

/** Task detail at /todos/:id, or its editor at /todos/:id/edit. */
export function TaskDetail({editing = false}: {editing?: boolean}) {
  const id = useParams().id!;
  const navigate = useNavigate();
  // currentData hides a previously viewed task while another id is loading.
  const {currentData: todo, error: loadError} = useGetTodoQuery({id});
  const error = loadError
    ? getErrorStatus(loadError) === 404
      ? 'Task not found.'
      : 'Could not load the task. Refresh to try again.'
    : '';
  const detailPath = `/todos/${id}`;
  const returnState = useReturnState();
  const leaveForm = useLeaveForm();
  const closeEditor = () => leaveForm(detailPath);

  return (
    <Box {...prototypeCard}>
      {(!todo || !editing) && (
        <Stack direction="row" align="center" gap="12px" flexWrap="wrap">
          <Link
            asChild
            aria-label="Back to tasks"
            display="inline-grid"
            placeItems="center"
            {...prototypeBack}
          >
            <RouterLink to="/todos">←</RouterLink>
          </Link>
          {todo && (
            <>
              <Heading as="h1" {...prototypeHeading}>
                {todo.title}
              </Heading>
              <Text
                fontFamily={monoFontFamily}
                fontSize="11px"
                color={colors.text.tertiary}
                ms="8px"
              >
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
          <TaskForm todo={todo} onCancel={closeEditor} onSave={closeEditor} />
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
            <Button
              {...prototypePrimaryButton}
              onClick={() => navigate(`${detailPath}/edit`, {state: returnState})}
            >
              Edit →
            </Button>
            <TaskCompletionButton todo={todo} />
            <TaskDeleteButton todo={todo} onDelete={() => navigate('/todos', {replace: true})} />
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
