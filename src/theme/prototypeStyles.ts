import {colors, fontFamily, fontSizes, fontWeights, radii} from './tokens';

export const prototypeCard = {
  bg: colors.fill.white,
  borderRadius: '16px',
  p: {base: '16px', sm: '24px'},
  boxShadow: '0 1px 2px rgb(0 17 65 / 5%)',
};

export const prototypeHeading = {
  // Chakra's Heading defaults to its own heading font; the prototype uses the body stack.
  fontFamily,
  fontSize: fontSizes.heading[3],
  fontWeight: fontWeights.heading[1],
  lineHeight: '1.5',
  overflowWrap: 'anywhere',
  minW: 0,
} as const;

export const prototypeButton = {
  h: 'auto',
  minH: '41px',
  px: '20px',
  py: '10px',
  border: 0,
  borderRadius: radii.button,
  fontSize: fontSizes.text.small,
  lineHeight: '21px',
  fontWeight: fontWeights.text.alternative,
  bg: colors.fill.gray,
  color: colors.text.primary,
  _hover: {bg: colors.fill.grayHover},
};

export const prototypePrimaryButton = {
  ...prototypeButton,
  bg: colors.fill.brand,
  color: colors.text.white,
  _hover: {bg: colors.fill.brandHover},
};

export const prototypeField = {
  h: '43px',
  px: '12px',
  bg: colors.fill.white,
  borderColor: colors.border.gray,
  borderRadius: '4px',
  fontSize: fontSizes.text.small,
  _focusVisible: {borderColor: colors.border.brand, outline: 'none'},
  _invalid: {borderColor: colors.border.danger},
};

export const prototypeBack = {
  boxSize: '28px',
  minW: '28px',
  p: 0,
  flexShrink: 0,
  borderRadius: 'full',
  bg: colors.fill.gray,
  color: colors.text.primary,
  fontSize: '14px',
  _hover: {bg: colors.fill.grayHover},
};
