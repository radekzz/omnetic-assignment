<?php

declare(strict_types=1);

namespace App\Dto;

use App\Http\ApiException;

/**
 * A partial task update. Null properties stay unchanged.
 */
final readonly class UpdateTodoRequest
{
    public function __construct(
        public ?string $title = null,
        public ?string $description = null,
        public ?bool $completed = null,
    ) {
    }

    /**
     * @param array<string, mixed> $data
     *
     * @throws ApiException 422 validation_failed
     */
    public static function fromPayload(array $data): self
    {
        if ($data === []) {
            throw ApiException::validation(['body' => 'Change at least one field.']);
        }

        $errors = [];
        TodoFields::rejectUnknown($data, ['title', 'description', 'completed'], $errors);
        $title = \array_key_exists('title', $data) ? TodoFields::title($data['title'], $errors) : null;
        $description = \array_key_exists('description', $data)
            ? TodoFields::description($data['description'], $errors)
            : null;
        $completed = null;
        if (\array_key_exists('completed', $data)) {
            if (\is_bool($data['completed'])) {
                $completed = $data['completed'];
            } else {
                $errors['completed'] = 'Use true or false.';
            }
        }

        if ($errors !== []) {
            throw ApiException::validation($errors);
        }

        return new self($title, $description, $completed);
    }
}
