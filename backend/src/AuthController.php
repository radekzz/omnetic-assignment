<?php

declare(strict_types=1);

namespace App;

use PDOException;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\PasswordHasher\Hasher\NativePasswordHasher;
use Symfony\Component\Routing\Attribute\Route;

final class AuthController
{
    #[Route('/api/auth/csrf', methods: ['GET'])]
    public function csrf(Request $request): JsonResponse
    {
        $session = $request->getSession();
        $token = $session->get('csrf');
        if ($token === null) {
            $token = bin2hex(random_bytes(32));
            $session->set('csrf', $token);
        }

        return new JsonResponse(['token' => $token], headers: ['Cache-Control' => 'no-store']);
    }

    #[Route('/api/auth/me', methods: ['GET'])]
    public function me(Request $request): JsonResponse
    {
        $user = $request->getSession()->get('user');

        return new JsonResponse(
            $user ?? ['message' => 'Sign in to continue.'],
            $user === null ? 401 : 200,
            ['Cache-Control' => 'no-store'],
        );
    }

    #[Route('/api/auth/register', methods: ['POST'])]
    public function register(Request $request): JsonResponse
    {
        $session = $request->getSession();
        $token = $session->get('csrf');
        if (!is_string($token) || !hash_equals($token, $request->headers->get('X-CSRF-Token', ''))) {
            return new JsonResponse(['message' => 'Your form expired. Please try again.'], 403);
        }

        $data = json_decode($request->getContent(), true);
        $username = $data['username'] ?? null;
        $password = $data['password'] ?? null;
        $username = is_string($username) ? trim($username) : '';
        $errors = [];
        if (!preg_match('/\A[a-zA-Z0-9_.-]{1,40}\z/', $username)) {
            $errors['username'] = 'Use 1–40 letters, numbers, dots, underscores or hyphens.';
        }
        if (!is_string($password) || strlen($password) < 8 || strlen($password) > 72 || str_contains($password, "\0")) {
            $errors['password'] = 'Use a password between 8 and 72 bytes.';
        }
        if ($errors !== []) {
            return new JsonResponse(['message' => 'Check the highlighted fields.', 'errors' => $errors], 422);
        }

        $database = Database::connect();
        $insert = $database->prepare(
            'INSERT INTO users (id, username, password_hash) VALUES (gen_random_uuid(), ?, ?) RETURNING id'
        );
        try {
            $insert->execute([$username, (new NativePasswordHasher())->hash($password)]);
        } catch (PDOException $error) {
            if ($error->getCode() !== '23505') {
                throw $error;
            }

            return new JsonResponse([
                'message' => 'This username is already taken.',
                'errors' => ['username' => 'This username is already taken.'],
            ], 409);
        }

        $user = ['id' => $insert->fetchColumn(), 'username' => $username];
        $session->migrate(true);
        $session->remove('csrf');
        $session->set('user', $user);

        return new JsonResponse($user, 201);
    }
}
