<?php

declare(strict_types=1);

namespace App\Dto;

/**
 * Sign-in credentials. Malformed values never raise validation errors: they fail like wrong
 * credentials, so the response does not reveal which part was wrong.
 */
final readonly class LoginRequest
{
    /**
     * @param string      $username trimmed username, '' when the value was not a string
     * @param string|null $password null when not a usable password (non-string, > 72 bytes or NUL)
     */
    public function __construct(public string $username, public ?string $password)
    {
    }

    /**
     * Unknown properties are ignored.
     *
     * @param array<string, mixed> $data
     */
    public static function fromPayload(array $data): self
    {
        $username = $data['username'] ?? null;
        $password = $data['password'] ?? null;
        $usable = \is_string($username) && \is_string($password)
            && \strlen($password) <= 72 && !str_contains($password, "\0");

        return new self(
            \is_string($username) ? trim($username) : '',
            $usable ? $password : null,
        );
    }
}
