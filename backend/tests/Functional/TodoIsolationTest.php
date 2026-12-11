<?php

declare(strict_types=1);

namespace App\Tests\Functional;

final class TodoIsolationTest extends ApiTestCase
{
    public function testAnotherUserCannotReadChangeOrDeleteATask(): void
    {
        $owner = $this->register();
        $task = $this->createTodo('Private task', 'Owner only');
        $intruderClient = $this->newClient();
        $this->register($intruderClient);
        $this->createTodo('Intruder task', '', $intruderClient);
        $target = "/api/todos/{$task['id']}";

        $intruderClient->request('GET', $target);
        self::assertError($intruderClient->getResponse(), 404, 'not_found');
        self::assertSame(['code' => 'not_found', 'message' => 'Task not found.'], self::json($intruderClient->getResponse()));
        self::assertError(
            $this->send('PATCH', $target, ['title' => 'Hijacked', 'completed' => true], client: $intruderClient),
            404,
            'not_found',
        );
        self::assertError($this->send('DELETE', $target, client: $intruderClient), 404, 'not_found');

        $intruderClient->request('GET', '/api/todos');
        $list = self::json($intruderClient->getResponse());
        self::assertSame(['Intruder task'], array_column($list, 'title'));
        self::assertNotContains($task['id'], array_column($list, 'id'));

        self::assertSame(
            [['todo_key' => 'ZEN00001', 'number' => 1, 'title' => 'Private task', 'description' => 'Owner only', 'completed' => false]],
            $this->todoRows($owner['id']),
            "the owner's task is unchanged",
        );

        $this->client->request('GET', '/api/todos');
        self::assertSame([$task], self::json($this->client->getResponse()));
    }

    public function testMalformedIdsAreNotFound(): void
    {
        $this->register();

        foreach (['invalid-id', '123', '00000000-0000-4000-8000-00000000000', "' OR '1'='1"] as $id) {
            $path = '/api/todos/'.rawurlencode($id);
            $this->client->request('GET', $path);
            self::assertError($this->client->getResponse(), 404, 'not_found');
            self::assertError($this->send('PATCH', $path, ['completed' => true]), 404, 'not_found');
            self::assertError($this->send('DELETE', $path), 404, 'not_found');
        }

        $missing = '/api/todos/00000000-0000-4000-8000-000000000000';
        $this->client->request('GET', $missing);
        self::assertError($this->client->getResponse(), 404, 'not_found');
        self::assertError($this->send('PATCH', $missing, ['completed' => true]), 404, 'not_found');
        self::assertError($this->send('DELETE', $missing), 404, 'not_found');
    }
}
