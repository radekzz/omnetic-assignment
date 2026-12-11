import {randomUUID} from 'node:crypto';
import {expect, test, type APIRequestContext} from '@playwright/test';
import {
  documentedPairs,
  expectContract,
  expectValidRequest,
  isCovered,
  operations,
  validateComponent,
} from './openapi';

/**
 * Documented (operationId, status) pairs that cannot be produced over HTTP against the stock
 * local stack without reconfiguring or breaking the server. Every entry carries its reason.
 */
const NOT_REACHABLE: Record<string, string> = {
  // TODO_KEY_DIGITS is read at server start-up; exhausting the default range needs 99,999 tasks.
  'createTodo 409': 'key_range_exhausted needs a reconfigured server; covered by PHPUnit',
  // compose sets AUTH_IP_RATE_LIMIT=1000; reaching it would also block every other local suite.
  'register 429': 'per-IP register limit is 1000 locally; not practically reachable',
};
for (const {operationId} of operations) {
  NOT_REACHABLE[`${operationId} 500`] =
    'generic server failure, not triggerable over HTTP; covered by PHPUnit rollback test';
}

const PASSWORD = 'contract-password';
const LOGIN_RATE_LIMIT = 5;
type Headers = Record<string, string>;

const uniqueName = (prefix: string) => `${prefix}-${randomUUID().slice(0, 18)}`;
const missingTodo = () => `/api/todos/${randomUUID()}`;
const unauthenticated = {status: 401, code: 'unauthenticated'};
const forbidden = {status: 403, code: 'csrf_invalid'};
const notFound = {status: 404, code: 'not_found'};
const invalid = {status: 422, code: 'validation_failed'};

test.describe.configure({mode: 'serial'});

