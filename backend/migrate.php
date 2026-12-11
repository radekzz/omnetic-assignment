<?php

declare(strict_types=1);

require __DIR__.'/vendor/autoload.php';

$database = App\Database::connect();
$database->beginTransaction();
$database->exec('CREATE TABLE IF NOT EXISTS migrations (name text PRIMARY KEY)');
$applied = $database->prepare('SELECT 1 FROM migrations WHERE name = ?');
$record = $database->prepare('INSERT INTO migrations (name) VALUES (?)');

foreach (glob(__DIR__.'/migrations/*.sql') ?: [] as $file) {
    $name = basename($file);
    $applied->execute([$name]);
    if (!$applied->fetchColumn()) {
        $database->exec((string) file_get_contents($file));
        $record->execute([$name]);
    }
}

$database->commit();
