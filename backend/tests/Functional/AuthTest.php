<?php

declare(strict_types=1);

namespace App\Tests\Functional;

final class AuthTest extends ApiTestCase
{
    public function testRegistrationSignsInAndRestoresTheSession(): void
    {
        $this->client->request('GET', '/api/auth/me');
        self::assertError($this->client->getResponse(), 401, 'unauthenticated');

        $user = $this->register();

        $this->client->request('GET', '/api/auth/me');
        $response = $this->client->getResponse();
        self::assertSame(200, $response->getStatusCode());
        self::assertNoStore($response);
        self::assertSame($user, self::json($response));

        $row = $this->db()->prepare('SELECT username, password_hash, last_todo_number FROM users WHERE id = ?');
        $row->execute([$user['id']]);
        $stored = $row->fetch(\PDO::FETCH_ASSOC);
        self::assertIsArray($stored);
        self::assertSame($user['username'], $stored['username']);
        self::assertIsString($stored['password_hash']);
        self::assertTrue(password_verify(self::PASSWORD, $stored['password_hash']), 'password is stored hashed');
        self::assertSame(0, $stored['last_todo_number']);
    }

    public function testRegistrationTrimsTheUsername(): void
    {
        $username = self::uniqueUsername();
        $response = $this->send('POST', '/api/auth/register', ['username' => "  $username ", 'password' => self::PASSWORD]);

        self::assertSame(201, $response->getStatusCode());
        self::assertSame($username, self::json($response)['username']);
    }

    public function testDuplicateUsernameIsRejected(): void
    {
        $user = $this->register();
        $other = $this->newClient();

        $response = $this->send('POST', '/api/auth/register', [
            'username' => $user['username'],
            'password' => 'another-password',
        ], client: $other);

        self::assertError($response, 409, 'username_taken');
        self::assertSame([
            'code' => 'username_taken',
            'message' => 'This username is already taken.',
            'errors' => ['username' => 'This username is already taken.'],
        ], self::json($response));
        $other->request('GET', '/api/auth/me');
        self::assertSame(401, $other->getResponse()->getStatusCode());
    }

    /**
     * @return iterable<string, array{array<string, mixed>|string, list<string>}>
     */
    public static function invalidRegistrations(): iterable
    {
        yield 'invalid username characters' => [['username' => 'bad name!', 'password' => self::PASSWORD], ['username']];
        yield 'username too long' => [['username' => str_repeat('a', 41), 'password' => self::PASSWORD], ['username']];
        yield 'blank username' => [['username' => '   ', 'password' => self::PASSWORD], ['username']];
        yield 'non-string username' => [['username' => 42, 'password' => self::PASSWORD], ['username']];
        yield 'password too short' => [['username' => 'valid-name', 'password' => 'short'], ['password']];
        yield 'password over 72 bytes' => [['username' => 'valid-name', 'password' => str_repeat('č', 37)], ['password']];
        yield 'password with NUL' => [['username' => 'valid-name', 'password' => "example\0password"], ['password']];
        yield 'missing fields' => ['{}', ['username', 'password']];
        yield 'invalid JSON' => ['{"username":', ['body']];
        yield 'JSON array' => ['[]', ['body']];
    }

    /**
     * @param array<string, mixed>|string $body
     * @param list<string>                $fields
     */
    #[\PHPUnit\Framework\Attributes\DataProvider('invalidRegistrations')]
    public function testInvalidRegistrationListsFieldErrors(array|string $body, array $fields): void
    {
        $response = $this->send('POST', '/api/auth/register', $body);

        self::assertValidationError($response, []);
        $errors = self::json($response)['errors'];
        self::assertIsArray($errors);
        self::assertSame($fields, array_keys($errors));
    }

    public function testRegistrationRejectsUnknownProperties(): void
    {
        $username = self::uniqueUsername();
        $response = $this->send('POST', '/api/auth/register', [
            'username' => $username,
            'password' => self::PASSWORD,
            'role' => 'admin',
        ]);

        self::assertValidationError($response, ['role' => 'Unknown field.']);
        $exists = $this->db()->prepare('SELECT count(*) FROM users WHERE username = ?');
        $exists->execute([$username]);
        self::assertSame(0, $exists->fetchColumn());
    }

    public function testLoginRotatesTheSessionAndReturnsTheUser(): void
    {
        $user = $this->register();
        self::assertSame(204, $this->send('POST', '/api/auth/logout')->getStatusCode());

        $token = $this->csrf();
        $anonymousSession = $this->sessionCookie();
        self::assertNotNull($anonymousSession);

        $response = $this->send('POST', '/api/auth/login', [
            'username' => $user['username'],
            'password' => self::PASSWORD,
            'ignored' => 'unknown properties are ignored',
        ], $token);

        self::assertSame(200, $response->getStatusCode());
        self::assertSame($user, self::json($response));
        $signedInSession = $this->sessionCookie();
        self::assertNotNull($signedInSession);
        self::assertNotSame($anonymousSession, $signedInSession, 'login must issue a new session id');

        $this->client->request('GET', '/api/auth/me');
        self::assertSame($user, self::json($this->client->getResponse()));
    }

