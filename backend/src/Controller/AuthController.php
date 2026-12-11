<?php

declare(strict_types=1);

namespace App\Controller;

use App\Dto\LoginRequest;
use App\Dto\RegisterRequest;
use App\Http\JsonBody;
use App\Security\AuthenticatedUser;
use App\Security\CsrfTokenManager;
use App\Security\SessionAuth;
use App\Service\AccountService;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\Routing\Attribute\Route;

/**
 * CSRF is enforced for the POST routes by App\Security\CsrfSubscriber.
 *
 * AccountService (and with it the database connection) is injected into the actions that need it,
 * so /csrf, /me and /logout never open a database connection.
 */
final class AuthController
{
    private const array NO_STORE = ['Cache-Control' => 'no-store'];

    public function __construct(
        private readonly SessionAuth $auth,
        private readonly CsrfTokenManager $csrf,
    ) {
    }

    #[Route('/api/auth/csrf', methods: ['GET'])]
    public function csrf(Request $request): JsonResponse
    {
        return new JsonResponse(['token' => $this->csrf->getToken($request->getSession())], headers: self::NO_STORE);
    }

    #[Route('/api/auth/me', methods: ['GET'])]
    public function me(AuthenticatedUser $user): JsonResponse
    {
        return new JsonResponse($user, headers: self::NO_STORE);
    }

    #[Route('/api/auth/register', methods: ['POST'])]
    public function register(Request $request, AccountService $accounts): JsonResponse
    {
        $user = $accounts->register(RegisterRequest::fromPayload(JsonBody::decode($request)), $request->getClientIp());
        $this->auth->signIn($request, $user);

        return new JsonResponse($user, 201);
    }

    #[Route('/api/auth/login', methods: ['POST'])]
    public function login(Request $request, AccountService $accounts): JsonResponse
    {
        // A body that is not a JSON object fails like wrong credentials.
        $credentials = LoginRequest::fromPayload(JsonBody::tryDecode($request) ?? []);
        $user = $accounts->authenticate($credentials, $request->getClientIp());
        $this->auth->signIn($request, $user);

        return new JsonResponse($user);
    }

    #[Route('/api/auth/logout', methods: ['POST'])]
    public function logout(Request $request): JsonResponse
    {
        $this->auth->signOut($request);

        return new JsonResponse(null, 204);
    }
}
