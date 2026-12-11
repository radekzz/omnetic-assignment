<?php

declare(strict_types=1);

namespace App\Dto;

use App\Http\ApiException;

final readonly class CreateTodoRequest
{
    public function __construct(public string $title, public string $description = '')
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
        TodoFields::rejectUnknown($data, ['title', 'description'], $errors);
        $title = TodoFields::title($data['title'] ?? null, $errors);
        $description = \array_key_exists('description', $data)
            ? TodoFields::description($data['description'], $errors)
            : '';

        if ($errors !== [] || $title === null || $description === null) {
            throw ApiException::validation($errors);
        }

        return new self($title, $description);
    }
}
