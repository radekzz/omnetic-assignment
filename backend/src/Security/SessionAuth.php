<?php

declare(strict_types=1);

namespace App\Security;

use App\Http\ApiException;
use Symfony\Component\HttpFoundation\Request;

final class SessionAuth
{
    private const string USER = 'user';

    public function __construct(private readonly CsrfTokenManager $csrf)
    {
    }

    /**
     * Rotates the session identifier, discards the anonymous CSRF token, and stores the user.
     */
    public function signIn(Request $request, AuthenticatedUser $user): void
    {
        $session = $request->getSession();
        $session->migrate(true);
        $this->csrf->remove($session);
        $session->set(self::USER, $user->jsonSerialize());
    }

    public function signOut(Request $request): void
    {
        $request->getSession()->invalidate();
    }

    /**
     * @throws ApiException 401 unauthenticated
     */
    public function requireUser(Request $request): AuthenticatedUser
    {
        return AuthenticatedUser::fromSession($request->getSession()->get(self::USER))
            ?? throw ApiException::unauthenticated();
    }
}
