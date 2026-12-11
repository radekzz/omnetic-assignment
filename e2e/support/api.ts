import {expect, type APIRequestContext} from '@playwright/test';

/** Headers with a fresh CSRF token for a state-changing API request of this session. */
export async function csrfHeaders(request: APIRequestContext) {
  const response = await request.get('/api/auth/csrf');
  expect(response.ok()).toBe(true);
  return {'X-CSRF-Token': (await response.json()).token as string};
}

export type CreatedTodo = {id: string; key: string; title: string};

/** Creates a task through the API with the session of the given request context. */
export async function createTodo(
  request: APIRequestContext,
  data: {title: string; description?: string}
): Promise<CreatedTodo> {
  const response = await request.post('/api/todos', {headers: await csrfHeaders(request), data});
  expect(response.status()).toBe(201);
  return response.json();
}

/** Marks a task completed through the API. */
export async function completeTodo(request: APIRequestContext, id: string) {
  const response = await request.patch(`/api/todos/${id}`, {
    headers: await csrfHeaders(request),
    data: {completed: true},
  });
  expect(response.ok()).toBe(true);
}
