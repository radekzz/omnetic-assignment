import {fireEvent, screen, waitFor} from '@testing-library/react';
import {signIn} from '../test/actions';
import {FakeBackend} from '../test/fakeBackend';
import {renderApp} from '../test/renderApp';

/**
 * AUTH-8: authentication state lives only in the server-side session. `npm run lint` forbids
 * `localStorage`, `sessionStorage` and `document.cookie` in application code under `src/`; this
 * suite drives the real app through sign-in, a CSRF-protected mutation and logout and asserts
 * that nothing was stored on the client along the way: nothing is left behind, and nothing was
 * written through `setItem`/`removeItem`/`clear` or `document.cookie` and then cleaned up again.
 * (A write through a named property, `localStorage.token = 'x'`, shows only while it is still
 * stored; the lint rules make that form unreachable from application code in the first place.)
 *
 * The assertion is deliberately "nothing at all" rather than "no credentials": the app has no
 * reason to use web storage. If a later feature ever needs one key, allow that key by name here
 * instead of weakening the check.
 *
 * Scope: this proves the *client* stores nothing. The fake backend sends no `Set-Cookie` header,
 * so an empty `document.cookie` here says nothing about the real session cookie - that it is
 * unreadable from JavaScript follows from the `HttpOnly` flag in `framework.yaml` (`SEC-8`), which
 * still has no automated test.
 */

const loginHeading = 'It’s good to have you back!';
const storageMethods = ['setItem', 'removeItem', 'clear'] as const;

/** The real jsdom accessor, so the recording override below can delegate to it. */
const cookieAccessor = (() => {
  const accessor = Object.getOwnPropertyDescriptor(Document.prototype, 'cookie');
  if (!accessor?.get || !accessor?.set) {
    throw new Error(
      'This suite records cookie writes by wrapping the document.cookie accessor, but the test ' +
        'environment no longer exposes one on Document.prototype. Fix the wrapper rather than ' +
        'dropping the cookie assertion (AUTH-8).'
    );
  }
  return {get: accessor.get, set: accessor.set};
})();

let storageSpies: Map<string, jest.SpyInstance>;
const cookieWrites: string[] = [];

const entries = (storage: Storage) =>
  Object.fromEntries(
    Array.from({length: storage.length}, (_, index) => {
      const key = storage.key(index)!;
      return [key, storage.getItem(key)];
    })
  );

/** Everything the client could have stored: current contents plus every write attempt. */
const storedByClient = () => ({
  localStorage: entries(localStorage),
  sessionStorage: entries(sessionStorage),
  cookie: document.cookie,
  storageWrites: storageMethods.flatMap((method) =>
    storageSpies.get(method)!.mock.calls.map((args) => `${method}(${args.join(', ')})`)
  ),
  cookieWrites: [...cookieWrites],
});

function expectNothingStoredByClient() {
  expect(storedByClient()).toEqual({
    localStorage: {},
    sessionStorage: {},
    cookie: '',
    storageWrites: [],
    cookieWrites: [],
  });
}

beforeEach(() => {
  // The spies keep the original behaviour, so a value that is stored and removed again still shows.
  storageSpies = new Map(
    storageMethods.map((method) => [method, jest.spyOn(Storage.prototype, method)])
  );
  cookieWrites.length = 0;
  // Record cookie writes too, so a credential that is written and deleted again is still caught.
  Object.defineProperty(document, 'cookie', {
    configurable: true,
    get: () => cookieAccessor.get.call(document) as string,
    set: (value: string) => {
      cookieWrites.push(value);
      cookieAccessor.set.call(document, value);
    },
  });
});

afterEach(() => {
  // Restore the prototype accessor, then leave the environment clean for the next test.
  delete (document as unknown as Record<string, unknown>).cookie;
  for (const pair of document.cookie.split(';')) {
    const name = pair.split('=')[0].trim();
    if (name) document.cookie = `${name}=; Max-Age=0`;
  }
  localStorage.clear();
  sessionStorage.clear();
  jest.restoreAllMocks();
});

describe('client-side credential storage', () => {
  test('signing in, mutating and logging out stores nothing in the browser', async () => {
    const backend = new FakeBackend();
    backend.addUser('ada');
    const {router} = renderApp('/login', {backend});

    await screen.findByLabelText(/^Username/);
    expectNothingStoredByClient();

    signIn('ada');
    expect(await screen.findByRole('heading', {name: 'Hello ada!'})).toBeInTheDocument();
    expectNothingStoredByClient();

    // A CSRF-protected mutation: the token it needs stays in module memory (see baseApi.ts).
    const addTask = await screen.findByRole('button', {name: 'Add task +'});
    await waitFor(() => expect(addTask).toBeEnabled());
    fireEvent.click(addTask);
    fireEvent.change(await screen.findByLabelText(/^Task name/), {
      target: {value: 'Stored nowhere'},
    });
    fireEvent.click(screen.getByRole('button', {name: 'Create task →'}));
    expect(await screen.findByRole('link', {name: 'Stored nowhere'})).toBeInTheDocument();
    const create = backend.requests.find(
      (request) => request.method === 'POST' && request.path === '/api/todos'
    );
    expect(create?.csrf).toEqual(expect.any(String));
    expectNothingStoredByClient();

    fireEvent.click(screen.getByRole('button', {name: 'Log out'}));
    expect(await screen.findByRole('heading', {name: loginHeading})).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
    expectNothingStoredByClient();
  });

  test('the assertion itself notices a token in web storage or a readable cookie', () => {
    localStorage.setItem('access_token', 'secret');
    sessionStorage.setItem('access_token', 'secret');
    document.cookie = 'access_token=secret';
    // Written and removed again: gone from the storage, still reported as a write.
    localStorage.setItem('refresh_token', 'secret');
    localStorage.removeItem('refresh_token');

    expect(storedByClient()).toEqual({
      localStorage: {access_token: 'secret'},
      sessionStorage: {access_token: 'secret'},
      cookie: 'access_token=secret',
      storageWrites: [
        'setItem(access_token, secret)',
        'setItem(access_token, secret)',
        'setItem(refresh_token, secret)',
        'removeItem(refresh_token)',
      ],
      cookieWrites: ['access_token=secret'],
    });
    expect(() => expectNothingStoredByClient()).toThrow();
  });
});
