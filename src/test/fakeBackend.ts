import type {Todo, User} from '../api/zentaskApi';

type Account = User & {password: string};
type Matcher = {method: string; path: string | RegExp};
type Failure = Matcher & {status: number; body?: unknown; times: number};
type Hold = Matcher & {gate: Promise<void>};
type Route = {
  method: string;
  pattern: RegExp;
  handle: (request: Request, params: string[]) => Response | Promise<Response>;
};

export type RecordedRequest = {method: string; path: string; csrf: string | null; body?: unknown};

const json = (status: number, body?: unknown) =>
  body === undefined
    ? new Response(null, {status})
    : new Response(JSON.stringify(body), {
        status,
        headers: {'Content-Type': 'application/json'},
      });

const error = (status: number, code: string, message: string, errors?: Record<string, string>) =>
  json(status, errors ? {code, message, errors} : {code, message});

const matches = (matcher: Matcher, method: string, path: string) =>
  matcher.method === method &&
  (typeof matcher.path === 'string' ? matcher.path === path : matcher.path.test(path));

/**
 * In-memory implementation of the Zentask API contract for component tests: one browser
 * session (cookie) with users, owner-scoped todos, CSRF tokens that rotate with the session,
 * plus hooks to inject failures, hold responses, and inspect the requests the app made.
 */
export class FakeBackend {
  readonly requests: RecordedRequest[] = [];
  private accounts = new Map<string, Account>();
  private todos = new Map<string, Todo[]>();
  private sessionUser: string | null = null;
  private csrfToken: string | null = null;
  private tokenCounter = 0;
  private idCounter = 0;
  private failures: Failure[] = [];
  private holds: Hold[] = [];

  private routes: Route[] = [
    {method: 'GET', pattern: /^\/api\/auth\/csrf$/, handle: () => this.issueCsrf()},
    {method: 'GET', pattern: /^\/api\/auth\/me$/, handle: () => this.me()},
    {method: 'POST', pattern: /^\/api\/auth\/login$/, handle: (r) => this.login(r)},
    {method: 'POST', pattern: /^\/api\/auth\/register$/, handle: (r) => this.register(r)},
    {method: 'POST', pattern: /^\/api\/auth\/logout$/, handle: () => this.logout()},
    {
      method: 'GET',
      pattern: /^\/api\/todos$/,
      handle: () => this.withUser((u) => json(200, this.list(u))),
    },
    {method: 'POST', pattern: /^\/api\/todos$/, handle: (r) => this.create(r)},
    {method: 'GET', pattern: /^\/api\/todos\/([^/]+)$/, handle: (_r, [id]) => this.get(id)},
    {method: 'PATCH', pattern: /^\/api\/todos\/([^/]+)$/, handle: (r, [id]) => this.update(r, id)},
    {method: 'DELETE', pattern: /^\/api\/todos\/([^/]+)$/, handle: (_r, [id]) => this.remove(id)},
  ];

  /** Creates an account (and optionally signs it in) without going through the UI. */
  addUser(username: string, password = 'example-password', {signIn = false} = {}): User {
    const account = {id: `user-${++this.idCounter}`, username, password};
    this.accounts.set(username, account);
    this.todos.set(account.id, []);
    if (signIn) this.sessionUser = account.id;
    return {id: account.id, username};
  }

  addTodo(user: User, values: Partial<Todo> & {title: string}): Todo {
    const list = this.todos.get(user.id)!;
    const todo: Todo = {
      id: `00000000-0000-4000-8000-${String(++this.idCounter).padStart(12, '0')}`,
      key: `ZEN${String(list.length + 1).padStart(5, '0')}`,
      description: '',
      completed: false,
      ...values,
    };
    list.push(todo);
    return todo;
  }

  /** Removes a task on the server only (e.g. deleted from another tab). */
  removeTodo(user: User, id: string) {
    const list = this.todos.get(user.id)!;
    list.splice(
      list.findIndex((item) => item.id === id),
      1
    );
  }

  /** Current server-side tasks of `user`. */
  todosOf(user: User): Todo[] {
    return this.todos.get(user.id)!.map((todo) => ({...todo}));
  }

  /** Simulates the server discarding the session's CSRF token (e.g. after rotation). */
  rotateCsrfToken() {
    this.csrfToken = `token-${++this.tokenCounter}`;
  }

  expireSession() {
    this.sessionUser = null;
  }

  /** The next `times` matching requests answer with `status` and `body`. */
  fail(method: string, path: string | RegExp, status: number, body?: unknown, times = 1) {
    this.failures.push({method, path, status, body, times});
  }

