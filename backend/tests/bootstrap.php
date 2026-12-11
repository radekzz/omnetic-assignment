<?php

declare(strict_types=1);

// Prepares the disposable test database: creates it through the main database when it is
// missing, then applies the migrations with the regular migration script.

require dirname(__DIR__).'/vendor/autoload.php';

$dsn = (string) getenv('DATABASE_DSN');
if (preg_match('/dbname=([A-Za-z0-9_]+)/', $dsn, $match) !== 1 || !str_ends_with($match[1], '_test')) {
    fwrite(\STDERR, "DATABASE_DSN must point to a database whose name ends in _test.\n");
    exit(1);
}

$adminDsn = getenv('DATABASE_ADMIN_DSN');
if (is_string($adminDsn) && $adminDsn !== '') {
    $admin = App\Database::connect($adminDsn);
    $exists = $admin->prepare('SELECT 1 FROM pg_database WHERE datname = ?');
    $exists->execute([$match[1]]);
    if ($exists->fetchColumn() === false) {
        try {
            $admin->exec('CREATE DATABASE '.$match[1]);
        } catch (PDOException $error) {
            if ($error->getCode() !== '42P04') { // duplicate_database: created by a parallel run
                throw $error;
            }
        }
    }
}

passthru(escapeshellarg(\PHP_BINARY).' '.escapeshellarg(dirname(__DIR__).'/migrate.php'), $status);
if ($status !== 0) {
    exit($status);
}
