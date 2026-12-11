<?php

declare(strict_types=1);

namespace App\Security;

/**
 * The signed-in account as stored in the session. Controllers receive it as an action argument.
 */
final readonly class AuthenticatedUser implements \JsonSerializable
{
    public function __construct(public string $id, public string $username)
    {
    }

    public static function fromSession(mixed $value): ?self
    {
        if (!\is_array($value) || !\is_string($value['id'] ?? null) || !\is_string($value['username'] ?? null)) {
            return null;
        }

        return new self($value['id'], $value['username']);
    }

    /**
     * @return array{id: string, username: string}
     */
    public function jsonSerialize(): array
    {
        return ['id' => $this->id, 'username' => $this->username];
    }
}
