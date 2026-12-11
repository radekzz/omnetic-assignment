import {Box, type BoxProps} from '@chakra-ui/react';
import {prototypeCard} from '../../theme/prototypeStyles';

export type CardProps = BoxProps;

/** The white rounded panel every screen sits in. Props (`p`, `as`, …) override the prototype style. */
export function Card(props: CardProps) {
  return <Box {...prototypeCard} {...props} />;
}
