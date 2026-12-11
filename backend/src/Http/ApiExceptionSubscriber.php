<?php

declare(strict_types=1);

namespace App\Http;

use Symfony\Component\EventDispatcher\EventSubscriberInterface;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpKernel\Event\ExceptionEvent;
use Symfony\Component\HttpKernel\Exception\HttpExceptionInterface;
use Symfony\Component\HttpKernel\KernelEvents;

/**
 * Renders every API failure as JSON. Expected failures keep their code and message; anything else
 * becomes a generic 500 so no exception details leak to the client.
 */
final class ApiExceptionSubscriber implements EventSubscriberInterface
{
    public static function getSubscribedEvents(): array
    {
        return [KernelEvents::EXCEPTION => [
            // Expected API failures are rendered before Symfony's ErrorListener logs them (priority 0).
            ['renderApiException', 16],
            // Anything else is logged first, then rendered before the default error page (-128).
            ['renderUnexpected', -64],
        ]];
    }

    public function renderApiException(ExceptionEvent $event): void
    {
        $exception = $event->getThrowable();
        if (!$exception instanceof ApiException) {
            return;
        }

        $body = ['code' => $exception->errorCode, 'message' => $exception->getMessage()];
        if ($exception->errors !== null) {
            // Force an object so numeric field names never turn the map into a JSON list.
            $body['errors'] = (object) $exception->errors;
        }
        $event->setResponse(new JsonResponse($body, $exception->status, $exception->headers));
    }

    public function renderUnexpected(ExceptionEvent $event): void
    {
        $exception = $event->getThrowable();

        if ($exception instanceof HttpExceptionInterface) {
            // Framework HTTP errors (unknown route, wrong method, ...) keep their status and headers
            // such as Allow. Outside /api Symfony renders its default error page.
            if (!str_starts_with($event->getRequest()->getPathInfo(), '/api/')) {
                return;
            }
            [$code, $message] = self::describe($exception->getStatusCode());
            $event->setResponse(new JsonResponse(
                ['code' => $code, 'message' => $message],
                $exception->getStatusCode(),
                $exception->getHeaders(),
            ));

            return;
        }

        $event->setResponse(new JsonResponse(
            ['code' => 'internal_error', 'message' => 'Something went wrong. Please try again.'],
            500,
        ));
    }

    /**
     * @return array{string, string}
     */
    private static function describe(int $status): array
    {
        return match (true) {
            $status === 404 => ['not_found', 'Not found.'],
            $status === 405 => ['method_not_allowed', 'Method not allowed.'],
            $status === 429 => ['too_many_attempts', 'Too many attempts. Try again later.'],
            $status >= 500 => ['internal_error', 'Something went wrong. Please try again.'],
            // Remaining client errors (e.g. a malformed request rejected by the framework).
            default => ['bad_request', 'The request could not be processed.'],
        };
    }
}
