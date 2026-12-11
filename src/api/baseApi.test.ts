import {makeStore} from '../app/store';
import {FakeBackend} from '../test/fakeBackend';
import {resetCsrfToken} from './baseApi';
import {zentaskApi} from './zentaskApi';

const {createTodo, login, logout, getCurrentUser, listTodos} = zentaskApi.endpoints;

function setup() {
  const backend = new FakeBackend();
  const user = backend.addUser('ada', 'example-password', {signIn: true});
  globalThis.fetch = backend.fetch as typeof fetch;
  resetCsrfToken();
  return {backend, user, store: makeStore()};
}

const create = (title: string) => createTodo.initiate({createTodoRequest: {title}});
const csrfInvalid = {code: 'csrf_invalid', message: 'Your form expired. Please try again.'};

describe('CSRF handling', () => {
  test('fetches the token once and attaches it to every mutation', async () => {
    const {backend, store} = setup();
    await Promise.all([store.dispatch(create('A')).unwrap(), store.dispatch(create('B')).unwrap()]);
    await store.dispatch(create('C')).unwrap();

    expect(backend.count('GET', '/api/auth/csrf')).toBe(1);
    const posts = backend.requests.filter((request) => request.method === 'POST');
    expect(posts).toHaveLength(3);
    expect(new Set(posts.map((request) => request.csrf))).toEqual(new Set(['token-1']));
  });

  test('does not send the token with GET requests', async () => {
    const {backend, store} = setup();
    await store.dispatch(listTodos.initiate()).unwrap();
    expect(backend.requests.find((request) => request.path === '/api/todos')?.csrf).toBeNull();
    expect(backend.count('GET', '/api/auth/csrf')).toBe(0);
  });

  test('refetches a stale token and retries the mutation once', async () => {
    const {backend, store} = setup();
    await store.dispatch(create('First')).unwrap();
    backend.rotateCsrfToken();

    const todo = await store.dispatch(create('Second')).unwrap();
    expect(todo.title).toBe('Second');
    expect(backend.count('GET', '/api/auth/csrf')).toBe(2);
    expect(backend.requests.filter((r) => r.method === 'POST').map((r) => r.csrf)).toEqual([
      'token-1',
      'token-1',
      'token-2',
    ]);
  });

  test('retries a csrf_invalid failure exactly once', async () => {
    const {backend, store} = setup();
    backend.fail('POST', '/api/todos', 403, csrfInvalid, 5);

    const result = await store.dispatch(create('Never'));
    expect(result.error).toMatchObject({status: 403, data: csrfInvalid});
    expect(backend.count('POST', '/api/todos')).toBe(2);
    expect(backend.count('GET', '/api/auth/csrf')).toBe(2);
  });

  test('does not retry other 403 responses', async () => {
    const {backend, store} = setup();
    backend.fail('POST', '/api/todos', 403, {code: 'unauthenticated', message: 'No.'});
    await store.dispatch(create('Never'));
    expect(backend.count('POST', '/api/todos')).toBe(1);
  });

  test('discards the token after logout and login', async () => {
    const {backend, store} = setup();
    await store.dispatch(create('Before')).unwrap();
    await store.dispatch(logout.initiate()).unwrap();
    expect(backend.count('GET', '/api/auth/csrf')).toBe(1);

    await store
      .dispatch(login.initiate({loginRequest: {username: 'ada', password: 'example-password'}}))
      .unwrap();
    expect(backend.count('GET', '/api/auth/csrf')).toBe(2);
    await store.dispatch(create('After')).unwrap();
    expect(backend.count('GET', '/api/auth/csrf')).toBe(3);
    // Every mutation used the token of the session that was current at the time.
    expect(backend.count('POST', '/api/todos')).toBe(2);
  });

  test('reports a failing token request as the mutation error', async () => {
    const {backend, store} = setup();
    backend.fail('GET', '/api/auth/csrf', 500);
    const result = await store.dispatch(create('Never'));
    expect(result.error).toMatchObject({status: 500});
    expect(backend.count('POST', '/api/todos')).toBe(0);
  });
});

describe('401 handling', () => {
  test('a 401 from a task endpoint refetches the session', async () => {
    const {backend, store} = setup();
    const session = store.dispatch(getCurrentUser.initiate());
    await session.unwrap();
    backend.expireSession();

    await store.dispatch(listTodos.initiate());
    await new Promise((resolve) => setTimeout(resolve, 0));
    await expect(store.dispatch(getCurrentUser.initiate()).unwrap()).rejects.toMatchObject({
      status: 401,
    });
    expect(backend.count('GET', '/api/auth/me')).toBe(2);
    session.unsubscribe();
  });

  test('a 401 from login does not touch the session query', async () => {
    const {backend, store} = setup();
    const session = store.dispatch(getCurrentUser.initiate());
    await session.unwrap();
    await store.dispatch(login.initiate({loginRequest: {username: 'ada', password: 'wrong'}}));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(backend.count('GET', '/api/auth/me')).toBe(1);
    session.unsubscribe();
  });
});
