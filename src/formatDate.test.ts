import {formatDate} from './formatDate';

test('formats the date shown in the task list header', () => {
  expect(formatDate(new Date(2026, 11, 10))).toBe('10 December 2026');
});
