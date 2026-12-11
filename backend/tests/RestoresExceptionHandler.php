<?php

declare(strict_types=1);

namespace App\Tests;

/**
 * Booting the kernel installs Symfony's ErrorHandler as the exception handler (FrameworkBundle::boot)
 * and never removes it, which PHPUnit reports as a risky test. Restore it after the kernel shuts down.
 */
trait RestoresExceptionHandler
{
    protected function tearDown(): void
    {
        parent::tearDown();
        restore_exception_handler();
    }
}
