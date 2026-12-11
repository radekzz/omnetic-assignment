<?php

declare(strict_types=1);

namespace App\Repository;

use App\Model\Todo;
use PDO;

/**
 * Task queries. Every query is scoped to the owning user.
 */
final class TodoRepository
{
    private const string COLUMNS = 'id, todo_key AS key, title, description, completed';

    public function __construct(private readonly PDO $database)
    {
    }

    /**
     * @return list<Todo>
     */
    public function findAllForUser(string $userId): array
    {
        $statement = $this->database->prepare(
            'SELECT '.self::COLUMNS.' FROM todos WHERE user_id = ? ORDER BY number'
        );
        $statement->execute([$userId]);

        $todos = [];
        foreach ($statement->fetchAll(PDO::FETCH_ASSOC) as $row) {
            $todos[] = $this->hydrate($row) ?? throw new \UnexpectedValueException('Unexpected task row.');
        }

        return $todos;
    }

    public function findForUser(string $id, string $userId): ?Todo
    {
        $statement = $this->database->prepare(
            'SELECT '.self::COLUMNS.' FROM todos WHERE id = ? AND user_id = ?'
        );
        $statement->execute([$id, $userId]);

        return $this->hydrate($statement->fetch(PDO::FETCH_ASSOC));
    }

    public function insert(string $userId, string $key, int $number, string $title, string $description): Todo
    {
        $statement = $this->database->prepare(
            'INSERT INTO todos (user_id, todo_key, number, title, description) VALUES (?, ?, ?, ?, ?)
             RETURNING '.self::COLUMNS
        );
        $statement->execute([$userId, $key, $number, $title, $description]);

        return $this->hydrate($statement->fetch(PDO::FETCH_ASSOC))
            ?? throw new \UnexpectedValueException('The inserted task was not returned.');
    }

    /**
     * Applies the non-null values. Returns null when the user owns no such task.
     */
    public function updateForUser(
        string $id,
        string $userId,
        ?string $title,
        ?string $description,
        ?bool $completed,
    ): ?Todo {
        $statement = $this->database->prepare(
            'UPDATE todos SET title = COALESCE(?, title), description = COALESCE(?, description),
             completed = COALESCE(?, completed)
             WHERE id = ? AND user_id = ? RETURNING '.self::COLUMNS
        );
        $statement->execute([
            $title,
            $description,
            $completed === null ? null : ($completed ? 'true' : 'false'),
            $id,
            $userId,
        ]);

        return $this->hydrate($statement->fetch(PDO::FETCH_ASSOC));
    }

    public function deleteForUser(string $id, string $userId): bool
    {
        $statement = $this->database->prepare('DELETE FROM todos WHERE id = ? AND user_id = ?');
        $statement->execute([$id, $userId]);

        return $statement->rowCount() > 0;
    }

    private function hydrate(mixed $row): ?Todo
    {
        return \is_array($row) ? Todo::fromRow($row) : null;
    }
}
