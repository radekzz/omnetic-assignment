import {Box, Heading, Image, Text} from '@chakra-ui/react';
import {Link as RouterLink} from 'react-router';
import logo from '../assets/wordmark.svg?url';
import {Button, Card} from '../components/ui';
import {colors} from '../theme/tokens';
import {prototypeHeading} from '../theme/prototypeStyles';

export function NotFound() {
  return (
    <Box px="10px">
      <Box maxW="440px" mx="auto" pt="10px">
        <Image src={logo} alt="Zentask" h="32px" mx="auto" mb="24px" />
        <Card p="24px">
          <Heading as="h1" {...prototypeHeading}>
            Page not found
          </Heading>
          <Text fontSize="sm" color={colors.text.secondary} mt="8px" mb="24px">
            The page you are looking for does not exist or has moved.
          </Text>
          <Button variant="primary" asChild>
            <RouterLink to="/todos">Back to tasks →</RouterLink>
          </Button>
        </Card>
      </Box>
    </Box>
  );
}
