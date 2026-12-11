import {act, fireEvent, screen, waitFor} from '@testing-library/react';
import {FakeBackend} from '../test/fakeBackend';
import {renderApp, signedInBackend} from '../test/renderApp';
import {signIn} from '../test/actions';

const loginHeading = 'It’s good to have you back!';

describe('routing', () => {
  test('redirects / to the task list', async () => {
    const {backend} = signedInBackend();
    const {router} = renderApp('/', {backend});
    expect(await screen.findByRole('heading', {name: 'Hello ada!'})).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/todos');
  });

  test('renders the not found page for unknown routes', async () => {
    renderApp('/does/not/exist');
    expect(await screen.findByRole('heading', {name: 'Page not found'})).toBeInTheDocument();
    expect(screen.getByRole('link', {name: 'Back to tasks →'})).toHaveAttribute('href', '/todos');
  });

  test('sends anonymous visitors to /login and back to the deep link after login', async () => {
    const backend = new FakeBackend();
    const user = backend.addUser('ada');
    const todo = backend.addTodo(user, {title: 'Deep linked task'});
    const {router} = renderApp(`/todos/${todo.id}?from=mail`, {backend});

    expect(await screen.findByRole('heading', {name: loginHeading})).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
    expect(screen.queryByText('Deep linked task')).not.toBeInTheDocument();

    signIn('ada');
    expect(await screen.findByRole('heading', {name: 'Deep linked task'})).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(`/todos/${todo.id}`);
    expect(router.state.location.search).toBe('?from=mail');
  });

  test('keeps the return path when switching to registration', async () => {
    const backend = new FakeBackend();
    const {router} = renderApp('/todos/new', {backend});
    fireEvent.click(await screen.findByRole('button', {name: 'Register'}));
    expect(await screen.findByRole('heading', {name: 'Create your account!'})).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/^Username/), {target: {value: 'grace'}});
    fireEvent.change(screen.getByLabelText(/^Password/), {target: {value: 'example-password'}});
    fireEvent.click(screen.getByRole('button', {name: 'Register →'}));
    expect(await screen.findByRole('heading', {name: 'New task'})).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/todos/new');
  });

  test('redirects a signed-in user away from /login', async () => {
    const {backend} = signedInBackend();
    const {router} = renderApp('/login', {backend});
    expect(await screen.findByRole('heading', {name: 'Hello ada!'})).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/todos');
  });

  test('renders the editor on the edit route', async () => {
    const {backend, user} = signedInBackend();
    const todo = backend.addTodo(user, {title: 'Edit me', description: 'Old text'});
    renderApp(`/todos/${todo.id}/edit`, {backend});
    expect(await screen.findByLabelText(/^Task name/)).toHaveValue('Edit me');
    expect(screen.getByLabelText(/^Description/)).toHaveValue('Old text');
    expect(screen.getByRole('button', {name: 'Save changes →'})).toBeInTheDocument();
    expect(screen.queryByRole('group', {name: 'Task actions'})).not.toBeInTheDocument();
  });

  test('supports browser history back navigation', async () => {
    const {backend, user} = signedInBackend();
    const todo = backend.addTodo(user, {title: 'Linked task'});
    const {router} = renderApp('/todos', {backend});
    fireEvent.click(await screen.findByRole('link', {name: 'Linked task'}));
    expect(await screen.findByRole('group', {name: 'Task actions'})).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(`/todos/${todo.id}`);

    await act(() => router.navigate(-1));
    expect(await screen.findByRole('heading', {name: 'Hello ada!'})).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/todos');
  });

  test('saving the editor returns to the detail with the server version', async () => {
    const {backend, user} = signedInBackend();
    const todo = backend.addTodo(user, {title: 'Before'});
    const {router} = renderApp(`/todos/${todo.id}/edit`, {backend});
    fireEvent.change(await screen.findByLabelText(/^Task name/), {target: {value: 'After'}});
    fireEvent.click(screen.getByRole('button', {name: 'Save changes →'}));
    await waitFor(() => expect(router.state.location.pathname).toBe(`/todos/${todo.id}`));
    expect(await screen.findByRole('group', {name: 'Task actions'})).toBeInTheDocument();
    expect(screen.getByRole('heading', {name: 'After'})).toBeInTheDocument();
  });
});

