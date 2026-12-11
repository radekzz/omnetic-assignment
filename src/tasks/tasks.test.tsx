import {fireEvent, screen, waitFor, within} from '@testing-library/react';
import {zentaskApi} from '../api/zentaskApi';
import {renderApp, signedInBackend} from '../test/renderApp';
import {signIn} from '../test/actions';

beforeEach(() => {
  jest.spyOn(window, 'confirm').mockReturnValue(true);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('task list', () => {
  test('shows the loading state, then the grouped tasks', async () => {
    const {backend, user} = signedInBackend();
    backend.addTodo(user, {title: 'Open task'});
    backend.addTodo(user, {title: 'Done task', completed: true});
    const release = backend.hold('GET', '/api/todos');
    renderApp('/todos', {backend});

    expect(await screen.findByText('Loading tasks…')).toHaveAttribute('role', 'status');
    expect(screen.getByRole('button', {name: 'Add task +'})).toBeDisabled();
    release();

    const todo = await screen.findByRole('region', {name: 'To-do'});
    expect(within(todo).getByRole('link', {name: 'Open task'})).toBeInTheDocument();
    const completed = screen.getByRole('region', {name: 'Completed'});
    expect(within(completed).getByRole('link', {name: 'Done task'})).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  test('shows the empty state', async () => {
    const {backend} = signedInBackend();
    renderApp('/todos', {backend});
    expect(await screen.findByText('There is no more task to do.')).toBeInTheDocument();
  });

  test('shows an error when the list cannot be loaded', async () => {
    const {backend} = signedInBackend();
    backend.fail('GET', '/api/todos', 500);
    renderApp('/todos', {backend});
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not load tasks. Refresh to try again.'
    );
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});

describe('task detail', () => {
  test('shows the loading state, then the task', async () => {
    const {backend, user} = signedInBackend();
    const todo = backend.addTodo(user, {title: 'Detail', description: 'Details here'});
    const release = backend.hold('GET', `/api/todos/${todo.id}`);
    renderApp(`/todos/${todo.id}`, {backend});

    expect(await screen.findByText('Loading task…')).toHaveAttribute('role', 'status');
    release();
    expect(await screen.findByRole('heading', {name: 'Detail'})).toBeInTheDocument();
    expect(screen.getByText('Details here')).toBeInTheDocument();
    expect(screen.getByText(todo.key)).toBeInTheDocument();
  });

  test('shows "Task not found." for a 404', async () => {
    const {backend} = signedInBackend();
    renderApp('/todos/00000000-0000-4000-8000-999999999999', {backend});
    expect(await screen.findByRole('alert')).toHaveTextContent('Task not found.');
  });

  test('shows a load error for a 500', async () => {
    const {backend, user} = signedInBackend();
    const todo = backend.addTodo(user, {title: 'Broken'});
    backend.fail('GET', `/api/todos/${todo.id}`, 500);
    renderApp(`/todos/${todo.id}`, {backend});
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not load the task. Refresh to try again.'
    );
  });
});

describe('cache invalidation', () => {
  test('creating a task refetches the list', async () => {
    const {backend} = signedInBackend();
    const {router} = renderApp('/todos', {backend});
    const addTask = await screen.findByRole('button', {name: 'Add task +'});
    await waitFor(() => expect(addTask).toBeEnabled());
    fireEvent.click(addTask);
    expect(await screen.findByRole('heading', {name: 'New task'})).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/todos/new');
    expect(backend.count('GET', '/api/todos')).toBe(1);

    fireEvent.change(screen.getByLabelText(/^Task name/), {target: {value: 'Brand new'}});
    fireEvent.click(screen.getByRole('button', {name: 'Create task →'}));

    expect(await screen.findByRole('link', {name: 'Brand new'})).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/todos');
    expect(backend.count('POST', '/api/todos')).toBe(1);
    expect(backend.count('GET', '/api/todos')).toBe(2);
  });

  test('shows validation errors from the server when creating', async () => {
    const {backend} = signedInBackend();
    renderApp('/todos/new', {backend});
    fireEvent.change(await screen.findByLabelText(/^Task name/), {target: {value: '   '}});
    fireEvent.click(screen.getByRole('button', {name: 'Create task →'}));
    expect(await screen.findByRole('alert')).toHaveTextContent('Check the highlighted fields.');
  });

  test('shows the form-specific message when saving hits a server error', async () => {
    const {backend} = signedInBackend();
    backend.fail('POST', '/api/todos', 500);
    renderApp('/todos/new', {backend});
    fireEvent.change(await screen.findByLabelText(/^Task name/), {target: {value: 'Boom'}});
    fireEvent.click(screen.getByRole('button', {name: 'Create task →'}));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not save the task. Please try again.'
    );
    expect(screen.getByRole('heading', {name: 'New task'})).toBeInTheDocument();
  });

  test('deleting a task from the detail removes it from the list', async () => {
    const {backend, user} = signedInBackend();
    const keep = backend.addTodo(user, {title: 'Keep me'});
    const remove = backend.addTodo(user, {title: 'Remove me'});
    const {router} = renderApp('/todos', {backend});
    expect(await screen.findByRole('link', {name: 'Remove me'})).toBeInTheDocument();
    fireEvent.click(screen.getByRole('link', {name: 'Remove me'}));
    fireEvent.click(await screen.findByRole('button', {name: 'Delete: Remove me'}));

    await waitFor(() => expect(router.state.location.pathname).toBe('/todos'));
    expect(await screen.findByRole('link', {name: keep.title})).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole('link', {name: 'Remove me'})).not.toBeInTheDocument()
    );
    expect(backend.count('DELETE', `/api/todos/${remove.id}`)).toBe(1);
    expect(backend.count('GET', '/api/todos')).toBe(2);
  });
});

describe('optimistic completion', () => {
  test('flips the checkbox before the server responds', async () => {
    const {backend, user} = signedInBackend();
    backend.addTodo(user, {title: 'Toggle me'});
    renderApp('/todos', {backend});
    const checkbox = await screen.findByRole('checkbox', {name: 'Completed: Toggle me'});
    expect(checkbox).not.toBeChecked();

    const release = backend.hold('PATCH', /^\/api\/todos\//);
    fireEvent.click(checkbox);
    await waitFor(() => expect(backend.count('PATCH', /^\/api\/todos\//)).toBe(1));
    const completed = await screen.findByRole('region', {name: 'Completed'});
    expect(within(completed).getByRole('checkbox', {name: 'Completed: Toggle me'})).toBeChecked();

    release();
    await waitFor(() =>
      expect(screen.getByRole('checkbox', {name: 'Completed: Toggle me'})).toBeEnabled()
    );
    expect(screen.getByRole('checkbox', {name: 'Completed: Toggle me'})).toBeChecked();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  test('rolls back and shows an error when the server fails', async () => {
    const {backend, user} = signedInBackend();
    backend.addTodo(user, {title: 'Toggle me'});
    renderApp('/todos', {backend});
    const checkbox = await screen.findByRole('checkbox', {name: 'Completed: Toggle me'});

    const release = backend.hold('PATCH', /^\/api\/todos\//);
    backend.fail('PATCH', /^\/api\/todos\//, 500);
    fireEvent.click(checkbox);
    expect(
      within(await screen.findByRole('region', {name: 'Completed'})).getByRole('checkbox')
    ).toBeChecked();

    release();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not update the task status. Please try again.'
    );
    await waitFor(() =>
      expect(screen.queryByRole('region', {name: 'Completed'})).not.toBeInTheDocument()
    );
    expect(screen.getByRole('checkbox', {name: 'Completed: Toggle me'})).not.toBeChecked();
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Could not update the task status. Please try again.'
    );
  });

  test('updates the detail optimistically and rolls back on failure', async () => {
    const {backend, user} = signedInBackend();
    const todo = backend.addTodo(user, {title: 'Detail toggle'});
    renderApp(`/todos/${todo.id}`, {backend});
    const release = backend.hold('PATCH', `/api/todos/${todo.id}`);
    backend.fail('PATCH', `/api/todos/${todo.id}`, 500);
    fireEvent.click(await screen.findByRole('button', {name: 'Mark as completed: Detail toggle'}));
    expect(
      await screen.findByRole('button', {name: 'Mark as incomplete: Detail toggle'})
    ).toBeInTheDocument();

    release();
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not update the task status. Please try again.'
    );
    expect(
      await screen.findByRole('button', {name: 'Mark as completed: Detail toggle'})
    ).toBeInTheDocument();
  });
});

describe('optimistic completion edge cases', () => {
  /** Rendered rows as `title:completed`, in list order across both sections. */
  async function renderedRows() {
    const rows = await screen.findAllByRole('checkbox', {name: /^Completed: /});
    return rows
      .map(
        (row) => `${row.getAttribute('aria-label')!.slice(11)}:${(row as HTMLInputElement).checked}`
      )
      .sort();
  }
  const serverRows = (todos: {title: string; completed: boolean}[]) =>
    todos.map((todo) => `${todo.title}:${todo.completed}`).sort();

  test('rolls back the right task after another task was deleted meanwhile', async () => {
    const {backend, user} = signedInBackend();
    const a = backend.addTodo(user, {title: 'Task A'});
    const b = backend.addTodo(user, {title: 'Task B'});
    backend.addTodo(user, {title: 'Task C'});
    const {store} = renderApp('/todos', {backend});
    const checkbox = await screen.findByRole('checkbox', {name: 'Completed: Task A'});

    const release = backend.hold('PATCH', `/api/todos/${a.id}`);
    backend.fail('PATCH', `/api/todos/${a.id}`, 500);
    fireEvent.click(checkbox);
    await waitFor(() => expect(backend.count('PATCH', `/api/todos/${a.id}`)).toBe(1));

    // B disappears from the server (and, once requests settle, from the list) while A's
    // toggle is still pending, so list positions shift before A's rollback.
    await store.dispatch(zentaskApi.endpoints.deleteTodo.initiate({id: b.id})).unwrap();
    release();

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not update the task status. Please try again.'
    );
    await waitFor(() =>
      expect(screen.queryByRole('link', {name: 'Task B'})).not.toBeInTheDocument()
    );
    expect(await renderedRows()).toEqual(['Task A:false', 'Task C:false']);
    expect(await renderedRows()).toEqual(serverRows(backend.todosOf(user)));
  });

  test('a detail opened while a toggle is pending shows the server state', async () => {
    const {backend, user} = signedInBackend();
    const todo = backend.addTodo(user, {title: 'Pending toggle'});
    renderApp('/todos', {backend});
    const release = backend.hold('PATCH', `/api/todos/${todo.id}`);
    fireEvent.click(await screen.findByRole('checkbox', {name: 'Completed: Pending toggle'}));
    await waitFor(() => expect(backend.count('PATCH', `/api/todos/${todo.id}`)).toBe(1));

    fireEvent.click(screen.getByRole('link', {name: 'Pending toggle'}));
    // The detail request is answered before the server applied the change.
    expect(
      await screen.findByRole('button', {name: 'Mark as completed: Pending toggle'})
    ).toBeInTheDocument();

    release();
    expect(
      await screen.findByRole('button', {name: 'Mark as incomplete: Pending toggle'})
    ).toBeInTheDocument();
    expect(backend.todosOf(user)[0].completed).toBe(true);
  });

  test('two quick toggles on different rows both persist', async () => {
    const {backend, user} = signedInBackend();
    backend.addTodo(user, {title: 'First'});
    backend.addTodo(user, {title: 'Second'});
    backend.addTodo(user, {title: 'Third'});
    renderApp('/todos', {backend});
    const release = backend.hold('PATCH', /^\/api\/todos\//);
    fireEvent.click(await screen.findByRole('checkbox', {name: 'Completed: First'}));
    fireEvent.click(screen.getByRole('checkbox', {name: 'Completed: Second'}));
    await waitFor(() => expect(backend.count('PATCH', /^\/api\/todos\//)).toBe(2));
    expect(await renderedRows()).toEqual(['First:true', 'Second:true', 'Third:false']);

    release();
    await waitFor(() =>
      expect(screen.getByRole('checkbox', {name: 'Completed: Second'})).toBeEnabled()
    );
    expect(await renderedRows()).toEqual(['First:true', 'Second:true', 'Third:false']);
    expect(serverRows(backend.todosOf(user))).toEqual(await renderedRows());
  });

  test('a 404 on toggle removes the stale row', async () => {
    const {backend, user} = signedInBackend();
    const gone = backend.addTodo(user, {title: 'Deleted elsewhere'});
    backend.addTodo(user, {title: 'Still here'});
    renderApp('/todos', {backend});
    const checkbox = await screen.findByRole('checkbox', {name: 'Completed: Deleted elsewhere'});
    backend.removeTodo(user, gone.id);
    const listRequests = backend.count('GET', '/api/todos');

    fireEvent.click(checkbox);
    await waitFor(() =>
      expect(screen.queryByRole('link', {name: 'Deleted elsewhere'})).not.toBeInTheDocument()
    );
    expect(screen.getByRole('link', {name: 'Still here'})).toBeInTheDocument();
    expect(backend.count('GET', '/api/todos')).toBeGreaterThan(listRequests);
  });

  test('a full edit is not applied before the server confirms it', async () => {
    const {backend, user} = signedInBackend();
    const todo = backend.addTodo(user, {title: 'Original title'});
    const {router} = renderApp(`/todos/${todo.id}/edit`, {backend});
    const release = backend.hold('PATCH', `/api/todos/${todo.id}`);
    fireEvent.change(await screen.findByLabelText(/^Task name/), {target: {value: 'New title'}});
    fireEvent.click(screen.getByRole('button', {name: 'Save changes →'}));
    await waitFor(() => expect(backend.count('PATCH', `/api/todos/${todo.id}`)).toBe(1));
    expect(screen.getByRole('heading', {name: 'Original title'})).toBeInTheDocument();
    expect(screen.queryByRole('heading', {name: 'New title'})).not.toBeInTheDocument();

    release();
    // Wait with cheap checks first: repeated *ByRole polling over the Chakra tree is slow in
    // jsdom and timed out under load even though the heading was already rendered.
    await waitFor(() => expect(router.state.location.pathname).toBe(`/todos/${todo.id}`));
    await screen.findByText('New title');
    expect(screen.getByRole('heading', {name: 'New title'})).toBeInTheDocument();
  });
});

describe('logout', () => {
  test("never shows the previous user's tasks to the next user", async () => {
    const {backend, user: ada} = signedInBackend('ada');
    backend.addTodo(ada, {title: 'Ada secret task'});
    const grace = backend.addUser('grace');
    backend.addTodo(grace, {title: 'Grace task'});
    const {router} = renderApp('/todos', {backend});
    expect(await screen.findByRole('link', {name: 'Ada secret task'})).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', {name: 'Log out'}));
    expect(
      await screen.findByRole('heading', {name: 'It’s good to have you back!'})
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/login');
    expect(screen.queryByText('Ada secret task')).not.toBeInTheDocument();

    const release = backend.hold('GET', '/api/todos');
    const listRequests = backend.count('GET', '/api/todos');
    signIn('grace');
    expect(await screen.findByRole('heading', {name: 'Hello grace!'})).toBeInTheDocument();
    await waitFor(() => expect(backend.count('GET', '/api/todos')).toBe(listRequests + 1));
    // Grace's list is still pending: nothing from Ada's cache may be rendered meanwhile.
    expect(screen.getByRole('status')).toHaveTextContent('Loading tasks…');
    expect(screen.queryByText('Ada secret task')).not.toBeInTheDocument();

    release();
    expect(await screen.findByRole('link', {name: 'Grace task'})).toBeInTheDocument();
    expect(screen.queryByText('Ada secret task')).not.toBeInTheDocument();
  });

  test('shows an error when logout fails', async () => {
    const {backend} = signedInBackend();
    backend.fail('POST', '/api/auth/logout', 500);
    renderApp('/todos', {backend});
    fireEvent.click(await screen.findByRole('button', {name: 'Log out'}));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Could not log out. Please try again.'
    );
    expect(screen.getByRole('heading', {name: 'Hello ada!'})).toBeInTheDocument();
  });
});
