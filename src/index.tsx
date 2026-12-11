import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import {ChakraProvider, defaultSystem} from '@chakra-ui/react';
import {Provider} from 'react-redux';
import {createBrowserRouter} from 'react-router';
import {RouterProvider} from 'react-router/dom';
import {makeStore} from './app/store';
import {routes} from './routes/routes';
import './theme/global.css';

const store = makeStore();
const router = createBrowserRouter(routes);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Provider store={store}>
      <ChakraProvider value={defaultSystem}>
        <RouterProvider router={router} />
      </ChakraProvider>
    </Provider>
  </StrictMode>
);
