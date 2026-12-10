<?php

declare(strict_types=1);

namespace App;

use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;

final class Csrf
{
    public static function error(Request $request): ?JsonResponse
    {
        $token = $request->getSession()->get('csrf');
        if (!is_string($token) || !hash_equals($token, $request->headers->get('X-CSRF-Token', ''))) {
            return new JsonResponse(['message' => 'Your form expired. Please try again.'], 403);
        }

        return null;
    }
}
