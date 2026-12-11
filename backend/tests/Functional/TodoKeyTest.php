<?php

declare(strict_types=1);

namespace App\Tests\Functional;

use App\Service\TodoKeyFormat;

final class TodoKeyTest extends ApiTestCase
{
    public function testKeysAreSequentialPerUserAndNeverReused(): void
    {
        $first = $this->register();
        self::assertSame('ZEN00001', $this->createTodo('One')['key']);
        $second = $this->createTodo('Two');
        self::assertSame('ZEN00002', $second['key']);

        $otherClient = $this->newClient();
        $other = $this->register($otherClient);
        self::assertSame('ZEN00001', $this->createTodo('Other one', '', $otherClient)['key'], 'keys are independent per user');

        self::assertSame(204, $this->send('DELETE', "/api/todos/{$second['id']}")->getStatusCode());
        self::assertSame('ZEN00003', $this->createTodo('Three')['key'], 'the deleted newest key is not reused');

        self::assertSame(['ZEN00001', 'ZEN00003'], array_column($this->todoRows($first['id']), 'todo_key'));
        self::assertSame(3, $this->counter($first['id']));
        self::assertSame(1, $this->counter($other['id']));
    }

    public function testFailedInsertRollsBackTheCounter(): void
    {
        $user = $this->register();
        // A row that already uses the next number makes the INSERT violate UNIQUE (user_id, number)
        // after the counter UPDATE has run inside the same transaction.
        $this->db()
            ->prepare("INSERT INTO todos (user_id, todo_key, number, title, description) VALUES (?, 'MANUAL1', 1, 'Manual', '')")
            ->execute([$user['id']]);

        $response = $this->send('POST', '/api/todos', ['title' => 'Conflicting']);

        self::assertSame(500, $response->getStatusCode());
        self::assertSame(
            ['code' => 'internal_error', 'message' => 'Something went wrong. Please try again.'],
            self::json($response),
            'no exception details leak',
        );
        self::assertSame(0, $this->counter($user['id']), 'the counter update was rolled back');
        self::assertSame(['MANUAL1'], array_column($this->todoRows($user['id']), 'todo_key'), 'no partial row');
    }

    public function testExhaustedKeyRangeIsRejected(): void
    {
        $user = $this->register();
        $format = static::getContainer()->get(TodoKeyFormat::class);
        self::assertInstanceOf(TodoKeyFormat::class, $format);
        $last = (int) str_repeat('9', $format->digits);
        $this->db()->prepare('UPDATE users SET last_todo_number = ? WHERE id = ?')->execute([$last, $user['id']]);

        $response = $this->send('POST', '/api/todos', ['title' => 'Overflow']);

        self::assertSame(409, $response->getStatusCode());
        self::assertSame(['code' => 'key_range_exhausted', 'message' => 'Task key range exhausted.'], self::json($response));
        self::assertSame($last, $this->counter($user['id']));
        self::assertSame([], $this->todoRows($user['id']));
    }
}
