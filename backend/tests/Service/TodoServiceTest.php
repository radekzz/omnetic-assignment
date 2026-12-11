<?php

declare(strict_types=1);

namespace App\Tests\Service;

use App\Database;
use App\Dto\CreateTodoRequest;
use App\Http\ApiException;
use App\Repository\TodoRepository;
use App\Repository\UserRepository;
use App\Service\TodoKeyFormat;
use App\Service\TodoService;
use App\Tests\RestoresExceptionHandler;
use PDO;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;

/**
 * TodoService against the real PostgreSQL test database.
 */
final class TodoServiceTest extends KernelTestCase
{
    use RestoresExceptionHandler;

    private PDO $db;

    protected function setUp(): void
    {
        self::bootKernel();
        $this->db = Database::connect();
    }

    private function createUser(): string
    {
        $statement = $this->db->prepare(
            "INSERT INTO users (id, username, password_hash) VALUES (gen_random_uuid(), ?, 'not-a-hash') RETURNING id"
        );
        $statement->execute(['svc-'.bin2hex(random_bytes(6))]);

        return (string) $statement->fetchColumn();
    }

    private function service(TodoKeyFormat $format, ?PDO $connection = null): TodoService
    {
        $connection ??= Database::connect();

        return new TodoService($connection, new TodoRepository($connection), new UserRepository($connection), $format);
    }

    private function counter(string $userId): int
    {
        $statement = $this->db->prepare('SELECT last_todo_number FROM users WHERE id = ?');
        $statement->execute([$userId]);

        return (int) $statement->fetchColumn();
    }

    /**
     * @return list<string>
     */
    private function keys(string $userId): array
    {
        $statement = $this->db->prepare('SELECT todo_key FROM todos WHERE user_id = ? ORDER BY number');
        $statement->execute([$userId]);

        /** @var list<string> */
        return $statement->fetchAll(PDO::FETCH_COLUMN);
    }

    public function testContainerServiceUsesTheConfiguredFormat(): void
    {
        $service = self::getContainer()->get(TodoService::class);
        self::assertInstanceOf(TodoService::class, $service);
        $userId = $this->createUser();

        self::assertSame('ZEN00001', $service->create($userId, new CreateTodoRequest('Configured'))->key);
    }

    public function testCustomPrefixAndWidthAreRespected(): void
    {
        $userId = $this->createUser();
        $service = $this->service(new TodoKeyFormat('ABC', 3));

        self::assertSame('ABC001', $service->create($userId, new CreateTodoRequest('One'))->key);
        self::assertSame('ABC002', $service->create($userId, new CreateTodoRequest('Two'))->key);

        // A format change affects new keys only; numbering continues from the stored counter.
        $wider = $this->service(new TodoKeyFormat('XY', 6));
        self::assertSame('XY000003', $wider->create($userId, new CreateTodoRequest('Three'))->key);
        self::assertSame(['ABC001', 'ABC002', 'XY000003'], $this->keys($userId));
        self::assertSame(3, $this->counter($userId));
    }

    public function testKeysAreIndependentPerUser(): void
    {
        $service = $this->service(new TodoKeyFormat('ZEN', 5));
        $first = $this->createUser();
        $second = $this->createUser();

        $service->create($first, new CreateTodoRequest('A1'));
        $service->create($first, new CreateTodoRequest('A2'));
        $service->create($second, new CreateTodoRequest('B1'));

        self::assertSame(['ZEN00001', 'ZEN00002'], $this->keys($first));
        self::assertSame(['ZEN00001'], $this->keys($second));
    }

    public function testDeletingTheNewestTaskDoesNotReuseItsKey(): void
    {
        $service = $this->service(new TodoKeyFormat('ZEN', 5));
        $userId = $this->createUser();
        $service->create($userId, new CreateTodoRequest('One'));
        $newest = $service->create($userId, new CreateTodoRequest('Two'));

        $service->delete($userId, $newest->id);

        self::assertSame('ZEN00003', $service->create($userId, new CreateTodoRequest('Three'))->key);
    }

    public function testFailedInsertRollsBackTheWholeTransaction(): void
    {
        $userId = $this->createUser();
        $this->db
            ->prepare("INSERT INTO todos (user_id, todo_key, number, title, description) VALUES (?, 'MANUAL1', 1, 'Manual', '')")
            ->execute([$userId]);
        $connection = Database::connect();
        $service = $this->service(new TodoKeyFormat('ZEN', 5), $connection);

        try {
            $service->create($userId, new CreateTodoRequest('Conflicting'));
            self::fail('The unique (user_id, number) constraint should reject the insert.');
        } catch (\PDOException $error) {
            self::assertSame('23505', $error->getCode());
        }

        self::assertFalse($connection->inTransaction(), 'the transaction was closed');
        self::assertSame(0, $this->counter($userId), 'the counter update was rolled back');
        self::assertSame(['MANUAL1'], $this->keys($userId), 'no partial row');
    }

