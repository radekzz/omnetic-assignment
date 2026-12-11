<?php

declare(strict_types=1);

namespace App\Service;

use App\Dto\CreateTodoRequest;
use App\Dto\UpdateTodoRequest;
use App\Http\ApiException;
use App\Model\Todo;
use App\Repository\TodoRepository;
use App\Repository\UserRepository;
use PDO;

final class TodoService
{
    private const string UUID_PATTERN = '/\A[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\z/i';

    public function __construct(
        private readonly PDO $database,
        private readonly TodoRepository $todos,
        private readonly UserRepository $users,
        private readonly TodoKeyFormat $keyFormat,
    ) {
    }

    /**
     * @return list<Todo>
     */
    public function list(string $userId): array
    {
        return $this->todos->findAllForUser($userId);
    }

    /**
     * @throws ApiException 404 not_found for malformed, foreign and missing ids
     */
    public function get(string $userId, string $id): Todo
    {
        return ($this->isUuid($id) ? $this->todos->findForUser($id, $userId) : null)
            ?? throw ApiException::todoNotFound();
    }

    /**
     * Allocates the owner's next key and inserts the task in one transaction (ADR 0001).
     * The user row lock serialises concurrent creation by the same owner; a failure rolls back
     * the counter together with the insert.
     *
     * @throws ApiException 409 key_range_exhausted
     */
    public function create(string $userId, CreateTodoRequest $request): Todo
    {
        $this->database->beginTransaction();
        try {
            $last = $this->users->lockLastTodoNumber($userId)
                ?? throw new \UnexpectedValueException('The task owner does not exist.');
            $number = $last + 1;
            if (!$this->keyFormat->fits($number)) {
                throw ApiException::keyRangeExhausted();
            }

            $this->users->updateLastTodoNumber($userId, $number);
            $todo = $this->todos->insert(
                $userId,
                $this->keyFormat->format($number),
                $number,
                $request->title,
                $request->description,
            );
            $this->database->commit();

            return $todo;
        } catch (\Throwable $error) {
            // Guarded so a failed rollback (e.g. a dropped connection) cannot mask the original error.
            if ($this->database->inTransaction()) {
                $this->database->rollBack();
            }
            throw $error;
        }
    }

    /**
     * @throws ApiException 404 not_found
     */
    public function update(string $userId, string $id, UpdateTodoRequest $request): Todo
    {
        $todo = $this->isUuid($id)
            ? $this->todos->updateForUser($id, $userId, $request->title, $request->description, $request->completed)
            : null;

        return $todo ?? throw ApiException::todoNotFound();
    }

    /**
     * @throws ApiException 404 not_found
     */
    public function delete(string $userId, string $id): void
    {
        if (!$this->isUuid($id) || !$this->todos->deleteForUser($id, $userId)) {
            throw ApiException::todoNotFound();
        }
    }

    private function isUuid(string $id): bool
    {
        return preg_match(self::UUID_PATTERN, $id) === 1;
    }
}
