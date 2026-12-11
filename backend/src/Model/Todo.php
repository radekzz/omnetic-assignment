<?php

declare(strict_types=1);

namespace App\Model;

/**
 * A task as exposed by the API (the `Todo` schema).
 */
final readonly class Todo implements \JsonSerializable
{
    public function __construct(
        public string $id,
        public string $key,
        public string $title,
        public string $description,
        public bool $completed,
    ) {
    }

    /**
     * @param array<array-key, mixed> $row a row selected as id, key, title, description, completed
     */
    public static function fromRow(array $row): self
    {
        return new self(
            self::string($row, 'id'),
            self::string($row, 'key'),
            self::string($row, 'title'),
            self::string($row, 'description'),
            (bool) ($row['completed'] ?? false),
        );
    }

    /**
     * @return array{id: string, key: string, title: string, description: string, completed: bool}
     */
    public function jsonSerialize(): array
    {
        return [
            'id' => $this->id,
            'key' => $this->key,
            'title' => $this->title,
            'description' => $this->description,
            'completed' => $this->completed,
        ];
    }

    /**
     * @param array<array-key, mixed> $row
     */
    private static function string(array $row, string $column): string
    {
        $value = $row[$column] ?? null;
        if (!\is_string($value)) {
            throw new \UnexpectedValueException(\sprintf('Column "%s" is not a string.', $column));
        }

        return $value;
    }
}