describe('form history', () => {
  test('list → new → create returns to the list without a duplicate entry', async () => {
    const {backend, user} = signedInBackend();
    const existing = backend.addTodo(user, {title: 'Existing'});
    const {router} = renderApp(`/todos/${existing.id}`, {backend});
    fireEvent.click(await screen.findByRole('link', {name: 'Back to tasks'}));
    const addTask = await screen.findByRole('button', {name: 'Add task +'});
    await waitFor(() => expect(addTask).toBeEnabled());
    fireEvent.click(addTask);
    fireEvent.change(await screen.findByLabelText(/^Task name/), {target: {value: 'Created'}});
    fireEvent.click(screen.getByRole('button', {name: 'Create task →'}));

    expect(await screen.findByRole('link', {name: 'Created'})).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/todos');
    await act(() => router.navigate(-1));
    // Back leaves the list for the page before it, not for the closed form.
    expect(await screen.findByRole('heading', {name: 'Existing'})).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(`/todos/${existing.id}`);
  });

  test('detail → edit → cancel → back goes to the list', async () => {
    const {backend, user} = signedInBackend();
    const todo = backend.addTodo(user, {title: 'Editable'});
    const {router} = renderApp('/todos', {backend});
    fireEvent.click(await screen.findByRole('link', {name: 'Editable'}));
    fireEvent.click(await screen.findByRole('button', {name: 'Edit →'}));
    expect(router.state.location.pathname).toBe(`/todos/${todo.id}/edit`);
    fireEvent.click(await screen.findByRole('button', {name: 'Discard changes'}));

    expect(await screen.findByRole('group', {name: 'Task actions'})).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(`/todos/${todo.id}`);
    await act(() => router.navigate(-1));
    expect(await screen.findByRole('heading', {name: 'Hello ada!'})).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/todos');
  });

  test('a deep-linked new task form closes to the list', async () => {
    const {backend} = signedInBackend();
    const {router} = renderApp('/todos/new', {backend});
    fireEvent.click(await screen.findByRole('button', {name: 'Cancel'}));
    expect(await screen.findByRole('heading', {name: 'Hello ada!'})).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/todos');
  });
});

describe('sign-in errors', () => {
  test('shows the server message for a rate-limited registration', async () => {
    const backend = new FakeBackend();
    backend.fail('POST', '/api/auth/register', 429, {
      code: 'too_many_attempts',
      message: 'Too many registration attempts. Try again later.',
    });
    renderApp('/register', {backend});
    fireEvent.change(await screen.findByLabelText(/^Username/), {target: {value: 'grace'}});
    fireEvent.change(screen.getByLabelText(/^Password/), {target: {value: 'example-password'}});
    fireEvent.click(screen.getByRole('button', {name: 'Register →'}));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Too many registration attempts. Try again later.'
    );
  });

  test('shows the server message for a rate-limited login', async () => {
    const backend = new FakeBackend();
    backend.addUser('ada');
    backend.fail('POST', '/api/auth/login', 429, {
      code: 'too_many_attempts',
      message: 'Too many sign-in attempts. Try again later.',
    });
    renderApp('/login', {backend});
    await screen.findByLabelText(/^Username/);
    signIn('ada');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Too many sign-in attempts. Try again later.'
    );
  });

  test('shows field errors for a taken username', async () => {
    const backend = new FakeBackend();
    backend.addUser('grace');
    renderApp('/register', {backend});
    fireEvent.change(await screen.findByLabelText(/^Username/), {target: {value: 'grace'}});
    fireEvent.change(screen.getByLabelText(/^Password/), {target: {value: 'example-password'}});
    fireEvent.click(screen.getByRole('button', {name: 'Register →'}));
    expect(await screen.findByRole('alert')).toHaveTextContent('This username is already taken.');
    expect(screen.getByLabelText(/^Username/)).toHaveAttribute('aria-invalid', 'true');
  });
});

describe('session restoration', () => {
  test('renders a deep link directly when a session exists', async () => {
    const {backend, user} = signedInBackend();
    const todo = backend.addTodo(user, {title: 'Restored task'});
    const {router} = renderApp(`/todos/${todo.id}`, {backend});
    expect(await screen.findByRole('heading', {name: 'Restored task'})).toBeInTheDocument();
    expect(router.state.location.pathname).toBe(`/todos/${todo.id}`);
    expect(screen.queryByRole('heading', {name: loginHeading})).not.toBeInTheDocument();
  });

  test('shows only the loading status while the session check is pending', async () => {
    const {backend, user} = signedInBackend();
    const todo = backend.addTodo(user, {title: 'Protected task'});
    const release = backend.hold('GET', '/api/auth/me');
    renderApp(`/todos/${todo.id}`, {backend});

    expect(screen.getByRole('status')).toHaveTextContent('Loading…');
    await waitFor(() => expect(backend.count('GET', '/api/auth/me')).toBe(1));
    expect(screen.getByRole('status')).toHaveTextContent('Loading…');
    expect(screen.queryByRole('heading', {name: loginHeading})).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/^Username/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', {name: 'Log out'})).not.toBeInTheDocument();
    expect(screen.queryByText('Protected task')).not.toBeInTheDocument();
    expect(backend.count('GET', /^\/api\/todos/)).toBe(0);

    release();
    expect(await screen.findByRole('heading', {name: 'Protected task'})).toBeInTheDocument();
  });

  test('shows the session error when the check fails', async () => {
    const backend = new FakeBackend();
    backend.fail('GET', '/api/auth/me', 500);
    renderApp('/todos', {backend});
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not check your session. Refresh to try again.'
    );
    expect(screen.queryByRole('heading', {name: loginHeading})).not.toBeInTheDocument();
  });

  test('an expired session on a task request sends the user to /login', async () => {
    const {backend} = signedInBackend();
    const release = backend.hold('GET', '/api/todos');
    const {router} = renderApp('/todos', {backend});
    expect(await screen.findByRole('heading', {name: 'Hello ada!'})).toBeInTheDocument();
    // The server session expires while the list request is in flight, so it answers 401.
    backend.expireSession();
    release();
    expect(await screen.findByRole('heading', {name: loginHeading})).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
    expect(router.state.location.state).toEqual({from: '/todos'});
    expect(backend.count('GET', '/api/auth/me')).toBe(2);
  });
});
