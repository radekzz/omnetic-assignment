<?php

declare(strict_types=1);

namespace App\Security;

use App\Http\ApiException;
use Symfony\Component\EventDispatcher\EventSubscriberInterface;
use Symfony\Component\HttpKernel\Event\RequestEvent;
use Symfony\Component\HttpKernel\KernelEvents;

/**
 * Requires the session CSRF token on every state-changing API request, before authentication and
 * before any controller runs, so no endpoint can forget the check.
 */
final class CsrfSubscriber implements EventSubscriberInterface
{
    private const array UNSAFE_METHODS = ['POST', 'PUT', 'PATCH', 'DELETE'];

    public function __construct(private readonly CsrfTokenManager $tokens)
    {
    }

    public static function getSubscribedEvents(): array
    {
        // After the session (128) and router (32) listeners.
        return [KernelEvents::REQUEST => ['onKernelRequest', 16]];
    }

    public function onKernelRequest(RequestEvent $event): void
    {
        $request = $event->getRequest();
        if (!$event->isMainRequest()
            || !\in_array($request->getMethod(), self::UNSAFE_METHODS, true)
            || !str_starts_with($request->getPathInfo(), '/api/')) {
            return;
        }

        if (!$this->tokens->isValid($request->getSession(), $request->headers->get('X-CSRF-Token'))) {
            throw ApiException::csrfInvalid();
        }
    }
}
