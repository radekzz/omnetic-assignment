export type User = {id: string; username: string};
export type AuthError = {message: string; errors?: Record<string, string>};
export type AuthMode = 'login' | 'register';

export async function postAuth(
  action: AuthMode | 'logout',
  body?: Record<string, FormDataEntryValue>
) {
  const csrf = await fetch('/api/auth/csrf');
  if (!csrf.ok) throw new Error();
  const {token} = await csrf.json();
  return fetch(`/api/auth/${action}`, {
    method: 'POST',
    headers: {'Content-Type': 'application/json', 'X-CSRF-Token': token},
    body: JSON.stringify(body),
  });
}

export async function checkSession(): Promise<User | null> {
  const response = await fetch('/api/auth/me');
  if (response.status === 401) return null;
  if (!response.ok) throw new Error('Could not check your session. Refresh to try again.');
  return response.json();
}
