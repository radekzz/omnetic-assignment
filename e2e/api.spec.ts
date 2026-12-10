import {randomUUID} from 'node:crypto';
import {expect, test, type APIRequestContext} from '@playwright/test';

async function csrf(request: APIRequestContext) {
  const response = await request.get('/api/auth/csrf');
  expect(response.status()).toBe(200);
  const {token} = await response.json();
  expect(typeof token).toBe('string');
  return {'X-CSRF-Token': token};
}

test('exercises the full session and task API contract', async ({request}) => {
  const credentials = {username: `api-${randomUUID()}`, password: 'example-password'};
  const auth = '/api/auth';
  const todos = '/api/todos';
  expect((await request.get(`${auth}/me`)).status()).toBe(401);
  expect((await request.get(todos)).status()).toBe(401);

  const signup = await request.post(`${auth}/register`, {
    headers: await csrf(request),
    data: credentials,
  });
  expect(signup.status()).toBe(201);
  const user = await signup.json();
  expect(user).toEqual({id: expect.any(String), username: credentials.username});
  const session = await request.get(`${auth}/me`);
  expect(session.status()).toBe(200);
  expect(await session.json()).toEqual(user);

  const headers = await csrf(request);
  for (const data of [
    {title: 'Invalid', key: 'CLIENT-001'},
    {title: 'Invalid', userId: user.id},
    {title: 'Invalid', completed: true},
    {title: 'Invalid', description: null},
  ]) {
    expect((await request.post(todos, {headers, data})).status()).toBe(422);
  }
  const created = await request.post(todos, {headers, data: {title: 'First task'}});
  expect(created.status()).toBe(201);
  const todo = await created.json();
  expect(todo).toEqual({
    id: expect.any(String),
    key: expect.any(String),
    title: 'First task',
    description: '',
    completed: false,
  });
  const target = `${todos}/${todo.id}`;
  const detail = await request.get(target);
  expect(detail.status()).toBe(200);
  expect(await detail.json()).toEqual(todo);
  const update = await request.patch(target, {
    headers,
    data: {title: 'Updated task', completed: true},
  });
  expect(update.status()).toBe(200);
  const updated = {...todo, title: 'Updated task', completed: true};
  expect(await update.json()).toEqual(updated);
  const list = await request.get(todos);
  expect(list.status()).toBe(200);
  expect(await list.json()).toEqual([updated]);
  expect((await request.delete(target, {headers})).status()).toBe(204);
  expect((await request.get(target)).status()).toBe(404);

  expect((await request.post(`${auth}/logout`, {headers})).status()).toBe(204);
  expect((await request.get(`${auth}/me`)).status()).toBe(401);
  const login = await request.post(`${auth}/login`, {
    headers: await csrf(request),
    data: credentials,
  });
  expect(login.status()).toBe(200);
  expect(await login.json()).toEqual(user);
});