  /** Matching requests wait until the returned function is called. */
  hold(method: string, path: string | RegExp): () => void {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const hold = {method, path, gate};
    this.holds.push(hold);
    return () => {
      this.holds = this.holds.filter((item) => item !== hold);
      release();
    };
  }

  count(method: string, path: string | RegExp) {
    return this.requests.filter((request) => matches({method, path}, request.method, request.path))
      .length;
  }

  fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const request = input instanceof Request ? input : new Request(input, init);
    const url = new URL(request.url);
    const method = request.method.toUpperCase();
    const text = method === 'GET' || method === 'HEAD' ? '' : await request.text();
    const body = text ? JSON.parse(text) : undefined;
    this.requests.push({
      method,
      path: url.pathname,
      csrf: request.headers.get('X-CSRF-Token'),
      body,
    });

    for (const hold of this.holds.filter((item) => matches(item, method, url.pathname))) {
      await hold.gate;
    }
    const failure = this.failures.find((item) => matches(item, method, url.pathname));
    if (failure) {
      failure.times -= 1;
      if (failure.times <= 0) this.failures = this.failures.filter((item) => item !== failure);
      if (failure.status === 0) throw new TypeError('Failed to fetch');
      // Like the real API, a 5xx without an explicit body answers with `internal_error`.
      const failureBody =
        failure.body === undefined && failure.status >= 500
          ? {code: 'internal_error', message: 'Something went wrong. Please try again.'}
          : failure.body;
      return json(failure.status, failureBody);
    }

    for (const route of this.routes) {
      const match = route.method === method ? route.pattern.exec(url.pathname) : null;
      if (!match) continue;
      if (method !== 'GET' && method !== 'HEAD') {
        const token = request.headers.get('X-CSRF-Token');
        if (!token || token !== this.csrfToken) {
          return error(403, 'csrf_invalid', 'Your form expired. Please try again.');
        }
      }
      return route.handle(new Request(request.url, {method, body: text || undefined}), [
        ...match.slice(1).map(decodeURIComponent),
      ]);
    }
    return error(404, 'not_found', 'Not found.');
  };

  private issueCsrf() {
    if (!this.csrfToken) this.rotateCsrfToken();
    return json(200, {token: this.csrfToken});
  }

  private rotateSession(userId: string | null) {
    this.sessionUser = userId;
    this.csrfToken = null;
  }

  private me() {
    return this.withUser((account) => json(200, {id: account.id, username: account.username}));
  }

  private async login(request: Request) {
    const {username, password} = await request.json();
    const account = this.accounts.get(username);
    if (!account || account.password !== password) {
      return error(401, 'invalid_credentials', 'Invalid username or password.');
    }
    this.rotateSession(account.id);
    return json(200, {id: account.id, username: account.username});
  }

  private async register(request: Request) {
    const {username, password} = await request.json();
    if (this.accounts.has(username)) {
      return error(409, 'username_taken', 'This username is already taken.', {
        username: 'This username is already taken.',
      });
    }
    const user = this.addUser(username, password);
    this.rotateSession(user.id);
    return json(201, user);
  }

  private logout() {
    this.rotateSession(null);
    return json(204);
  }

  private withUser(handle: (account: Account) => Response | Promise<Response>) {
    const account = [...this.accounts.values()].find((item) => item.id === this.sessionUser);
    return account ? handle(account) : error(401, 'unauthenticated', 'Sign in to continue.');
  }

  private list(account: Account) {
    return this.todos.get(account.id)!;
  }

  private get(id: string) {
    return this.withUser((account) => {
      const todo = this.list(account).find((item) => item.id === id);
      return todo ? json(200, todo) : error(404, 'not_found', 'Task not found.');
    });
  }

  private create(request: Request) {
    return this.withUser(async (account) => {
      const {title, description = ''} = await request.json();
      if (!title?.trim()) {
        return error(422, 'validation_failed', 'Check the highlighted fields.', {
          title: 'Enter a task name of at most 200 characters.',
        });
      }
      return json(201, this.addTodo(account, {title: title.trim(), description}));
    });
  }

  private update(request: Request, id: string) {
    return this.withUser(async (account) => {
      const todo = this.list(account).find((item) => item.id === id);
      if (!todo) return error(404, 'not_found', 'Task not found.');
      Object.assign(todo, await request.json());
      return json(200, {...todo});
    });
  }

  private remove(id: string) {
    return this.withUser((account) => {
      const list = this.list(account);
      const index = list.findIndex((item) => item.id === id);
      if (index === -1) return error(404, 'not_found', 'Task not found.');
      list.splice(index, 1);
      return json(204);
    });
  }
}
