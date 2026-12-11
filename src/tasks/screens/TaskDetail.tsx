import {Box, Heading, Stack, Text} from '@chakra-ui/react';
import {Link as RouterLink, useNavigate, useParams} from 'react-router';
import {TaskForm} from '../components/TaskForm';
import {TaskCompletionButton} from '../components/TaskCompletionButton';
import {TaskDeleteButton} from '../components/TaskDeleteButton';
import {getErrorStatus} from '../../api/errors';
import {useGetTodoQuery} from '../../api/zentaskApi';
import {Button, Card} from '../../components/ui';
import {useLeaveForm, useReturnState} from '../../routes/navigation';
import {colors, fontWeights, monoFontFamily} from '../../theme/tokens';
import {prototypeHeading} from '../../theme/prototypeStyles';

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
    <Card>
      {(!todo || !editing) && (
        <Stack direction="row" align="center" gap="12px" flexWrap="wrap">
          {/*
            A real link, so the browser can open the task list in a new tab: `asChild` keeps the
            router anchor and only takes the button styling. The prototype's `.back` inherits the
            base text weight, which an anchor does too, so it is kept instead of the Chakra
            button recipe's medium weight.
          */}
          <Button
            variant="back"
            asChild
            aria-label="Back to tasks"
            display="inline-grid"
            placeItems="center"
            fontWeight={fontWeights.text.base}
          >
            <RouterLink to="/todos">←</RouterLink>
          </Button>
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
              variant="primary"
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
    </Card>
  );
}