test.describe('OpenAPI contract against the real API', () => {
  const contexts: APIRequestContext[] = [];
  let newClient: () => Promise<APIRequestContext>;

  test.beforeAll(({playwright, baseURL}) => {
    // One context per identity, so session cookies never mix.
    newClient = async () => {
      const context = await playwright.request.newContext({baseURL});
      contexts.push(context);
      return context;
    };
  });

  test.afterAll(async () => {
    await Promise.all(contexts.map((context) => context.dispose()));
  });

  async function csrf(request: APIRequestContext): Promise<Headers> {
    const body = await expectContract('getCsrfToken', await request.get('/api/auth/csrf'), {
      status: 200,
    });
    return {'X-CSRF-Token': body.token};
  }

  async function register(request: APIRequestContext) {
    const data = expectValidRequest('register', {
      username: uniqueName('contract'),
      password: PASSWORD,
    });
    const user = await expectContract(
      'register',
      await request.post('/api/auth/register', {headers: await csrf(request), data}),
      {status: 201}
    );
    expect(user.username).toBe(data.username);
    // Registering rotates the session, so the CSRF token must be fetched again.
    return {user, username: data.username as string, headers: await csrf(request)};
  }

  async function createTodo(request: APIRequestContext, headers: Headers, data: object) {
    return expectContract(
      'createTodo',
      await request.post('/api/todos', {headers, data: expectValidRequest('createTodo', data)}),
      {status: 201}
    );
  }

  const invalidJson = (headers: Headers) => ({
    headers: {...headers, 'Content-Type': 'application/json'},
    data: '{"title": ',
  });

  test('the validator rejects bodies that violate the documented schemas', () => {
    const todo = {id: randomUUID(), key: 'ZEN00001', title: 't', description: '', completed: false};
    const cases: [string, unknown, boolean][] = [
      ['User', {id: randomUUID(), username: 'a'}, true],
      ['User', {id: 'not-a-uuid', username: 'a'}, false],
      ['User', {id: randomUUID(), username: 'a', password: 'x'}, false],
      ['Error', {code: 'teapot', message: 'x'}, false],
      ['CsrfToken', {token: 'ABC'}, false],
      ['TodoList', [todo], true],
      ['Todo', {...todo, key: 'zen-1'}, false],
      ['Todo', {...todo, completed: 'false'}, false],
      ['UpdateTodoRequest', {}, false],
      ['CreateTodoRequest', {title: 'č'.repeat(200)}, true],
      ['CreateTodoRequest', {title: 'č'.repeat(201)}, false],
    ];
    for (const [schema, value, valid] of cases) {
      const result = validateComponent(schema, value);
      expect(result.valid, `${schema} ${JSON.stringify(value)} ${result.errors}`).toBe(valid);
    }
  });

  test('expectContract rejects responses that break the contract', async () => {
    const request = await newClient();
    const csrfResponse = await request.get('/api/auth/csrf');
    // A {token} body is not a User.
    await expect(expectContract('getCurrentUser', csrfResponse)).rejects.toThrow(/schema/);
    // 200 is not a documented status of register.
    await expect(expectContract('register', csrfResponse)).rejects.toThrow(/not documented/);
    // A documented status other than the expected one.
    await expect(expectContract('getCsrfToken', csrfResponse, {status: 201})).rejects.toThrow();
    // 401 unauthenticated where the documented example code is invalid_credentials.
    const me = await request.get('/api/auth/me');
    await expect(expectContract('login', me)).rejects.toThrow(/documented error code/);
    // 401 with a JSON body where logout documents no 401 at all.
    await expect(expectContract('logout', me)).rejects.toThrow(/not documented/);
    // None of the rejected responses counts as coverage.
    expect(isCovered('getCurrentUser', '200')).toBe(false);
    expect(isCovered('login', '401')).toBe(false);
    expect(() => expectValidRequest('createTodo', {title: 'x', key: 'ZEN1'})).toThrow();
  });

  test('anonymous requests: CSRF token, 401 with a valid token, and logout', async () => {
    const anonymous = await newClient();
    const headers = await csrf(anonymous);
    await expectContract('getCurrentUser', await anonymous.get('/api/auth/me'), unauthenticated);
    await expectContract('listTodos', await anonymous.get('/api/todos'), unauthenticated);
    await expectContract('getTodo', await anonymous.get(missingTodo()), unauthenticated);
    // The CSRF check passes (anonymous session token), so authentication is what fails.
    const create = expectValidRequest('createTodo', {title: 'Anonymous'});
    await expectContract(
      'createTodo',
      await anonymous.post('/api/todos', {headers, data: create}),
      unauthenticated
    );
    const patch = expectValidRequest('updateTodo', {completed: true});
    await expectContract(
      'updateTodo',
      await anonymous.patch(missingTodo(), {headers, data: patch}),
      unauthenticated
    );
    await expectContract(
      'deleteTodo',
      await anonymous.delete(missingTodo(), {headers}),
      unauthenticated
    );
    // Logout succeeds even when nobody is signed in.
    await expectContract('logout', await anonymous.post('/api/auth/logout', {headers}), {
      status: 204,
    });
  });

  test('register, current user, duplicate username, logout, and login', async () => {
    const request = await newClient();
    const {user, username, headers} = await register(request);
    expect(
      await expectContract('getCurrentUser', await request.get('/api/auth/me'), {status: 200})
    ).toEqual(user);

    const other = await newClient();
    await expectContract(
      'register',
      await other.post('/api/auth/register', {
        headers: await csrf(other),
        data: expectValidRequest('register', {username, password: PASSWORD}),
      }),
      {status: 409, code: 'username_taken'}
    );

    await expectContract('logout', await request.post('/api/auth/logout', {headers}), {
      status: 204,
    });
    await expectContract('getCurrentUser', await request.get('/api/auth/me'), unauthenticated);
    const login = await expectContract(
      'login',
      await request.post('/api/auth/login', {
        headers: await csrf(request),
        data: expectValidRequest('login', {username, password: PASSWORD}),
      }),
      {status: 200}
    );
    expect(login).toEqual(user);
    expect(
      await expectContract('getCurrentUser', await request.get('/api/auth/me'), {status: 200})
    ).toEqual(user);
  });

  test('register rejects invalid payloads with 422', async () => {
    const request = await newClient();
    const headers = await csrf(request);
    const cases: [object, string][] = [
      [{username: 'has space', password: PASSWORD}, 'username'],
      [{username: uniqueName('short'), password: 'short'}, 'password'],
      [{username: 'x'.repeat(41), password: PASSWORD}, 'username'],
      [{username: uniqueName('extra'), password: PASSWORD, role: 'admin'}, 'role'],
    ];
    for (const [data, field] of cases) {
      const body = await expectContract(
        'register',
        await request.post('/api/auth/register', {headers, data}),
        invalid
      );
      expect(Object.keys(body.errors), JSON.stringify(data)).toContain(field);
    }
    await expectContract(
      'register',
      await request.post('/api/auth/register', invalidJson(headers)),
      invalid
    );
  });

  test('login: invalid credentials, then 429 with Retry-After', async () => {
    const request = await newClient();
    const {username} = await register(request);
    await expectContract(
      'logout',
      await request.post('/api/auth/logout', {headers: await csrf(request)}),
      {
        status: 204,
      }
    );

    const unknown = await newClient();
    await expectContract(
      'login',
      await unknown.post('/api/auth/login', {
        headers: await csrf(unknown),
        data: expectValidRequest('login', {username: uniqueName('nobody'), password: PASSWORD}),
      }),
      {status: 401, code: 'invalid_credentials'}
    );
    // LoginRequest: non-string values fail like wrong credentials. Every case uses its own
    // username, because the per-username limit would otherwise carry over between runs.
    const unknownHeaders = await csrf(unknown);
    for (const data of [
      {username: uniqueName('nonstring'), password: 12345678},
      {username: uniqueName('long'), password: 'x'.repeat(73)},
    ]) {
      await expectContract(
        'login',
        await unknown.post('/api/auth/login', {
          headers: {...unknownHeaders, 'Content-Type': 'application/json'},
          data,
        }),
        {status: 401, code: 'invalid_credentials'}
      );
    }

    const headers = await csrf(request);
    const data = expectValidRequest('login', {username, password: 'wrong-password'});
    for (let attempt = 1; attempt <= LOGIN_RATE_LIMIT; attempt++) {
      await expectContract('login', await request.post('/api/auth/login', {headers, data}), {
        status: 401,
        code: 'invalid_credentials',
      });
    }
    const blocked = await request.post('/api/auth/login', {headers, data});
    await expectContract('login', blocked, {status: 429, code: 'too_many_attempts'});
    const retryAfter = Number(blocked.headers()['retry-after']);
    expect(retryAfter).toBeGreaterThan(0);
    expect(retryAfter).toBeLessThanOrEqual(15 * 60 + 1);
    // The correct password is blocked as well.
    await expectContract(
      'login',
      await request.post('/api/auth/login', {headers, data: {username, password: PASSWORD}}),
      {status: 429, code: 'too_many_attempts'}
    );
  });

  test('task lifecycle: create, list, get, update, delete', async () => {
    const request = await newClient();
    const {headers} = await register(request);
    expect(
      await expectContract('listTodos', await request.get('/api/todos'), {status: 200})
    ).toEqual([]);

    const first = await createTodo(request, headers, {title: 'First task'});
    expect(first).toMatchObject({title: 'First task', description: '', completed: false});
    const unicode = await createTodo(request, headers, {
      title: 'č'.repeat(200),
      description: 'ř'.repeat(10000),
    });
    expect(unicode.title).toBe('č'.repeat(200));

    const target = `/api/todos/${first.id}`;
    expect(await expectContract('getTodo', await request.get(target), {status: 200})).toEqual(
      first
    );
    const updated = await expectContract(
      'updateTodo',
      await request.patch(target, {
        headers,
        data: expectValidRequest('updateTodo', {title: 'Renamed', completed: true}),
      }),
      {status: 200}
    );
    expect(updated).toEqual({...first, title: 'Renamed', completed: true});
    expect(
      await expectContract(
        'updateTodo',
        await request.patch(target, {
          headers,
          data: expectValidRequest('updateTodo', {description: 'Details'}),
        }),
        {status: 200}
      )
    ).toEqual({...updated, description: 'Details'});
    expect(
      await expectContract('listTodos', await request.get('/api/todos'), {status: 200})
    ).toEqual([{...updated, description: 'Details'}, unicode]);

    await expectContract('deleteTodo', await request.delete(target, {headers}), {status: 204});
    await expectContract('getTodo', await request.get(target), notFound);
    await expectContract(
      'updateTodo',
      await request.patch(target, {headers, data: {completed: false}}),
      notFound
    );
    await expectContract('deleteTodo', await request.delete(target, {headers}), notFound);
  });

  test('create and update reject invalid payloads with 422', async () => {
    const request = await newClient();
    const {headers} = await register(request);
    const todo = await createTodo(request, headers, {title: 'Validation target'});
    const target = `/api/todos/${todo.id}`;

    const createCases: [unknown, string][] = [
      [{}, 'title'],
      [{title: '   '}, 'title'],
      [{title: 'č'.repeat(201)}, 'title'],
      [{title: 'ok', description: 'x'.repeat(10001)}, 'description'],
      [{title: 'ok', description: null}, 'description'],
      [{title: 'ok', key: 'CLIENT1'}, 'key'],
      [{title: 'ok', completed: true}, 'completed'],
    ];
    for (const [data, field] of createCases) {
      const body = await expectContract(
        'createTodo',
        await request.post('/api/todos', {headers, data}),
        invalid
      );
      expect(Object.keys(body.errors), JSON.stringify(data)).toContain(field);
    }
    await expectContract(
      'createTodo',
      await request.post('/api/todos', invalidJson(headers)),
      invalid
    );

    const updateCases: [unknown, string | null][] = [
      [{}, null],
      [{completed: 'false'}, 'completed'],
      [{title: 'č'.repeat(201)}, 'title'],
      [{title: ''}, 'title'],
      [{description: 'x'.repeat(10001)}, 'description'],
      [{key: 'ZEN99999'}, 'key'],
    ];
    for (const [data, field] of updateCases) {
      const body = await expectContract(
        'updateTodo',
        await request.patch(target, {headers, data}),
        invalid
      );
      if (field) expect(Object.keys(body.errors), JSON.stringify(data)).toContain(field);
    }
    await expectContract('updateTodo', await request.patch(target, invalidJson(headers)), invalid);

    // Nothing was changed by the rejected requests.
    expect(await expectContract('getTodo', await request.get(target), {status: 200})).toEqual(todo);
  });

  test('malformed and foreign task identifiers return 404', async () => {
    const owner = await newClient();
    const {headers: ownerHeaders} = await register(owner);
    const foreign = await createTodo(owner, ownerHeaders, {title: 'Not yours'});

    const intruder = await newClient();
    const {headers} = await register(intruder);
    for (const target of ['/api/todos/not-a-uuid', '/api/todos/123', `/api/todos/${foreign.id}`]) {
      await expectContract('getTodo', await intruder.get(target), notFound);
      await expectContract(
        'updateTodo',
        await intruder.patch(target, {headers, data: {title: 'Hijacked'}}),
        notFound
      );
      await expectContract('deleteTodo', await intruder.delete(target, {headers}), notFound);
    }
    await expectContract('getTodo', await intruder.get(missingTodo()), notFound);
    expect(
      await expectContract('listTodos', await intruder.get('/api/todos'), {status: 200})
    ).toEqual([]);

    // The owner's task is untouched.
    expect(
      await expectContract('getTodo', await owner.get(`/api/todos/${foreign.id}`), {status: 200})
    ).toEqual(foreign);
  });

  test('every mutation rejects a missing, forged, or stale CSRF token with 403', async () => {
    const anonymous = await newClient();
    const credentials = {username: uniqueName('csrf'), password: PASSWORD};
    for (const headers of [{}, {'X-CSRF-Token': '0'.repeat(64)}] as Headers[]) {
      await expectContract(
        'register',
        await anonymous.post('/api/auth/register', {headers, data: credentials}),
        forbidden
      );
      await expectContract(
        'login',
        await anonymous.post('/api/auth/login', {headers, data: credentials}),
        forbidden
      );
      await expectContract(
        'logout',
        await anonymous.post('/api/auth/logout', {headers}),
        forbidden
      );
    }

    const owner = await newClient();
    // Registering rotates the session, so this pre-registration token becomes stale.
    const stale = await csrf(owner);
    const {username, headers: valid} = await register(owner);
    expect(valid).not.toEqual(stale);
    const todo = await createTodo(owner, valid, {title: 'CSRF target'});
    const target = `/api/todos/${todo.id}`;
    // A valid token of another (anonymous) session.
    const foreignSession = await csrf(anonymous);
    for (const headers of [
      {},
      {'X-CSRF-Token': '0'.repeat(64)},
      stale,
      foreignSession,
    ] as Headers[]) {
      await expectContract(
        'createTodo',
        await owner.post('/api/todos', {headers, data: {title: 'x'}}),
        forbidden
      );
      await expectContract(
        'updateTodo',
        await owner.patch(target, {headers, data: {completed: true}}),
        forbidden
      );
      await expectContract('deleteTodo', await owner.delete(target, {headers}), forbidden);
      await expectContract('logout', await owner.post('/api/auth/logout', {headers}), forbidden);
    }

    // Signing in rotates the session and discards the token fetched before it.
    await expectContract('logout', await owner.post('/api/auth/logout', {headers: valid}), {
      status: 204,
    });
    const beforeLogin = await csrf(owner);
    await expectContract(
      'login',
      await owner.post('/api/auth/login', {
        headers: beforeLogin,
        data: expectValidRequest('login', {username, password: PASSWORD}),
      }),
      {status: 200}
    );
    await expectContract(
      'createTodo',
      await owner.post('/api/todos', {headers: beforeLogin, data: {title: 'x'}}),
      forbidden
    );
    expect(await expectContract('getTodo', await owner.get(target), {status: 200})).toEqual(todo);
  });

  test('every documented operation and status is exercised', () => {
    const rows = documentedPairs().map(({operationId, status}) => {
      const key = `${operationId} ${status}`;
      const covered = isCovered(operationId, status);
      const reason = covered ? '' : (NOT_REACHABLE[key] ?? 'NOT EXERCISED');
      return {operation: operationId, status, exercised: covered ? 'yes' : 'no', reason};
    });
    console.log('\nOpenAPI contract coverage (documented responses):');
    console.table(rows);

    const documentedKeys = new Set(rows.map(({operation, status}) => `${operation} ${status}`));
    const staleAllowlist = Object.keys(NOT_REACHABLE).filter((key) => !documentedKeys.has(key));
    expect(staleAllowlist, 'allowlisted pairs that are no longer documented').toEqual([]);

    const unexercisedOperations = operations
      .map(({operationId}) => operationId)
      .filter(
        (operationId) =>
          !rows.some((row) => row.operation === operationId && row.exercised === 'yes')
      );
    expect(unexercisedOperations, 'documented operations never exercised').toEqual([]);

    const missing = rows.filter((row) => row.reason === 'NOT EXERCISED');
    expect(
      missing.map(({operation, status}) => `${operation} ${status}`),
      'documented responses neither exercised nor allowlisted'
    ).toEqual([]);
  });
});
