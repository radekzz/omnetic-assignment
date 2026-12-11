import {Button as ChakraButton, type ButtonProps as ChakraButtonProps} from '@chakra-ui/react';
import {prototypeBack, prototypeButton, prototypePrimaryButton} from '../../theme/prototypeStyles';

/** The button roles the prototype has: a primary action, a secondary one, and a round back arrow. */
export type ButtonVariant = 'primary' | 'secondary' | 'back';

export interface ButtonProps extends Omit<ChakraButtonProps, 'variant'> {
  variant?: ButtonVariant;
}

/**
 * Prototype style props per variant, each with the Chakra recipe variant and size the screens
 * used before this component existed, so the computed styles stay exactly the same.
 * `ghost` only means "bring no background of your own"; the prototype styles paint it.
 */
const variants = {
  primary: {chakra: {}, styles: prototypePrimaryButton},
  secondary: {chakra: {variant: 'ghost'}, styles: prototypeButton},
  back: {chakra: {variant: 'ghost', size: 'xs'}, styles: prototypeBack},
} as const satisfies Record<ButtonVariant, {chakra: ChakraButtonProps; styles: object}>;

/**
 * The app's button. Everything else (`type`, `loading`, `asChild`, `onClick`, `aria-*`, single
 * style props) is a plain Chakra Button prop and wins over the variant, so a screen can still
 * tweak one value without reaching for the style objects in `src/theme/prototypeStyles.ts`.
 */
export function Button({variant = 'primary', ...props}: ButtonProps) {
  const {chakra, styles} = variants[variant];
  return <ChakraButton {...chakra} {...styles} {...props} />;
}
