<?php

declare(strict_types=1);

namespace App\Tests\Unit;

use App\Service\TodoKeyFormat;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class TodoKeyFormatTest extends TestCase
{
    public function testEmptyConfigurationUsesTheDefaults(): void
    {
        $format = TodoKeyFormat::fromConfig('', '');

        self::assertSame('ZEN', $format->prefix);
        self::assertSame(5, $format->digits);
        self::assertSame('ZEN00001', $format->format(1));
    }

    public function testFormatsWithThePrefixAndPadding(): void
    {
        $format = TodoKeyFormat::fromConfig('ABC', '3');

        self::assertSame('ABC001', $format->format(1));
        self::assertSame('ABC042', $format->format(42));
        self::assertSame('ABC999', $format->format(999));
        self::assertTrue($format->fits(999));
        self::assertFalse($format->fits(1000));
        self::assertFalse($format->fits(0));
    }

    public function testMaximumWidth(): void
    {
        $format = TodoKeyFormat::fromConfig('ABCDEFGHIJ', '18');

        self::assertSame('ABCDEFGHIJ999999999999999999', $format->format(999_999_999_999_999_999));
    }

    public function testNumbersOutsideTheRangeCannotBeFormatted(): void
    {
        $this->expectException(\OutOfRangeException::class);

        TodoKeyFormat::fromConfig('ZEN', '1')->format(10);
    }

    /**
     * @return iterable<string, array{string, string}>
     */
    public static function invalidConfigurations(): iterable
    {
        yield 'lowercase prefix' => ['zen', '5'];
        yield 'prefix with digits' => ['ZEN1', '5'];
        yield 'prefix too long' => ['ABCDEFGHIJK', '5'];
        yield 'prefix with dash' => ['ZEN-', '5'];
        yield 'zero digits' => ['ZEN', '0'];
        yield 'too many digits' => ['ZEN', '19'];
        yield 'non-numeric digits' => ['ZEN', 'five'];
        yield 'leading zero' => ['ZEN', '05'];
        yield 'negative digits' => ['ZEN', '-1'];
    }

    #[DataProvider('invalidConfigurations')]
    public function testInvalidConfigurationIsRejected(string $prefix, string $digits): void
    {
        $this->expectException(\InvalidArgumentException::class);

        TodoKeyFormat::fromConfig($prefix, $digits);
    }
}
