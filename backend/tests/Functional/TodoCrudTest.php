<?php

declare(strict_types=1);

namespace App\Tests\Functional;

use PHPUnit\Framework\Attributes\DataProvider;

final class TodoCrudTest extends ApiTestCase
{
    public function testTaskRoutesRequireASignedInUser(): void
    {
        $id = '00000000-0000-4000-8000-000000000000';
        $this->client->request('GET', '/api/todos');
        self::assertError($this->client->getResponse(), 401, 'unauthenticated');
        $this->client->request('GET', "/api/todos/$id");
        self::assertError($this->client->getResponse(), 401, 'unauthenticated');
        self::assertError($this->send('POST', '/api/todos', ['title' => 'Anonymous']), 401, 'unauthenticated');
        self::assertError($this->send('PATCH', "/api/todos/$id", ['completed' => true]), 401, 'unauthenticated');
        self::assertError($this->send('DELETE', "/api/todos/$id"), 401, 'unauthenticated');
    }

    public function testCreateReadUpdateDelete(): void
    {
        $user = $this->register();

        $created = $this->createTodo('  First task  ', "  Details\n");
        self::assertSame('First task', $created['title']);
        self::assertSame('Details', $created['description']);
        self::assertFalse($created['completed']);
        self::assertMatchesRegularExpression('/\A[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\z/', $created['id']);
        self::assertSame('ZEN00001', $created['key']);

        $defaultDescription = self::json($this->send('POST', '/api/todos', ['title' => 'Second']));
        self::assertSame('', $defaultDescription['description']);

        $this->client->request('GET', "/api/todos/{$created['id']}");
        $detail = $this->client->getResponse();
        self::assertSame(200, $detail->getStatusCode());
        self::assertNoStore($detail);
        self::assertSame($created, self::json($detail));

        $update = $this->send('PATCH', "/api/todos/{$created['id']}", ['title' => ' Renamed ', 'completed' => true]);
        self::assertSame(200, $update->getStatusCode());
        $updated = ['title' => 'Renamed', 'completed' => true] + $created;
        self::assertEquals($updated, self::json($update));

        $partial = $this->send('PATCH', "/api/todos/{$created['id']}", ['description' => 'New details']);
        $updated['description'] = 'New details';
        self::assertEquals($updated, self::json($partial));

        $uncomplete = $this->send('PATCH', "/api/todos/{$created['id']}", ['completed' => false]);
        $updated['completed'] = false;
        self::assertEquals($updated, self::json($uncomplete));

        $this->client->request('GET', '/api/todos');
        $list = $this->client->getResponse();
        self::assertSame(200, $list->getStatusCode());
        self::assertNoStore($list);
        $items = self::json($list);
        self::assertCount(2, $items);
        self::assertEquals($updated, $items[0]);
        self::assertSame(['ZEN00001', 'ZEN00002'], array_column($items, 'key'), 'list is in creation order');

        $delete = $this->send('DELETE', "/api/todos/{$created['id']}");
        self::assertSame(204, $delete->getStatusCode());
        self::assertSame('', $delete->getContent());
        $this->client->request('GET', "/api/todos/{$created['id']}");
        self::assertError($this->client->getResponse(), 404, 'not_found');
        self::assertError($this->send('DELETE', "/api/todos/{$created['id']}"), 404, 'not_found');

        self::assertSame(['ZEN00002'], array_column($this->todoRows($user['id']), 'todo_key'));
        self::assertSame(2, $this->counter($user['id']), 'deletion keeps the counter');
    }

    /**
     * @return iterable<string, array{array<array-key, mixed>|string, array<array-key, string>}>
     */
    public static function invalidCreations(): iterable
    {
        yield 'invalid JSON' => ['{"title": ', ['body' => 'Send a JSON object.']];
        yield 'JSON array' => ['["title"]', ['body' => 'Send a JSON object.']];
        yield 'JSON string' => ['"title"', ['body' => 'Send a JSON object.']];
        yield 'empty body' => ['', ['body' => 'Send a JSON object.']];
        yield 'missing title' => [['description' => 'x'], ['title' => 'Enter a task name of at most 200 characters.']];
        yield 'blank title' => [['title' => " \t\n"], ['title' => 'Enter a task name of at most 200 characters.']];
        yield 'non-string title' => [['title' => 42], ['title' => 'Enter a task name of at most 200 characters.']];
        yield 'null description' => [['title' => 'Invalid', 'description' => null], ['description' => 'Use a description of at most 10,000 characters.']];
        yield 'client key' => [['title' => 'Invalid', 'key' => 'CLIENT-001'], ['key' => 'Unknown field.']];
        yield 'client owner' => [['title' => 'Invalid', 'userId' => 'x'], ['userId' => 'Unknown field.']];
        yield 'completed on create' => [['title' => 'Invalid', 'completed' => true], ['completed' => 'Unknown field.']];
        yield 'numeric field name' => [['title' => 'Invalid', '0' => 'x'], ['0' => 'Unknown field.']];
    }

