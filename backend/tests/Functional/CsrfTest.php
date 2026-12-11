<?php

declare(strict_types=1);

namespace App\Tests\Functional;

use PHPUnit\Framework\Attributes\DataProvider;

final class CsrfTest extends ApiTestCase
{
    /**
     * @return iterable<string, array{string|null}>
     */
    public static function badTokens(): iterable
    {
        yield 'missing token' => [null];
        yield 'wrong token' => [str_repeat('0', 64)];
        yield 'empty token' => [''];
    }

    #[DataProvider('badTokens')]
    public function testAnonymousAuthMutationsRequireTheToken(?string $token): void
    {
        $this->csrf(); // The session has a token; the request sends a different one or none.
        $username = self::uniqueUsername();

        self::assertError(
            $this->send('POST', '/api/auth/register', ['username' => $username, 'password' => self::PASSWORD], $token),
            403,
            'csrf_invalid',
        );
        $exists = $this->db()->prepare('SELECT count(*) FROM users WHERE username = ?');
        $exists->execute([$username]);
        self::assertSame(0, $exists->fetchColumn());

        $user = $this->register($this->newClient());
        self::assertError(
            $this->send('POST', '/api/auth/login', ['username' => $user['username'], 'password' => self::PASSWORD], $token),
            403,
            'csrf_invalid',
        );
        $this->client->request('GET', '/api/auth/me');
        self::assertSame(401, $this->client->getResponse()->getStatusCode());
    }

    public function testCsrfIsCheckedBeforeAuthentication(): void
    {
        $response = $this->send('POST', '/api/todos', ['title' => 'Blocked'], null);

        self::assertSame(
            ['code' => 'csrf_invalid', 'message' => 'Your form expired. Please try again.'],
            self::json($response),
        );
        self::assertSame(403, $response->getStatusCode());
    }

    #[DataProvider('badTokens')]
    public function testSignedInMutationsRequireTheToken(?string $token): void
    {
        $user = $this->register();
        $todo = $this->createTodo('Protected');

        self::assertError($this->send('POST', '/api/todos', ['title' => 'Forged'], $token), 403, 'csrf_invalid');
        self::assertError(
            $this->send('PATCH', "/api/todos/{$todo['id']}", ['title' => 'Forged', 'completed' => true], $token),
            403,
            'csrf_invalid',
        );
        self::assertError($this->send('DELETE', "/api/todos/{$todo['id']}", null, $token), 403, 'csrf_invalid');
        self::assertError($this->send('POST', '/api/auth/logout', null, $token), 403, 'csrf_invalid');

        self::assertSame(
            [['todo_key' => $todo['key'], 'number' => 1, 'title' => 'Protected', 'description' => '', 'completed' => false]],
            $this->todoRows($user['id']),
        );
        self::assertSame(1, $this->counter($user['id']));
        $this->client->request('GET', '/api/auth/me');
        self::assertSame(200, $this->client->getResponse()->getStatusCode(), 'logout was not performed');
    }

    public function testLoginRotatesTheToken(): void
    {
        $user = $this->register($this->newClient());
        $anonymousToken = $this->csrf();

        $login = $this->send('POST', '/api/auth/login', ['username' => $user['username'], 'password' => self::PASSWORD], $anonymousToken);
        self::assertSame(200, $login->getStatusCode());

        self::assertError($this->send('POST', '/api/todos', ['title' => 'Stale'], $anonymousToken), 403, 'csrf_invalid');
        self::assertError($this->send('POST', '/api/auth/logout', null, $anonymousToken), 403, 'csrf_invalid');

        $newToken = $this->csrf();
        self::assertNotSame($anonymousToken, $newToken);
        self::assertSame(201, $this->send('POST', '/api/todos', ['title' => 'Fresh'], $newToken)->getStatusCode());
    }

    public function testRegistrationRotatesTheToken(): void
    {
        $anonymousToken = $this->csrf();
        $register = $this->send('POST', '/api/auth/register', [
            'username' => self::uniqueUsername(),
            'password' => self::PASSWORD,
        ], $anonymousToken);
        self::assertSame(201, $register->getStatusCode());

        self::assertError($this->send('POST', '/api/todos', ['title' => 'Stale'], $anonymousToken), 403, 'csrf_invalid');
    }

    public function testTokenIsStablePerSession(): void
    {
        self::assertSame($this->csrf(), $this->csrf());
        self::assertNotSame($this->csrf(), $this->csrf($this->newClient()));
    }
}
