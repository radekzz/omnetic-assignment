<?php

declare(strict_types=1);

namespace App\Service;

/**
 * Human-readable task key format: an uppercase prefix followed by a zero-padded number.
 */
final readonly class TodoKeyFormat
{
    public const string DEFAULT_PREFIX = 'ZEN';
    public const int DEFAULT_DIGITS = 5;

    public function __construct(public string $prefix, public int $digits)
    {
        if (preg_match('/\A[A-Z]{1,10}\z/', $prefix) !== 1 || $digits < 1 || $digits > 18) {
            throw new \InvalidArgumentException('Invalid task key configuration.');
        }
    }

    /**
     * Builds the format from TODO_KEY_PREFIX / TODO_KEY_DIGITS. Empty values select the defaults.
     */
    public static function fromConfig(string $prefix, string $digits): self
    {
        if ($digits !== '' && preg_match('/\A(?:[1-9]|1[0-8])\z/', $digits) !== 1) {
            throw new \InvalidArgumentException('Invalid task key configuration.');
        }

        return new self(
            $prefix === '' ? self::DEFAULT_PREFIX : $prefix,
            $digits === '' ? self::DEFAULT_DIGITS : (int) $digits,
        );
    }

    public function fits(int $number): bool
    {
        return $number >= 1 && \strlen((string) $number) <= $this->digits;
    }

    public function format(int $number): string
    {
        if (!$this->fits($number)) {
            throw new \OutOfRangeException('Task number does not fit the key format.');
        }

        return $this->prefix.str_pad((string) $number, $this->digits, '0', \STR_PAD_LEFT);
    }
}