    /**
     * @param array<array-key, mixed>|string $body
     * @param array<array-key, string>       $errors
     */
    #[DataProvider('invalidCreations')]
    public function testInvalidCreationIsRejected(array|string $body, array $errors): void
    {
        $user = $this->register();
        $token = $this->csrf();
        $content = \is_array($body) ? json_encode((object) $body, \JSON_THROW_ON_ERROR) : $body;

        $response = $this->send('POST', '/api/todos', $content, $token);

        self::assertValidationError($response, $errors);
        $actual = self::json($response)['errors'];
        self::assertIsArray($actual);
        self::assertSame(array_map('strval', array_keys($errors)), array_map('strval', array_keys($actual)));
        self::assertStringContainsString('"errors":{', (string) $response->getContent(), 'errors is a JSON object');
        self::assertSame([], $this->todoRows($user['id']));
        self::assertSame(0, $this->counter($user['id']));
    }

    /**
     * @return iterable<string, array{string, array<string, string>}>
     */
    public static function invalidUpdates(): iterable
    {
        yield 'invalid JSON' => ['{', ['body' => 'Send a JSON object.']];
        yield 'empty object' => ['{}', ['body' => 'Change at least one field.']];
        yield 'completed as string' => ['{"completed": "false"}', ['completed' => 'Use true or false.']];
        yield 'completed as number' => ['{"completed": 1}', ['completed' => 'Use true or false.']];
        yield 'completed null' => ['{"completed": null}', ['completed' => 'Use true or false.']];
        yield 'blank title' => ['{"title": "  "}', ['title' => 'Enter a task name of at most 200 characters.']];
        yield 'null title' => ['{"title": null}', ['title' => 'Enter a task name of at most 200 characters.']];
        yield 'unknown field' => ['{"completed": true, "key": "ZEN99999"}', ['key' => 'Unknown field.']];
    }

    /**
     * @param array<string, string> $errors
     */
    #[DataProvider('invalidUpdates')]
    public function testInvalidUpdateIsRejected(string $body, array $errors): void
    {
        $user = $this->register();
        $todo = $this->createTodo('Unchanged', 'Original');

        $response = $this->send('PATCH', "/api/todos/{$todo['id']}", $body);

        self::assertValidationError($response, $errors);
        self::assertSame(
            [['todo_key' => 'ZEN00001', 'number' => 1, 'title' => 'Unchanged', 'description' => 'Original', 'completed' => false]],
            $this->todoRows($user['id']),
        );
    }

    public function testTitleLengthCountsUnicodeCharacters(): void
    {
        $user = $this->register();

        foreach (['č', '😀', 'ž'] as $char) {
            $title = str_repeat($char, 200);
            self::assertSame(200, mb_strlen($title));
            self::assertGreaterThan(200, \strlen($title), 'the title is longer than 200 bytes');
            $todo = $this->createTodo($title);
            self::assertSame($title, $todo['title']);
            $this->client->request('GET', "/api/todos/{$todo['id']}");
            self::assertSame($title, self::json($this->client->getResponse())['title']);

            self::assertValidationError(
                $this->send('POST', '/api/todos', ['title' => $title.$char]),
                ['title' => 'Enter a task name of at most 200 characters.'],
            );
            self::assertValidationError(
                $this->send('PATCH', "/api/todos/{$todo['id']}", ['title' => $title.$char]),
                ['title' => 'Enter a task name of at most 200 characters.'],
            );
        }

        self::assertSame(
            [str_repeat('č', 200), str_repeat('😀', 200), str_repeat('ž', 200)],
            array_column($this->todoRows($user['id']), 'title'),
            'titles are stored exactly',
        );
    }

    public function testDescriptionLengthCountsUnicodeCharacters(): void
    {
        $user = $this->register();
        $description = str_repeat('ř', 10000);

        $todo = $this->createTodo('Long description', $description);
        self::assertSame($description, $todo['description']);
        self::assertSame($description, $this->todoRows($user['id'])[0]['description']);

        self::assertValidationError(
            $this->send('POST', '/api/todos', ['title' => 'Too long', 'description' => $description.'ř']),
            ['description' => 'Use a description of at most 10,000 characters.'],
        );
        self::assertValidationError(
            $this->send('PATCH', "/api/todos/{$todo['id']}", ['description' => $description.'ř']),
            ['description' => 'Use a description of at most 10,000 characters.'],
        );
        self::assertCount(1, $this->todoRows($user['id']));
    }

    public function testNulCharactersAreRejected(): void
    {
        $user = $this->register();
        $todo = $this->createTodo('Clean');

        self::assertValidationError(
            $this->send('POST', '/api/todos', '{"title": "a\u0000b"}'),
            ['title' => 'Enter a task name of at most 200 characters.'],
        );
        self::assertValidationError(
            $this->send('POST', '/api/todos', '{"title": "ok", "description": "a\u0000"}'),
            ['description' => 'Use a description of at most 10,000 characters.'],
        );
        self::assertValidationError(
            $this->send('PATCH', "/api/todos/{$todo['id']}", '{"title": "\u0000Clean"}'),
            ['title' => 'Enter a task name of at most 200 characters.'],
        );
        self::assertSame(['Clean'], array_column($this->todoRows($user['id']), 'title'));
    }

    public function testInvalidUtf8IsRejected(): void
    {
        $this->register();

        self::assertValidationError(
            $this->send('POST', '/api/todos', "{\"title\": \"\xC3\x28\"}"),
            ['body' => 'Send a JSON object.'],
        );
    }
}
