import {getErrorMessage, getErrorStatus, getFieldErrors, networkErrorMessage} from './errors';

const fallback = 'Fallback message.';

describe('getErrorMessage', () => {
  test('uses the contract message of 4xx errors', () => {
    for (const status of [401, 403, 404, 409, 422, 429]) {
      expect(
        getErrorMessage({status, data: {code: 'x', message: `Server says ${status}`}}, fallback)
      ).toBe(`Server says ${status}`);
    }
  });

  test('falls back to a generic message per status without a body', () => {
    expect(getErrorMessage({status: 401, data: null}, fallback)).toBe('Sign in to continue.');
    expect(getErrorMessage({status: 403, data: undefined}, fallback)).toBe(
      'You are not allowed to do that.'
    );
    expect(getErrorMessage({status: 404, data: 'Not JSON'}, fallback)).toBe('Not found.');
    expect(getErrorMessage({status: 409, data: {}}, fallback)).toBe(
      'This change conflicts with existing data.'
    );
    expect(getErrorMessage({status: 422, data: {}}, fallback)).toBe(
      'Check the highlighted fields.'
    );
    expect(getErrorMessage({status: 429, data: {}}, fallback)).toBe(
      'Too many attempts. Try again later.'
    );
  });

  test('uses the fallback for server errors and unknown values', () => {
    expect(getErrorMessage({status: 500, data: {message: 'Stack trace'}}, fallback)).toBe(fallback);
    expect(
      getErrorMessage(
        {status: 'PARSING_ERROR', originalStatus: 502, data: '', error: 'x'},
        fallback
      )
    ).toBe(fallback);
    expect(getErrorMessage({message: 'serialized'}, fallback)).toBe(fallback);
    expect(getErrorMessage(undefined, fallback)).toBe(fallback);
  });

  test('uses the fallback for internal_error responses', () => {
    const internal = {code: 'internal_error', message: 'Something went wrong. Please try again.'};
    expect(getErrorMessage({status: 500, data: internal}, fallback)).toBe(fallback);
    expect(getErrorMessage({status: 503, data: internal}, fallback)).toBe(fallback);
    expect(getErrorMessage({status: 400, data: internal}, fallback)).toBe(fallback);
    expect(getFieldErrors({status: 500, data: internal})).toEqual({});
  });

  test('reports network failures', () => {
    expect(
      getErrorMessage({status: 'FETCH_ERROR', error: 'TypeError: Failed to fetch'}, fallback)
    ).toBe(networkErrorMessage);
    expect(networkErrorMessage).toBe('Could not reach the server. Please try again.');
  });
});

describe('getFieldErrors', () => {
  test('returns per-field messages of a ValidationError', () => {
    expect(
      getFieldErrors({
        status: 422,
        data: {code: 'validation_failed', message: 'Check.', errors: {title: 'Too long.'}},
      })
    ).toEqual({title: 'Too long.'});
    expect(
      getFieldErrors({
        status: 409,
        data: {code: 'username_taken', message: 'Taken.', errors: {username: 'Taken.'}},
      })
    ).toEqual({username: 'Taken.'});
  });

  test('ignores bodies without valid field errors', () => {
    expect(getFieldErrors({status: 401, data: {code: 'unauthenticated', message: 'x'}})).toEqual(
      {}
    );
    expect(getFieldErrors({status: 422, data: {errors: ['title']}})).toEqual({});
    expect(getFieldErrors({status: 422, data: {errors: {title: 1, body: 'Bad.'}}})).toEqual({
      body: 'Bad.',
    });
    expect(getFieldErrors({status: 'FETCH_ERROR', error: 'x'})).toEqual({});
    expect(getFieldErrors(undefined)).toEqual({});
  });
});

test('getErrorStatus returns only HTTP statuses', () => {
  expect(getErrorStatus({status: 404, data: {}})).toBe(404);
  expect(getErrorStatus({status: 'FETCH_ERROR', error: 'x'})).toBeUndefined();
  expect(getErrorStatus(undefined)).toBeUndefined();
});
