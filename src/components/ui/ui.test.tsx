import {ChakraProvider, defaultSystem} from '@chakra-ui/react';
import {fireEvent, render, screen, waitFor} from '@testing-library/react';
import type {ReactNode} from 'react';
import {Button, Card, Checkbox} from './index';
import {colors} from '../../theme/tokens';

/**
 * The UI components only map prototype styles and forward props, so this suite checks exactly
 * that: the computed style each variant produces, and that Chakra props reach the DOM.
 */
const renderUi = (ui: ReactNode) =>
  render(<ChakraProvider value={defaultSystem}>{ui}</ChakraProvider>);

/** '#0F62FE' as the `rgb(...)` string a computed style reports. */
function rgb(hex: string) {
  const [, ...channels] = hex.match(/^#(..)(..)(..)$/)!;
  return `rgb(${channels.map((channel) => parseInt(channel, 16)).join(', ')})`;
}

describe('Button', () => {
  test('maps each variant to its prototype style', () => {
    renderUi(
      <>
        <Button variant="primary">Save</Button>
        <Button variant="secondary">Cancel</Button>
        <Button variant="back" aria-label="Back">
          ←
        </Button>
        <Button>Default</Button>
      </>
    );
    const style = (name: string) => getComputedStyle(screen.getByRole('button', {name}));
    expect(style('Save').backgroundColor).toBe(rgb(colors.fill.brand));
    expect(style('Save').color).toBe(rgb(colors.text.white));
    expect(style('Cancel').backgroundColor).toBe(rgb(colors.fill.gray));
    expect(style('Cancel').color).toBe(rgb(colors.text.primary));
    expect(style('Back').width).toBe('28px');
    expect(style('Back').backgroundColor).toBe(rgb(colors.fill.gray));
    // No variant means the primary one.
    expect(style('Default').backgroundColor).toBe(rgb(colors.fill.brand));
  });

  test('forwards Chakra button props', () => {
    const onClick = jest.fn();
    renderUi(
      <Button type="submit" aria-label="Create task" onClick={onClick} bg={colors.fill.white} />
    );
    const button = screen.getByRole('button', {name: 'Create task'});
    expect(button).toHaveAttribute('type', 'submit');
    // A style prop still wins over the variant.
    expect(getComputedStyle(button).backgroundColor).toBe(rgb(colors.fill.white));
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  test('keeps the child element and its role with asChild', () => {
    renderUi(
      <Button variant="back" asChild aria-label="Back to tasks">
        <a href="/todos">←</a>
      </Button>
    );
    const link = screen.getByRole('link', {name: 'Back to tasks'});
    expect(getComputedStyle(link).backgroundColor).toBe(rgb(colors.fill.gray));
  });
});

test('Card renders the prototype card and takes overrides', () => {
  renderUi(
    <Card as="section" aria-label="Tasks" p="24px">
      content
    </Card>
  );
  const card = screen.getByRole('region', {name: 'Tasks'});
  expect(card.tagName).toBe('SECTION');
  expect(getComputedStyle(card).backgroundColor).toBe(rgb(colors.fill.white));
  expect(getComputedStyle(card).padding).toBe('24px');
});

test('Checkbox has an accessible name and reports changes', async () => {
  const label = 'Completed: Write the spec';
  const onCheckedChange = jest.fn();
  const {rerender} = renderUi(
    <Checkbox label={label} checked={false} onCheckedChange={onCheckedChange} />
  );
  const checkbox = screen.getByRole('checkbox', {name: label});
  expect(checkbox).not.toBeChecked();
  fireEvent.click(checkbox);
  // Chakra reports the change from an effect, so it lands after the click.
  await waitFor(() => expect(onCheckedChange).toHaveBeenCalledTimes(1));

  rerender(
    <ChakraProvider value={defaultSystem}>
      <Checkbox label={label} checked disabled />
    </ChakraProvider>
  );
  expect(screen.getByRole('checkbox', {name: label})).toBeChecked();
  expect(screen.getByRole('checkbox', {name: label})).toBeDisabled();
});
