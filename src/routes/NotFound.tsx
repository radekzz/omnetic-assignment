import {Box, Button, Heading, Image, Text} from '@chakra-ui/react';
import {Link as RouterLink} from 'react-router';
import logo from '../assets/wordmark.svg?url';
import {colors} from '../theme/tokens';
import {prototypeCard, prototypeHeading, prototypePrimaryButton} from '../theme/prototypeStyles';

export function NotFound() {
  return (
    <Box px="10px">
      <Box maxW="440px" mx="auto" pt="10px">
        <Image src={logo} alt="Zentask" h="32px" mx="auto" mb="24px" />
        <Box {...prototypeCard} p="24px">
          <Heading as="h1" {...prototypeHeading}>
            Page not found
          </Heading>
          <Text fontSize="sm" color={colors.text.secondary} mt="8px" mb="24px">
            The page you are looking for does not exist or has moved.
          </Text>
          <Button asChild {...prototypePrimaryButton}>
            <RouterLink to="/todos">Back to tasks →</RouterLink>
          </Button>
        </Box>
      </Box>
    </Box>
  );
}
