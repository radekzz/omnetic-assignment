import {ChakraProvider, defaultSystem} from '@chakra-ui/react';
import {render} from '@testing-library/react';
import {Provider} from 'react-redux';
import {createMemoryRouter, type InitialEntry} from 'react-router';
import {RouterProvider} from 'react-router/dom';
import {resetCsrfToken} from '../api/baseApi';
import {makeStore, type AppStore} from '../app/store';
import {routes} from '../routes/routes';
import {FakeBackend} from './fakeBackend';

/**
 * Renders the real route tree in a memory router with a fresh store, talking to `backend`
 * through the real RTK Query base query (only `fetch` is replaced).
 */
export function renderApp(
  initialEntry: InitialEntry,
  {backend = new FakeBackend(), store = makeStore()}: {backend?: FakeBackend; store?: AppStore} = {}
) {
  resetCsrfToken();
  globalThis.fetch = backend.fetch as typeof fetch;
  const router = createMemoryRouter(routes, {initialEntries: [initialEntry]});
  const view = render(
    <Provider store={store}>
      <ChakraProvider value={defaultSystem}>
        <RouterProvider router={router} />
      </ChakraProvider>
    </Provider>
  );
  return {...view, router, store, backend};
}

/** A backend with one signed-in user. */
export function signedInBackend(username = 'ada') {
  const backend = new FakeBackend();
  const user = backend.addUser(username, 'example-password', {signIn: true});
  return {backend, user};
}
