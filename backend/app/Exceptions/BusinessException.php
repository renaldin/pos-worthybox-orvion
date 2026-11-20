<?php

namespace App\Exceptions;

use RuntimeException;

/**
 * Exception untuk pelanggaran aturan bisnis (stok kurang, shift belum dibuka, dll).
 * Dirender sebagai JSON 422 dengan pesan berbahasa Indonesia.
 */
class BusinessException extends RuntimeException
{
    public function __construct(string $message, protected array $errors = [], protected int $status = 422)
    {
        parent::__construct($message);
    }

    public function errors(): array
    {
        return $this->errors;
    }

    public function status(): int
    {
        return $this->status;
    }
}
