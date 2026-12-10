import type {Todo} from './types';

const todosUrl = '/api/todos';
const todoUrl = (id: string) => `${todosUrl}/${encodeURIComponent(id)}`;

export async function loadTodos(): Promise<Todo[]> {
  const response = await fetch(todosUrl);
  if (!response.ok) throw new Error();
  return response.json();
}

export function loadTodo(id: string, signal: AbortSignal) {
  return fetch(todoUrl(id), {signal});
}

export function saveTask(body: Record<string, FormDataEntryValue>, id?: string) {
  return mutateTask(id ? todoUrl(id) : todosUrl, id ? 'PATCH' : 'POST', body);
}

async function mutateTask(
  url: string,
  method: 'POST' | 'PATCH' | 'DELETE',
  body?: Record<string, FormDataEntryValue> | {completed: boolean}
) {
  const csrf = await fetch('/api/auth/csrf');
  if (!csrf.ok) throw new Error();
  const {token} = await csrf.json();
  return fetch(url, {
    method,
    headers: {'Content-Type': 'application/json', 'X-CSRF-Token': token},
    body: body && JSON.stringify(body),
  });
}

export async function setTaskCompletion(todo: Todo): Promise<Todo> {
  const response = await mutateTask(todoUrl(todo.id), 'PATCH', {completed: !todo.completed});
  if (!response.ok) throw new Error();
  return response.json();
}

export async function removeTask(id: string): Promise<void> {
  const response = await mutateTask(todoUrl(id), 'DELETE');
  if (!response.ok) throw new Error();
}
