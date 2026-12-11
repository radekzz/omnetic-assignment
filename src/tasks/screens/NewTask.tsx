import {Stack} from '@chakra-ui/react';
import {TaskForm} from '../components/TaskForm';
import {Card} from '../../components/ui';
import {useLeaveForm} from '../../routes/navigation';

export function NewTask() {
  const leaveForm = useLeaveForm();
  // createTodo invalidates the list, so the new task shows up once the list refetches.
  const backToList = () => leaveForm('/todos');
  return (
    <Card>
      <Stack gap="24px">
        <TaskForm onCancel={backToList} onSave={backToList} />
      </Stack>
    </Card>
  );
}
