<?php

declare(strict_types=1);

// Creates one task through TodoService in its own process and database connection.
// Usage: php tests/bin/create-todo.php <user-id> <title>
// Prints the created task as JSON. Used by the concurrency test.

use App\Dto\CreateTodoRequest;
use App\Kernel;
use App\Service\TodoService;
use Psr\Container\ContainerInterface;

require dirname(__DIR__, 2).'/vendor/autoload.php';

[, $userId, $title] = $argv + [null, '', ''];

$kernel = new Kernel('test', true);
$kernel->boot();
$container = $kernel->getContainer()->get('test.service_container');
$service = $container instanceof ContainerInterface ? $container->get(TodoService::class) : null;
if (!$service instanceof TodoService) {
    fwrite(\STDERR, "TodoService is not available.\n");
    exit(1);
}

echo json_encode($service->create((string) $userId, new CreateTodoRequest((string) $title)), \JSON_THROW_ON_ERROR);
