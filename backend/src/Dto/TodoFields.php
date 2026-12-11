<?php

declare(strict_types=1);

namespace App\Dto;

/**
 * Shared validation of task fields. Lengths count Unicode characters, matching PostgreSQL varchar.
 */
final class TodoFields
{
    public const int TITLE_MAX = 200;
    public const int DESCRIPTION_MAX = 10000;
    public const string UNKNOWN_FIELD = 'Unknown field.';

    /**
     * @param array<string, string> $errors
     */
    public static function title(mixed $value, array &$errors): ?string
    {
        $title = self::text($value);
        if ($title === null || $title === '' || mb_strlen($title, 'UTF-8') > self::TITLE_MAX) {
            $errors['title'] = 'Enter a task name of at most 200 characters.';

            return null;
        }

        return $title;
    }

    /**
     * @param array<string, string> $errors
     */
    public static function description(mixed $value, array &$errors): ?string
    {
        $description = self::text($value);
        if ($description === null || mb_strlen($description, 'UTF-8') > self::DESCRIPTION_MAX) {
            $errors['description'] = 'Use a description of at most 10,000 characters.';

            return null;
        }

        return $description;
    }

    /**
     * @param array<string, mixed>  $data
     * @param list<string>          $allowed
     * @param array<string, string> $errors
     */
    public static function rejectUnknown(array $data, array $allowed, array &$errors): void
    {
        foreach (array_keys($data) as $field) {
            if (!\in_array($field, $allowed, true)) {
                $errors[$field] = self::UNKNOWN_FIELD;
            }
        }
    }

    /**
     * Returns the trimmed string, or null for non-strings, invalid UTF-8 and NUL characters.
     */
    private static function text(mixed $value): ?string
    {
        if (!\is_string($value) || !mb_check_encoding($value, 'UTF-8') || str_contains($value, "\0")) {
            return null;
        }

        return trim($value);
    }
}
