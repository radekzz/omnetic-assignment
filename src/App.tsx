import {Box} from '@chakra-ui/react';
import {Outlet} from 'react-router';
import {colors, fontFamily} from './theme/tokens';

export default function App() {
  return (
    <Box
      as="main"
      className="app-shell"
      bg={colors.fill.gray}
      color={colors.text.primary}
      fontFamily={fontFamily}
    >
      <Outlet />
    </Box>
  );
}
