<?php

declare(strict_types=1);

namespace App\Tests\Functional;

use Symfony\Component\HttpFoundation\Response;

final class LoginRateLimitTest extends ApiTestCase
{
    private static function limit(): int
    {
        $limit = getenv('LOGIN_RATE_LIMIT');

        return \is_string($limit) && $limit !== '' ? (int) $limit : 5;
    }

    private function attempt(string $username, string $password): Response
    {
        return $this->send('POST', '/api/auth/login', ['username' => $username, 'password' => $password]);
    }

    public function testTooManyAttemptsAreRejectedWithRetryAfter(): void
    {
        $user = $this->register($this->newClient());

        for ($i = 1; $i <= self::limit(); ++$i) {
            self::assertError($this->attempt($user['username'], 'wrong-password'), 401, 'invalid_credentials');
        }

        $blocked = $this->attempt($user['username'], 'wrong-password');
        self::assertError($blocked, 429, 'too_many_attempts');
        self::assertSame(
            ['code' => 'too_many_attempts', 'message' => 'Too many attempts. Try again later.'],
            self::json($blocked),
        );
        $retryAfter = $blocked->headers->get('Retry-After');
        self::assertIsString($retryAfter);
        self::assertMatchesRegularExpression('/\A\d+\z/', $retryAfter);
        self::assertGreaterThan(0, (int) $retryAfter);
        // Rounded up, so it can exceed the 15-minute window by the sub-second remainder.
        self::assertLessThanOrEqual(15 * 60 + 1, (int) $retryAfter);

        // The attempt is counted before the password is checked, so the right password is blocked too.
        self::assertError($this->attempt($user['username'], self::PASSWORD), 429, 'too_many_attempts');
        // The limit key is the lowercased, trimmed username.
        self::assertError($this->attempt(' '.strtoupper($user['username']).' ', 'wrong-password'), 429, 'too_many_attempts');
        $this->client->request('GET', '/api/auth/me');
        self::assertSame(401, $this->client->getResponse()->getStatusCode());
    }

    public function testSuccessfulLoginResetsTheLimit(): void
    {
        $user = $this->register($this->newClient());

        for ($i = 1; $i < self::limit(); ++$i) {
            self::assertError($this->attempt($user['username'], 'wrong-password'), 401, 'invalid_credentials');
        }
        self::assertSame(200, $this->attempt($user['username'], self::PASSWORD)->getStatusCode());
        self::assertSame(204, $this->send('POST', '/api/auth/logout')->getStatusCode());

        for ($i = 1; $i <= self::limit(); ++$i) {
            self::assertError($this->attempt($user['username'], 'wrong-password'), 401, 'invalid_credentials');
        }
        self::assertError($this->attempt($user['username'], 'wrong-password'), 429, 'too_many_attempts');
    }

    public function testOtherUsernamesAreNotAffected(): void
    {
        $blocked = $this->register($this->newClient());
        $other = $this->register($this->newClient());

        for ($i = 0; $i <= self::limit(); ++$i) {
            $this->attempt($blocked['username'], 'wrong-password');
        }
        self::assertError($this->attempt($blocked['username'], 'wrong-password'), 429, 'too_many_attempts');

        self::assertError($this->attempt($other['username'], 'wrong-password'), 401, 'invalid_credentials');
        self::assertSame(200, $this->attempt($other['username'], self::PASSWORD)->getStatusCode());
    }

    private static function ipLimit(): int
    {
        $limit = getenv('AUTH_IP_RATE_LIMIT');

        return \is_string($limit) && $limit !== '' ? (int) $limit : 100;
    }

    public function testPerIpLimitStopsPasswordSprayingAcrossUsernames(): void
    {
        for ($i = 1; $i <= self::ipLimit(); ++$i) {
            self::assertError($this->attempt(self::uniqueUsername('spray'), 'wrong-password'), 401, 'invalid_credentials');
        }

        $blocked = $this->attempt(self::uniqueUsername('spray'), 'wrong-password');
        self::assertError($blocked, 429, 'too_many_attempts');
        self::assertMatchesRegularExpression('/\A\d+\z/', (string) $blocked->headers->get('Retry-After'));

        // The same IP cannot register either; another IP is unaffected.
        $username = self::uniqueUsername();
        self::assertError(
            $this->send('POST', '/api/auth/register', ['username' => $username, 'password' => self::PASSWORD]),
            429,
            'too_many_attempts',
        );
        $user = $this->register($this->newClient());
        $other = $this->newClient();
        self::assertSame(
            200,
            $this->send('POST', '/api/auth/login', ['username' => $user['username'], 'password' => self::PASSWORD], client: $other)->getStatusCode(),
        );
    }

    public function testRegistrationIsLimitedPerIp(): void
    {
        for ($i = 1; $i <= self::ipLimit(); ++$i) {
            $this->register();
        }

        $username = self::uniqueUsername();
        $blocked = $this->send('POST', '/api/auth/register', ['username' => $username, 'password' => self::PASSWORD]);

        self::assertError($blocked, 429, 'too_many_attempts');
        self::assertSame(['code' => 'too_many_attempts', 'message' => 'Too many attempts. Try again later.'], self::json($blocked));
        self::assertMatchesRegularExpression('/\A\d+\z/', (string) $blocked->headers->get('Retry-After'));
        $exists = $this->db()->prepare('SELECT count(*) FROM users WHERE username = ?');
        $exists->execute([$username]);
        self::assertSame(0, $exists->fetchColumn());
    }

    public function testForwardedForIsIgnoredWithoutTrustedProxies(): void
    {
        for ($i = 1; $i <= self::ipLimit(); ++$i) {
            $this->client->setServerParameter('HTTP_X_FORWARDED_FOR', self::randomIp());
            self::assertError($this->attempt(self::uniqueUsername('xff'), 'wrong-password'), 401, 'invalid_credentials');
        }

        // A spoofed X-Forwarded-For does not give the client a fresh IP budget.
        $this->client->setServerParameter('HTTP_X_FORWARDED_FOR', self::randomIp());
        self::assertError($this->attempt(self::uniqueUsername('xff'), 'wrong-password'), 429, 'too_many_attempts');
    }
}
