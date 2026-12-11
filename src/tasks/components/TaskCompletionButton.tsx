import {Box, Button, Stack, Text} from '@chakra-ui/react';
import {useState} from 'react';
import {useUpdateTodoMutation, type Todo} from '../../api/zentaskApi';
import {colors} from '../../theme/tokens';
import checkIcon from '../../assets/icons/icon-check.svg?url';

export function TaskCompletionButton({todo}: {todo: Todo}) {
  const [updateTodo] = useUpdateTodoMutation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const label = todo.completed ? 'Mark as incomplete' : 'Mark as completed';

  async function changeCompletion() {
    if (busy) return;
    setBusy(true);
    setError(false);
    try {
      await updateTodo({id: todo.id, updateTodoRequest: {completed: !todo.completed}}).unwrap();
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Stack align="start">
      <Button
        variant="ghost"
        minH="41px"
        px="8px"
        color={colors.text.primary}
        _hover={{bg: 'transparent'}}
        borderRadius="full"
        loading={busy}
        onClick={changeCompletion}
        aria-label={`${label}: ${todo.title}`}
      >
        <Box
          as="span"
          aria-hidden="true"
          display="inline-grid"
          placeItems="center"
          boxSize="20px"
          bg={todo.completed ? colors.fill.brand : colors.fill.white}
          color={colors.text.white}
          border="1px solid"
          borderColor={todo.completed ? colors.fill.brand : colors.border.gray}
          borderRadius="full"
          flexShrink={0}
        >
          {todo.completed && (
            <Box
              as="span"
              boxSize="14px"
              bg="currentColor"
              style={{mask: `url("${checkIcon}") center / contain no-repeat`}}
            />
          )}
        </Box>
        {label}
      </Button>
      {error && (
        <Text role="alert" color={colors.text.danger}>
          Could not update the task status. Please try again.
        </Text>
      )}
    </Stack>
  );
}
