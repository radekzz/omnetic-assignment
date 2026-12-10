<?php

declare(strict_types=1);

namespace App;

use PDO;

final class Database
{
    public static function connect(): PDO
    {
        return new PDO(
            (string) getenv('DATABASE_DSN'),
            (string) getenv('DATABASE_USER'),
            (string) getenv('DATABASE_PASSWORD'),
        );
    }
}
