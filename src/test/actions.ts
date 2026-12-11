import {fireEvent, screen} from '@testing-library/react';

export function signIn(username: string, password = 'example-password') {
  fireEvent.change(screen.getByLabelText(/^Username/), {target: {value: username}});
  fireEvent.change(screen.getByLabelText(/^Password/), {target: {value: password}});
  fireEvent.click(screen.getByRole('button', {name: 'Log in →'}));
}
