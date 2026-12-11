<?php

declare(strict_types=1);

namespace App\Http;

use Symfony\Component\HttpFoundation\Request;

final class JsonBody
{
    /**
     * Decodes a JSON object request body into its top-level properties.
     *
     * @return array<string, mixed>
     *
     * @throws ApiException 422 validation_failed when the body is not a JSON object
     */
    public static function decode(Request $request): array
    {
        return self::tryDecode($request) ?? throw ApiException::validation(['body' => 'Send a JSON object.']);
    }

    /**
     * @return array<string, mixed>|null null when the body is not a JSON object
     */
    public static function tryDecode(Request $request): ?array
    {
        try {
            $data = json_decode($request->getContent(), false, 64, \JSON_THROW_ON_ERROR);
        } catch (\JsonException) {
            return null;
        }

        // Decoding to stdClass distinguishes `{}` from `[]`.
        if (!$data instanceof \stdClass) {
            return null;
        }

        $properties = [];
        foreach (get_object_vars($data) as $name => $value) {
            $properties[(string) $name] = $value;
        }

        return $properties;
    }
}
