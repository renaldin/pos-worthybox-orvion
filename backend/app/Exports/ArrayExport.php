<?php

namespace App\Exports;

use Maatwebsite\Excel\Concerns\FromArray;
use Maatwebsite\Excel\Concerns\ShouldAutoSize;
use Maatwebsite\Excel\Concerns\WithColumnFormatting;
use Maatwebsite\Excel\Concerns\WithHeadings;
use Maatwebsite\Excel\Concerns\WithStyles;
use Maatwebsite\Excel\Concerns\WithTitle;
use PhpOffice\PhpSpreadsheet\Worksheet\Worksheet;

/**
 * Export generik dari array baris + definisi kolom.
 * Kolom bertipe money diformat sebagai angka ribuan (#.##0).
 */
class ArrayExport implements FromArray, ShouldAutoSize, WithColumnFormatting, WithHeadings, WithStyles, WithTitle
{
    /**
     * @param  array<int, array{key:string,label:string,type?:string}>  $columns
     * @param  array<int, array<string,mixed>>  $rows
     */
    public function __construct(
        private array $columns,
        private array $rows,
        private string $title = 'Data',
        private ?array $summary = null,
        private array $preamble = [],
    ) {}

    public function title(): string
    {
        return mb_substr($this->title, 0, 31);
    }

    public function headings(): array
    {
        $head = array_map(fn ($c) => $c['label'], $this->columns);

        return $this->preamble ? [...array_map(fn ($l) => [$l], $this->preamble), [], $head] : [$head];
    }

    public function array(): array
    {
        $out = [];
        foreach ($this->rows as $row) {
            $out[] = array_map(fn ($c) => $row[$c['key']] ?? '', $this->columns);
        }
        if ($this->summary) {
            $out[] = array_map(function ($c, $i) {
                if ($i === 0) {
                    return 'TOTAL';
                }

                return array_key_exists($c['key'], $this->summary) ? $this->summary[$c['key']] : '';
            }, $this->columns, array_keys($this->columns));
        }

        return $out;
    }

    public function columnFormats(): array
    {
        $formats = [];
        foreach (array_values($this->columns) as $i => $c) {
            if (($c['type'] ?? '') === 'money' || ($c['type'] ?? '') === 'number') {
                $formats[\PhpOffice\PhpSpreadsheet\Cell\Coordinate::stringFromColumnIndex($i + 1)] = '#,##0';
            }
        }

        return $formats;
    }

    public function styles(Worksheet $sheet): array
    {
        $headRow = $this->preamble ? count($this->preamble) + 2 : 1;
        $styles = [$headRow => ['font' => ['bold' => true]]];
        if ($this->preamble) {
            $styles[1] = ['font' => ['bold' => true, 'size' => 14]];
        }
        if ($this->summary) {
            $styles[$headRow + count($this->rows) + 1] = ['font' => ['bold' => true]];
        }

        return $styles;
    }
}
