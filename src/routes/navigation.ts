import {useLocation, useNavigate} from 'react-router';

/** Router state set when the app itself opens a form page (/todos/new, /todos/:id/edit). */
export type ReturnState = {returnTo?: string};

/** State to pass when navigating into a form, remembering the page it was opened from. */
export function useReturnState(): ReturnState {
  return {returnTo: useLocation().pathname};
}

/**
 * Leaves a form page for `target` without piling up history entries: when the form was opened
 * from `target` inside the app, go back to that entry; otherwise (deep link, or opened from a
 * different page) replace the form entry with `target`.
 */
export function useLeaveForm() {
  const navigate = useNavigate();
  const returnTo = (useLocation().state as ReturnState | null)?.returnTo;
  return (target: string) => {
    if (returnTo === target) navigate(-1);
    else navigate(target, {replace: true});
  };
}

/**
 * Post-login destination from `location.state.from`. Only same-origin app paths are accepted;
 * protocol-relative (`//host`, `/\host`) and absolute URLs fall back to the task list.
 */
export function safeFrom(state: unknown): string {
  const from = (state as {from?: unknown} | null)?.from;
  if (typeof from !== 'string' || !from.startsWith('/') || /^\/[/\\]/.test(from)) return '/todos';
  try {
    const url = new URL(from, window.location.origin);
    return url.origin === window.location.origin ? from : '/todos';
  } catch {
    return '/todos';
  }
}
