<?php

declare(strict_types=1);

namespace App\Security;

use Symfony\Component\HttpFoundation\Session\SessionInterface;

final class CsrfTokenManager
{
    private const string KEY = 'csrf';

    public function getToken(SessionInterface $session): string
    {
        $token = $session->get(self::KEY);
        if (!\is_string($token)) {
            $token = bin2hex(random_bytes(32));
            $session->set(self::KEY, $token);
        }

        return $token;
    }

    public function isValid(SessionInterface $session, ?string $submitted): bool
    {
        $token = $session->get(self::KEY);

        return \is_string($token) && \is_string($submitted) && hash_equals($token, $submitted);
    }

    public function remove(SessionInterface $session): void
    {
        $session->remove(self::KEY);
    }
}
