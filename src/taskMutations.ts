import type {Todo} from './TaskForm';

async function mutateTask(id: string, method: 'PATCH' | 'DELETE', body?: {completed: boolean}) {
  const csrf = await fetch('/api/auth/csrf');
  if (!csrf.ok) throw new Error();
  const {token} = await csrf.json();
  const response = await fetch(`/api/todos/${id}`, {
    method,
    headers: {'Content-Type': 'application/json', 'X-CSRF-Token': token},
    body: body && JSON.stringify(body),
  });
  if (!response.ok) throw new Error();
  return response;
}

export async function setTaskCompletion(todo: Todo): Promise<Todo> {
  const response = await mutateTask(todo.id, 'PATCH', {completed: !todo.completed});
  return response.json();
}

export async function removeTask(id: string): Promise<void> {
  await mutateTask(id, 'DELETE');
}
