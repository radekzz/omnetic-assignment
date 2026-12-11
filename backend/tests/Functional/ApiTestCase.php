<?php

declare(strict_types=1);

namespace App\Tests\Functional;

use App\Database;
use App\Tests\RestoresExceptionHandler;
use PDO;
use Symfony\Bundle\FrameworkBundle\KernelBrowser;
use Symfony\Bundle\FrameworkBundle\Test\WebTestCase;
use Symfony\Component\HttpFoundation\Response;

/**
 * Functional tests through the HTTP kernel against the real PostgreSQL test database.
 */
abstract class ApiTestCase extends WebTestCase
{
    use RestoresExceptionHandler;

    protected const string PASSWORD = 'example-password';

    protected KernelBrowser $client;

    private ?PDO $db = null;

    protected function setUp(): void
    {
        $this->client = static::createClient();
        $this->client->setServerParameter('REMOTE_ADDR', self::randomIp());
    }

    /**
     * Every test browser gets its own client IP so the per-IP rate limit only sees its own requests.
     */
    protected static function randomIp(): string
    {
        return '10.'.random_int(0, 255).'.'.random_int(0, 255).'.'.random_int(1, 254);
    }

    protected static function uniqueUsername(string $prefix = 'user'): string
    {
        return $prefix.'-'.bin2hex(random_bytes(6));
    }

    /**
     * A separate connection for arranging and asserting database state.
     */
    protected function db(): PDO
    {
        return $this->db ??= Database::connect();
    }

    protected function csrf(?KernelBrowser $client = null): string
    {
        $client ??= $this->client;
        $client->request('GET', '/api/auth/csrf');
        $response = $client->getResponse();
        self::assertSame(200, $response->getStatusCode());
        self::assertNoStore($response);
        $token = self::json($response)['token'] ?? null;
        self::assertIsString($token);
        self::assertMatchesRegularExpression('/\A[0-9a-f]{64}\z/', $token);

        return $token;
    }

    /**
     * Sends a request. A null token sends no X-CSRF-Token header; `true` fetches a fresh valid token.
     *
     * @param array<array-key, mixed>|string|null $body arrays are JSON-encoded, strings sent verbatim
     */
    protected function send(
        string $method,
        string $uri,
        array|string|null $body = null,
        string|bool|null $token = true,
        ?KernelBrowser $client = null,
    ): Response {
        $client ??= $this->client;
        if ($token === true) {
            $token = $this->csrf($client);
        }
        $server = ['CONTENT_TYPE' => 'application/json', 'HTTP_ACCEPT' => 'application/json'];
        if (\is_string($token)) {
            $server['HTTP_X_CSRF_TOKEN'] = $token;
        }
        $content = \is_array($body) ? json_encode($body, \JSON_THROW_ON_ERROR) : $body;
        $client->request($method, $uri, server: $server, content: $content);

        return $client->getResponse();
    }

    protected static function assertNoStore(Response $response): void
    {
        // Symfony's session listener adds private, max-age=0 and must-revalidate next to no-store.
        self::assertContains('no-store', array_map('trim', explode(',', (string) $response->headers->get('Cache-Control'))));
    }

    /**
     * @return array<array-key, mixed>
     */
    protected static function json(Response $response): array
    {
        $data = json_decode((string) $response->getContent(), true, 512, \JSON_THROW_ON_ERROR);
        self::assertIsArray($data);

        return $data;
    }

    protected static function assertError(Response $response, int $status, string $code): void
    {
        self::assertSame($status, $response->getStatusCode(), (string) $response->getContent());
        self::assertSame('application/json', $response->headers->get('Content-Type'));
        self::assertSame('nosniff', $response->headers->get('X-Content-Type-Options'));
        $body = self::json($response);
        self::assertSame($code, $body['code'] ?? null);
        self::assertIsString($body['message'] ?? null);
    }

    /**
     * @param array<array-key, string> $fields expected per-field messages (subset)
     */
    protected static function assertValidationError(Response $response, array $fields): void
    {
        self::assertError($response, 422, 'validation_failed');
        $body = self::json($response);
        self::assertSame('Check the highlighted fields.', $body['message']);
        self::assertIsArray($body['errors'] ?? null);
        foreach ($fields as $field => $message) {
            self::assertSame($message, $body['errors'][$field] ?? null, "errors.$field");
        }
    }

    /**
     * Registers and signs in a new account on the given client.
     *
     * @return array{id: string, username: string}
     */
    protected function register(?KernelBrowser $client = null, ?string $username = null): array
    {
        $username ??= self::uniqueUsername();
        $response = $this->send('POST', '/api/auth/register', [
            'username' => $username,
            'password' => self::PASSWORD,
        ], client: $client);
        self::assertSame(201, $response->getStatusCode(), (string) $response->getContent());
        $user = self::json($response);
        self::assertIsString($user['id'] ?? null);
        self::assertSame($username, $user['username'] ?? null);

        return ['id' => $user['id'], 'username' => $username];
    }

    /**
     * @return array{id: string, key: string, title: string, description: string, completed: bool}
     */
    protected function createTodo(string $title, string $description = '', ?KernelBrowser $client = null): array
    {
        $response = $this->send('POST', '/api/todos', ['title' => $title, 'description' => $description], client: $client);
        self::assertSame(201, $response->getStatusCode(), (string) $response->getContent());
        $todo = self::json($response);
        self::assertIsString($todo['id'] ?? null);
        self::assertIsString($todo['key'] ?? null);
        self::assertIsString($todo['title'] ?? null);
        self::assertIsString($todo['description'] ?? null);
        self::assertIsBool($todo['completed'] ?? null);

        return [
            'id' => $todo['id'],
            'key' => $todo['key'],
            'title' => $todo['title'],
            'description' => $todo['description'],
            'completed' => $todo['completed'],
        ];
    }

    protected function sessionCookie(?KernelBrowser $client = null): ?string
    {
        // The test session storage (mock_file) names its cookie MOCKSESSID instead of zentask_session.
        return ($client ?? $this->client)->getCookieJar()->get('MOCKSESSID')?->getValue();
    }

    protected function counter(string $userId): int
    {
        $statement = $this->db()->prepare('SELECT last_todo_number FROM users WHERE id = ?');
        $statement->execute([$userId]);

        return (int) $statement->fetchColumn();
    }

    /**
     * @return list<array<string, mixed>>
     */
    protected function todoRows(string $userId): array
    {
        $statement = $this->db()->prepare(
            'SELECT todo_key, number, title, description, completed FROM todos WHERE user_id = ? ORDER BY number'
        );
        $statement->execute([$userId]);

        /** @var list<array<string, mixed>> */
        return $statement->fetchAll(PDO::FETCH_ASSOC);
    }

    /**
     * A second browser on the same kernel with its own cookie jar (another user or anonymous visitor).
     */
    protected function newClient(): KernelBrowser
    {
        $client = new KernelBrowser($this->client->getKernel());
        $client->setServerParameter('REMOTE_ADDR', self::randomIp());

        return $client;
    }
}
