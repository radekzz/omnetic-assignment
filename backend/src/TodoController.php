<?php

declare(strict_types=1);

namespace App;

use PDO;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\Routing\Attribute\Route;

final class TodoController
{
    #[Route('/api/todos/{id}', methods: ['DELETE'])]
    public function delete(Request $request, string $id): JsonResponse
    {
        $user = $request->getSession()->get('user');
        if ($user === null) {
            return new JsonResponse(['message' => 'Sign in to continue.'], 401);
        }
        if ($error = Csrf::error($request)) {
            return $error;
        }
        if (!$this->validId($id)) {
            return new JsonResponse(['message' => 'Task not found.'], 404);
        }

        $statement = Database::connect()->prepare('DELETE FROM todos WHERE id = ? AND user_id = ?');
        $statement->execute([$id, $user['id']]);

        return $statement->rowCount() === 0
            ? new JsonResponse(['message' => 'Task not found.'], 404)
            : new JsonResponse(null, 204);
    }

    #[Route('/api/todos/{id}', methods: ['PATCH'])]
    public function edit(Request $request, string $id): JsonResponse
    {
        $user = $request->getSession()->get('user');
        if ($user === null) {
            return new JsonResponse(['message' => 'Sign in to continue.'], 401);
        }
        if ($error = Csrf::error($request)) {
            return $error;
        }
        if (!$this->validId($id)) {
            return new JsonResponse(['message' => 'Task not found.'], 404);
        }

        $data = json_decode($request->getContent(), true);
        $title = $data['title'] ?? null;
        $description = $data['description'] ?? null;
        $completed = $data['completed'] ?? null;
        if (!is_array($data) || $data === [] || array_diff(array_keys($data), ['title', 'description', 'completed'])
            || (array_key_exists('title', $data) && !$this->validTitle($title))
            || (array_key_exists('description', $data) && !$this->validDescription($description))
            || (array_key_exists('completed', $data) && !is_bool($completed))) {
            return new JsonResponse(['message' => 'Provide a valid task name, description, or completion state.'], 422);
        }

        $statement = Database::connect()->prepare(
            'UPDATE todos SET title = COALESCE(?, title), description = COALESCE(?, description),
             completed = COALESCE(?, completed)
             WHERE id = ? AND user_id = ? RETURNING id, todo_key AS key, title, description, completed'
        );
        $statement->execute([
            $title === null ? null : trim($title),
            $description === null ? null : trim($description),
            $completed === null ? null : ($completed ? 'true' : 'false'),
            $id,
            $user['id'],
        ]);
        $todo = $statement->fetch(PDO::FETCH_ASSOC);

        return $todo === false
            ? new JsonResponse(['message' => 'Task not found.'], 404)
            : new JsonResponse($todo);
    }

    #[Route('/api/todos/{id}', methods: ['GET'])]
    public function detail(Request $request, string $id): JsonResponse
    {
        $user = $request->getSession()->get('user');
        if ($user === null) {
            return new JsonResponse(['message' => 'Sign in to continue.'], 401);
        }

        $todo = false;
        if ($this->validId($id)) {
            $statement = Database::connect()->prepare(
                'SELECT id, todo_key AS key, title, description, completed FROM todos WHERE id = ? AND user_id = ?'
            );
            $statement->execute([$id, $user['id']]);
            $todo = $statement->fetch(PDO::FETCH_ASSOC);
        }

        return new JsonResponse(
            $todo === false ? ['message' => 'Task not found.'] : $todo,
            $todo === false ? 404 : 200,
            ['Cache-Control' => 'no-store'],
        );
    }

    #[Route('/api/todos', methods: ['GET'])]
    public function list(Request $request): JsonResponse
    {
        $user = $request->getSession()->get('user');
        if ($user === null) {
            return new JsonResponse(['message' => 'Sign in to continue.'], 401);
        }

        $statement = Database::connect()->prepare(
            'SELECT id, todo_key AS key, title, description, completed FROM todos WHERE user_id = ? ORDER BY number'
        );
        $statement->execute([$user['id']]);

        return new JsonResponse($statement->fetchAll(PDO::FETCH_ASSOC), headers: ['Cache-Control' => 'no-store']);
    }

    #[Route('/api/todos', methods: ['POST'])]
    public function create(Request $request): JsonResponse
    {
        $session = $request->getSession();
        $user = $session->get('user');
        if ($user === null) {
            return new JsonResponse(['message' => 'Sign in to continue.'], 401);
        }
        if ($error = Csrf::error($request)) {
            return $error;
        }
        $session->save();

        $data = json_decode($request->getContent(), true);
        $title = $data['title'] ?? null;
        $description = is_array($data) && array_key_exists('description', $data) ? $data['description'] : '';
        if (!is_array($data) || array_diff(array_keys($data), ['title', 'description'])
            || !$this->validTitle($title) || !$this->validDescription($description)) {
            return new JsonResponse(['message' => 'Enter a task name and a valid description.'], 422);
        }

        $prefix = getenv('TODO_KEY_PREFIX') ?: 'ZEN';
        $digits = getenv('TODO_KEY_DIGITS') ?: '5';
        if (!preg_match('/\A[A-Z]{1,10}\z/', $prefix) || !preg_match('/\A(?:[1-9]|1[0-8])\z/', $digits)) {
            throw new \RuntimeException('Invalid task key configuration.');
        }

        $database = Database::connect();
        $database->beginTransaction();
        try {
            $counter = $database->prepare('SELECT last_todo_number FROM users WHERE id = ? FOR UPDATE');
            $counter->execute([$user['id']]);
            $number = (int) $counter->fetchColumn() + 1;
            if (strlen((string) $number) > (int) $digits) {
                $database->rollBack();
                return new JsonResponse(['message' => 'Task key range exhausted.'], 409);
            }

            $key = $prefix.str_pad((string) $number, (int) $digits, '0', STR_PAD_LEFT);
            $update = $database->prepare('UPDATE users SET last_todo_number = ? WHERE id = ?');
            $update->execute([$number, $user['id']]);
            $insert = $database->prepare(
                'INSERT INTO todos (user_id, todo_key, number, title, description) VALUES (?, ?, ?, ?, ?)
                 RETURNING id, todo_key AS key, title, description, completed'
            );
            $insert->execute([$user['id'], $key, $number, trim($title), trim($description)]);
            $todo = $insert->fetch(PDO::FETCH_ASSOC);
            $database->commit();
        } catch (\Throwable $error) {
            $database->rollBack();
            throw $error;
        }

        return new JsonResponse($todo, 201);
    }

    private function validId(string $id): bool
    {
        return preg_match('/\A[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\z/i', $id) === 1;
    }

    private function validTitle(mixed $title): bool
    {
        return is_string($title) && trim($title) !== '' && strlen(trim($title)) <= 200
            && !str_contains($title, "\0");
    }

    private function validDescription(mixed $description): bool
    {
        return is_string($description) && strlen($description) <= 10000 && !str_contains($description, "\0");
    }
}
