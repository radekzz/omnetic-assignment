<?php

declare(strict_types=1);

namespace App\Controller;

use App\Dto\CreateTodoRequest;
use App\Dto\UpdateTodoRequest;
use App\Http\JsonBody;
use App\Security\AuthenticatedUser;
use App\Service\TodoService;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\Routing\Attribute\Route;

/**
 * CSRF is enforced for the mutations by App\Security\CsrfSubscriber.
 */
final class TodoController
{
    private const array NO_STORE = ['Cache-Control' => 'no-store'];

    public function __construct(private readonly TodoService $todos)
    {
    }

    #[Route('/api/todos', methods: ['GET'])]
    public function list(AuthenticatedUser $user): JsonResponse
    {
        return new JsonResponse($this->todos->list($user->id), headers: self::NO_STORE);
    }

    #[Route('/api/todos', methods: ['POST'])]
    public function create(Request $request, AuthenticatedUser $user): JsonResponse
    {
        // Release the session lock so concurrent requests of the same user reach the database,
        // where the row lock on the owner serialises key allocation.
        $request->getSession()->save();
        $todo = $this->todos->create($user->id, CreateTodoRequest::fromPayload(JsonBody::decode($request)));

        return new JsonResponse($todo, 201);
    }

    #[Route('/api/todos/{id}', methods: ['GET'])]
    public function detail(AuthenticatedUser $user, string $id): JsonResponse
    {
        return new JsonResponse($this->todos->get($user->id, $id), headers: self::NO_STORE);
    }

    #[Route('/api/todos/{id}', methods: ['PATCH'])]
    public function update(Request $request, AuthenticatedUser $user, string $id): JsonResponse
    {
        $todo = $this->todos->update($user->id, $id, UpdateTodoRequest::fromPayload(JsonBody::decode($request)));

        return new JsonResponse($todo);
    }

    #[Route('/api/todos/{id}', methods: ['DELETE'])]
    public function delete(AuthenticatedUser $user, string $id): JsonResponse
    {
        $this->todos->delete($user->id, $id);

        return new JsonResponse(null, 204);
    }
}
