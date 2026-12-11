<?php

declare(strict_types=1);

namespace App\Security;

use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpKernel\Controller\ValueResolverInterface;
use Symfony\Component\HttpKernel\ControllerMetadata\ArgumentMetadata;

/**
 * Supplies `AuthenticatedUser $user` controller arguments and rejects anonymous requests with 401.
 */
final class AuthenticatedUserResolver implements ValueResolverInterface
{
    public function __construct(private readonly SessionAuth $auth)
    {
    }

    /**
     * @return iterable<AuthenticatedUser>
     */
    public function resolve(Request $request, ArgumentMetadata $argument): iterable
    {
        if ($argument->getType() !== AuthenticatedUser::class) {
            return [];
        }

        return [$this->auth->requireUser($request)];
    }
}
