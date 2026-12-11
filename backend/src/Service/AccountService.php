<?php

declare(strict_types=1);

namespace App\Service;

use App\Dto\LoginRequest;
use App\Dto\RegisterRequest;
use App\Http\ApiException;
use App\Repository\UserRepository;
use App\Security\AuthenticatedUser;
use App\Security\AuthThrottle;
use Symfony\Component\PasswordHasher\Hasher\NativePasswordHasher;

final class AccountService
{
    /** A bcrypt hash verified for unknown usernames so they take comparable time. */
    private const string DUMMY_HASH = '$2y$13$KbNWmImyyfZqJtpGqeCQxOSJn7.yrvebOCIjWp0nfLFbqqwL1bFEW';

    public function __construct(
        private readonly UserRepository $users,
        private readonly NativePasswordHasher $hasher,
        private readonly AuthThrottle $throttle,
    ) {
    }

    /**
     * Usernames are unique regardless of case (see migrations/003).
     *
     * @throws ApiException 429 too_many_attempts or 409 username_taken
     */
    public function register(RegisterRequest $request, ?string $clientIp): AuthenticatedUser
    {
        $this->throttle->consumeRegistration($clientIp);
        try {
            return $this->users->insert($request->username, $this->hasher->hash($request->password));
        } catch (\PDOException $error) {
            if ($error->getCode() !== '23505') {
                throw $error;
            }

            throw ApiException::usernameTaken($error);
        }
    }

    /**
     * Counts the attempt against the rate limits before verifying the password. The username is
     * matched case-insensitively; the stored spelling is returned.
     *
     * @throws ApiException 429 too_many_attempts or 401 invalid_credentials
     */
    public function authenticate(LoginRequest $request, ?string $clientIp): AuthenticatedUser
    {
        $this->throttle->consumeLogin($request->username, $clientIp);
        if ($request->password === null) {
            throw ApiException::invalidCredentials();
        }

        $account = $this->users->findCredentials($request->username);
        $valid = $this->hasher->verify($account['passwordHash'] ?? self::DUMMY_HASH, $request->password);
        if (!$valid || $account === null) {
            throw ApiException::invalidCredentials();
        }

        $this->throttle->resetLogin($request->username, $clientIp);

        return $account['user'];
    }
}