    public function testLoginTrimsTheUsername(): void
    {
        $user = $this->register($this->newClient());

        $response = $this->send('POST', '/api/auth/login', ['username' => " {$user['username']} ", 'password' => self::PASSWORD]);

        self::assertSame(200, $response->getStatusCode());
    }

    /**
     * @return iterable<string, array{array<string, mixed>|string}>
     */
    public static function invalidCredentials(): iterable
    {
        yield 'wrong password' => [['password' => 'wrong-password']];
        yield 'unknown username' => [['username' => 'unknown-'.bin2hex(random_bytes(6))]];
        yield 'non-string password' => [['password' => 12345678]];
        yield 'non-string username' => [['username' => ['x']]];
        yield 'password over 72 bytes' => [['password' => str_repeat('a', 73)]];
        yield 'password with NUL' => [['password' => "example-password\0"]];
        yield 'invalid JSON' => ['{'];
    }

    /**
     * @param array<string, mixed>|string $override
     */
    #[\PHPUnit\Framework\Attributes\DataProvider('invalidCredentials')]
    public function testInvalidCredentialsAreRejectedUniformly(array|string $override): void
    {
        $user = $this->register($this->newClient());
        $body = \is_array($override)
            ? array_replace(['username' => $user['username'], 'password' => self::PASSWORD], $override)
            : $override;

        $response = $this->send('POST', '/api/auth/login', $body);

        self::assertError($response, 401, 'invalid_credentials');
        self::assertSame(['code' => 'invalid_credentials', 'message' => 'Invalid username or password.'], self::json($response));
        $this->client->request('GET', '/api/auth/me');
        self::assertSame(401, $this->client->getResponse()->getStatusCode());
    }

    public function testLogoutInvalidatesTheSession(): void
    {
        $this->register();
        $before = $this->sessionCookie();

        $response = $this->send('POST', '/api/auth/logout');

        self::assertSame(204, $response->getStatusCode());
        self::assertSame('', $response->getContent());
        self::assertNotSame($before, $this->sessionCookie());
        $this->client->request('GET', '/api/auth/me');
        self::assertError($this->client->getResponse(), 401, 'unauthenticated');
        $this->client->request('GET', '/api/todos');
        self::assertError($this->client->getResponse(), 401, 'unauthenticated');
    }

    public function testLogoutSucceedsWithoutASignedInUser(): void
    {
        self::assertSame(204, $this->send('POST', '/api/auth/logout')->getStatusCode());
    }

    public function testUsernamesAreUniqueRegardlessOfCase(): void
    {
        $username = 'Case-'.bin2hex(random_bytes(6));
        $user = $this->register($this->newClient(), $username);

        $response = $this->send('POST', '/api/auth/register', [
            'username' => strtolower($username),
            'password' => self::PASSWORD,
        ]);
        self::assertError($response, 409, 'username_taken');

        $login = $this->send('POST', '/api/auth/login', ['username' => strtoupper($username), 'password' => self::PASSWORD]);
        self::assertSame(200, $login->getStatusCode());
        self::assertSame($user, self::json($login), 'login returns the stored spelling');
    }

    public function testCsrfAndMeDoNotOpenADatabaseConnection(): void
    {
        $original = getenv('DATABASE_DSN');
        self::assertIsString($original);
        $unreachable = 'pgsql:host=unreachable.invalid;dbname=zentask_test;connect_timeout=1';
        $this->setDsn($unreachable);
        try {
            $this->csrf();
            $this->client->request('GET', '/api/auth/me');
            self::assertError($this->client->getResponse(), 401, 'unauthenticated');
            self::assertSame(204, $this->send('POST', '/api/auth/logout')->getStatusCode());

            // Control: an action that does need the database fails with this DSN.
            $login = $this->send('POST', '/api/auth/login', ['username' => 'nobody', 'password' => self::PASSWORD]);
            self::assertError($login, 500, 'internal_error');
        } finally {
            $this->setDsn($original);
        }
    }

    private function setDsn(string $dsn): void
    {
        // The kernel reboots before each request, so the next container reads the new value.
        $_ENV['DATABASE_DSN'] = $_SERVER['DATABASE_DSN'] = $dsn;
        putenv('DATABASE_DSN='.$dsn);
    }
}