    public function testExhaustedRangeRollsBackWithoutChanges(): void
    {
        $userId = $this->createUser();
        $this->db->prepare('UPDATE users SET last_todo_number = 9 WHERE id = ?')->execute([$userId]);
        $connection = Database::connect();
        $service = $this->service(new TodoKeyFormat('ZEN', 1), $connection);

        try {
            $service->create($userId, new CreateTodoRequest('Tenth'));
            self::fail('Number 10 does not fit one digit.');
        } catch (ApiException $error) {
            self::assertSame(409, $error->status);
            self::assertSame('key_range_exhausted', $error->errorCode);
        }

        self::assertFalse($connection->inTransaction());
        self::assertSame(9, $this->counter($userId));
        self::assertSame([], $this->keys($userId));
    }

    /**
     * Demonstrates that concurrent creations for the same owner really overlap and are serialised
     * by the row lock on the owner (ADR 0001).
     *
     * A holder connection locks the owner's row first. Each child process then starts its own
     * transaction and blocks in `SELECT ... FOR UPDATE`. Observing every child waiting on a lock in
     * pg_stat_activity proves that all transactions are open at the same time, i.e. they overlap and
     * would race without the lock. After the holder rolls back, the children acquire the lock one by
     * one; distinct, gap-free keys and a counter equal to the number of children show that no
     * allocation was lost or duplicated.
     */
    public function testConcurrentCreationsAreSerialisedByTheOwnerRowLock(): void
    {
        $children = 3;
        $userId = $this->createUser();

        $holder = Database::connect();
        $holder->beginTransaction();
        $holder->prepare('SELECT last_todo_number FROM users WHERE id = ? FOR UPDATE')->execute([$userId]);
        $pid = $holder->query('SELECT pg_backend_pid()');
        self::assertNotFalse($pid);
        $holderPid = (int) $pid->fetchColumn();

        $processes = [];
        try {
            for ($i = 1; $i <= $children; ++$i) {
                $pipes = [];
                $process = proc_open(
                    [\PHP_BINARY, \dirname(__DIR__).'/bin/create-todo.php', $userId, "Concurrent $i"],
                    [1 => ['pipe', 'w'], 2 => ['pipe', 'w']],
                    $pipes,
                );
                self::assertIsResource($process);
                $processes[] = [$process, $pipes];
            }

            // Poll from a third, autocommit connection: pg_stat_activity is snapshotted per transaction.
            $monitor = Database::connect();
            $waiting = $monitor->prepare(
                "SELECT count(*) FROM pg_stat_activity
                 WHERE datname = current_database() AND pid <> ? AND wait_event_type = 'Lock'
                   AND query LIKE '%FOR UPDATE%'"
            );
            $deadline = microtime(true) + 30;
            do {
                foreach ($processes as [$process, $pipes]) {
                    if (!proc_get_status($process)['running']) {
                        self::fail('A child exited before blocking on the lock: '.stream_get_contents($pipes[2]).stream_get_contents($pipes[1]));
                    }
                }
                $waiting->execute([$holderPid]);
                $blocked = (int) $waiting->fetchColumn();
                if ($blocked >= $children) {
                    break;
                }
                usleep(50_000);
            } while (microtime(true) < $deadline);
            self::assertSame($children, $blocked, 'every child transaction must be waiting on the owner row lock');
        } finally {
            $holder->rollBack();
        }

        $keys = [];
        foreach ($processes as [$process, $pipes]) {
            $output = (string) stream_get_contents($pipes[1]);
            $errors = (string) stream_get_contents($pipes[2]);
            fclose($pipes[1]);
            fclose($pipes[2]);
            self::assertSame(0, proc_close($process), $errors.$output);
            $todo = json_decode($output, true, 512, \JSON_THROW_ON_ERROR);
            self::assertIsArray($todo);
            self::assertIsString($todo['key'] ?? null);
            $keys[] = $todo['key'];
        }

        sort($keys);
        self::assertSame(['ZEN00001', 'ZEN00002', 'ZEN00003'], $keys, 'distinct sequential keys without gaps');
        self::assertSame($children, $this->counter($userId));
        self::assertSame($keys, $this->keys($userId));
    }
}
