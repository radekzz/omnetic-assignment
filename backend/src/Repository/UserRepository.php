<?php

declare(strict_types=1);

namespace App\Repository;

use App\Security\AuthenticatedUser;
use PDO;

final class UserRepository
{
    public function __construct(private readonly PDO $database)
    {
    }

    /**
     * @throws \PDOException SQLSTATE 23505 when the username exists
     */
    public function insert(string $username, string $passwordHash): AuthenticatedUser
    {
        $statement = $this->database->prepare(
            'INSERT INTO users (id, username, password_hash) VALUES (gen_random_uuid(), ?, ?) RETURNING id'
        );
        $statement->execute([$username, $passwordHash]);

        return new AuthenticatedUser((string) $statement->fetchColumn(), $username);
    }

    /**
     * @return array{user: AuthenticatedUser, passwordHash: string}|null
     */
    public function findCredentials(string $username): ?array
    {
        $statement = $this->database->prepare('SELECT id, username, password_hash FROM users WHERE lower(username) = lower(?)');
        $statement->execute([$username]);
        $row = $statement->fetch(PDO::FETCH_ASSOC);
        if (!\is_array($row)) {
            return null;
        }
        if (!\is_string($row['id']) || !\is_string($row['username']) || !\is_string($row['password_hash'])) {
            throw new \UnexpectedValueException('Unexpected user row.');
        }

        return [
            'user' => new AuthenticatedUser($row['id'], $row['username']),
            'passwordHash' => $row['password_hash'],
        ];
    }

    /**
     * Locks the user row until the surrounding transaction ends and returns the last issued task number.
     */
    public function lockLastTodoNumber(string $userId): ?int
    {
        $statement = $this->database->prepare('SELECT last_todo_number FROM users WHERE id = ? FOR UPDATE');
        $statement->execute([$userId]);
        $number = $statement->fetchColumn();

        return $number === false ? null : (int) $number;
    }

    public function updateLastTodoNumber(string $userId, int $number): void
    {
        $this->database
            ->prepare('UPDATE users SET last_todo_number = ? WHERE id = ?')
            ->execute([$number, $userId]);
    }
}
