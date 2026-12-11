<?php

declare(strict_types=1);

namespace App\Dto;

use App\Http\ApiException;

final readonly class RegisterRequest
{
    public const string USERNAME_PATTERN = '/\A[A-Za-z0-9_.-]{1,40}\z/';

    public function __construct(public string $username, public string $password)
    {
    }

    /**
     * @param array<string, mixed> $data
     *
     * @throws ApiException 422 validation_failed
     */
    public static function fromPayload(array $data): self
    {
        $errors = [];
        foreach (array_keys($data) as $field) {
            if ($field !== 'username' && $field !== 'password') {
                $errors[$field] = 'Unknown field.';
            }
        }

        $username = $data['username'] ?? null;
        $username = \is_string($username) ? trim($username) : '';
        if (preg_match(self::USERNAME_PATTERN, $username) !== 1) {
            $errors['username'] = 'Use 1–40 letters, numbers, dots, underscores or hyphens.';
        }

        // bcrypt reads at most 72 bytes, so the limit is intentionally in bytes.
        $password = $data['password'] ?? null;
        if (!\is_string($password) || \strlen($password) < 8 || \strlen($password) > 72
            || str_contains($password, "\0")) {
            $errors['password'] = 'Use a password between 8 and 72 bytes.';
        }

        if ($errors !== []) {
            throw ApiException::validation($errors);
        }

        return new self($username, $password);
    }
}
