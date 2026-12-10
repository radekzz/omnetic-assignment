import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import {HelmetProvider} from 'react-helmet-async';
import {ChakraProvider, defaultSystem} from '@chakra-ui/react';
import App from './App';
import './i18n/i18n';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HelmetProvider>
      <ChakraProvider value={defaultSystem}>
        <App />
      </ChakraProvider>
    </HelmetProvider>
  </StrictMode>
);
