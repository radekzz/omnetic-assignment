import {Checkbox as ChakraCheckbox} from '@chakra-ui/react';
import {colors} from '../../theme/tokens';

export interface CheckboxProps extends Omit<ChakraCheckbox.RootProps, 'children'> {
  /**
   * Accessible name of the checkbox. The prototype shows no text next to the control, so the
   * label goes on the hidden input instead of a visible `Checkbox.Label`.
   */
  label: string;
}

/**
 * The round prototype checkbox. `checked`, `onCheckedChange` and `disabled` (and any other
 * Chakra `Checkbox.Root` prop, such as layout props) are forwarded to the root.
 */
export function Checkbox({label, ...props}: CheckboxProps) {
  return (
    <ChakraCheckbox.Root {...props}>
      <ChakraCheckbox.HiddenInput aria-label={label} />
      <ChakraCheckbox.Control
        boxSize="20px"
        border="1px solid"
        borderColor={colors.border.gray}
        bg={colors.fill.white}
        borderRadius="full"
        _checked={{
          bg: colors.fill.brand,
          borderColor: colors.fill.brand,
          color: colors.text.white,
        }}
      >
        <ChakraCheckbox.Indicator />
      </ChakraCheckbox.Control>
    </ChakraCheckbox.Root>
  );
}
