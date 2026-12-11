<?php

declare(strict_types=1);

namespace App\Http;

/**
 * An expected API failure rendered as the `Error` or `ValidationError` schema by ApiExceptionSubscriber.
 */
final class ApiException extends \RuntimeException
{
    public const string VALIDATION_MESSAGE = 'Check the highlighted fields.';

    /**
     * @param array<string, string>|null $errors  per-field messages, rendered only for validation-style errors
     * @param array<string, string>      $headers extra response headers
     */
    public function __construct(
        public readonly int $status,
        public readonly string $errorCode,
        string $message,
        public readonly ?array $errors = null,
        public readonly array $headers = [],
        ?\Throwable $previous = null,
    ) {
        parent::__construct($message, 0, $previous);
    }

    public static function unauthenticated(): self
    {
        return new self(401, 'unauthenticated', 'Sign in to continue.');
    }

    public static function invalidCredentials(): self
    {
        return new self(401, 'invalid_credentials', 'Invalid username or password.');
    }

    public static function csrfInvalid(): self
    {
        return new self(403, 'csrf_invalid', 'Your form expired. Please try again.');
    }

    public static function todoNotFound(): self
    {
        return new self(404, 'not_found', 'Task not found.');
    }

    public static function usernameTaken(?\Throwable $previous = null): self
    {
        $message = 'This username is already taken.';

        return new self(409, 'username_taken', $message, ['username' => $message], previous: $previous);
    }

    public static function keyRangeExhausted(): self
    {
        return new self(409, 'key_range_exhausted', 'Task key range exhausted.');
    }

    /**
     * @param array<string, string> $errors
     */
    public static function validation(array $errors): self
    {
        return new self(422, 'validation_failed', self::VALIDATION_MESSAGE, $errors);
    }

    public static function tooManyAttempts(int $retryAfter): self
    {
        return new self(
            429,
            'too_many_attempts',
            'Too many attempts. Try again later.',
            headers: ['Retry-After' => (string) max(0, $retryAfter)],
        );
    }
}
