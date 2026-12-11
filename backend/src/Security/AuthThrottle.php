<?php

declare(strict_types=1);

namespace App\Security;

use App\Http\ApiException;
use Symfony\Component\RateLimiter\LimiterInterface;
use Symfony\Component\RateLimiter\RateLimiterFactoryInterface;

/**
 * Rate limits for unauthenticated account endpoints (limiters in config/packages/framework.yaml):
 * - `auth_ip`: all sign-in and registration attempts per client IP, against password spraying
 *   across many usernames and mass registration;
 * - `login`: sign-in attempts per normalised username and client IP, against guessing one password.
 */
final class AuthThrottle
{
    public function __construct(
        private readonly RateLimiterFactoryInterface $authIpLimiter,
        private readonly RateLimiterFactoryInterface $loginLimiter,
    ) {
    }

    /**
     * Counts one sign-in attempt. Call it before the password is verified.
     *
     * @throws ApiException 429 too_many_attempts
     */
    public function consumeLogin(string $username, ?string $clientIp): void
    {
        self::consume($this->authIpLimiter->create(self::ip($clientIp)));
        self::consume($this->loginLimiter->create(self::loginKey($username, $clientIp)));
    }

    /**
     * Counts one registration attempt.
     *
     * @throws ApiException 429 too_many_attempts
     */
    public function consumeRegistration(?string $clientIp): void
    {
        self::consume($this->authIpLimiter->create(self::ip($clientIp)));
    }

    /**
     * Resets the per-username limit after a successful sign-in. The per-IP limit is kept.
     */
    public function resetLogin(string $username, ?string $clientIp): void
    {
        $this->loginLimiter->create(self::loginKey($username, $clientIp))->reset();
    }

    private static function consume(LimiterInterface $limiter): void
    {
        $limit = $limiter->consume();
        if (!$limit->isAccepted()) {
            throw ApiException::tooManyAttempts((int) ceil($limit->getRetryAfter()->format('U.u') - microtime(true)));
        }
    }

    private static function ip(?string $clientIp): string
    {
        return $clientIp ?? '';
    }

    private static function loginKey(string $username, ?string $clientIp): string
    {
        return mb_strtolower(trim($username)).'|'.self::ip($clientIp);
    }
}
