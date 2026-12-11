<?php

declare(strict_types=1);

namespace App;

use PDO;

/**
 * PDO factory. The container calls it once per request (see config/services.yaml);
 * migrate.php calls it without arguments and reads the environment directly.
 */
final class Database
{
    public static function connect(?string $dsn = null, ?string $user = null, ?string $password = null): PDO
    {
        return new PDO(
            $dsn ?? (string) getenv('DATABASE_DSN'),
            $user ?? (string) getenv('DATABASE_USER'),
            $password ?? (string) getenv('DATABASE_PASSWORD'),
            [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION],
        );
    }
}
