import {safeFrom} from './navigation';

describe('safeFrom', () => {
  test('accepts same-origin app paths', () => {
    expect(safeFrom({from: '/todos/x?y'})).toBe('/todos/x?y');
    expect(safeFrom({from: '/todos'})).toBe('/todos');
  });

  test.each([
    ['protocol-relative URL', '//evil.example'],
    ['backslash protocol-relative URL', '/\\evil'],
    ['absolute URL', 'https://evil'],
    ['relative path', 'todos'],
    ['empty string', ''],
  ])('rejects a %s', (_name, from) => {
    expect(safeFrom({from})).toBe('/todos');
  });

  test.each([[{from: 42}], [{from: {pathname: '/todos'}}], [{}], [null], [undefined]])(
    'rejects a non-string destination %p',
    (state) => {
      expect(safeFrom(state)).toBe('/todos');
    }
  );
});
