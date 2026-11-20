<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="utf-8">
    <title>{{ $report['title'] }}</title>
    <style>
        * { font-family: DejaVu Sans, sans-serif; }
        body { font-size: 10px; color: #111827; margin: 0; }
        h1 { font-size: 16px; margin: 0 0 2px; }
        .muted { color: #6b7280; }
        .head { border-bottom: 2px solid #4f46e5; padding-bottom: 8px; margin-bottom: 12px; }
        table { width: 100%; border-collapse: collapse; }
        th { background: #eef2ff; color: #3730a3; text-align: left; padding: 6px 5px; font-size: 9px; text-transform: uppercase; border-bottom: 1px solid #c7d2fe; }
        td { padding: 5px; border-bottom: 1px solid #e5e7eb; }
        tr:nth-child(even) td { background: #f9fafb; }
        .num { text-align: right; white-space: nowrap; }
        tfoot td { font-weight: bold; background: #f3f4f6; border-top: 2px solid #9ca3af; }
        .footer { margin-top: 14px; font-size: 8px; color: #9ca3af; }
    </style>
</head>
<body>
@php
    $fmt = function ($value, $type) {
        if ($value === null || $value === '') return '-';
        return match ($type) {
            'money' => 'Rp ' . number_format((float) $value, 0, ',', '.'),
            'number' => number_format((float) $value, 0, ',', '.'),
            'percent' => number_format((float) $value, 1, ',', '.') . '%',
            'date' => \Illuminate\Support\Carbon::parse($value)->translatedFormat('d M Y'),
            'month' => \Illuminate\Support\Carbon::parse($value . '-01')->translatedFormat('F Y'),
            default => $value,
        };
    };
@endphp
<div class="head">
    <h1>{{ $report['title'] }}</h1>
    <div><strong>{{ $storeName }}</strong> &middot; <span class="muted">Periode: {{ $period }}</span></div>
</div>

<table>
    <thead>
    <tr>
        <th style="width: 24px">No</th>
        @foreach ($report['columns'] as $col)
            <th class="{{ in_array($col['type'] ?? 'text', ['money', 'number', 'percent']) ? 'num' : '' }}">{{ $col['label'] }}</th>
        @endforeach
    </tr>
    </thead>
    <tbody>
    @forelse ($report['rows'] as $i => $row)
        <tr>
            <td>{{ $i + 1 }}</td>
            @foreach ($report['columns'] as $col)
                <td class="{{ in_array($col['type'] ?? 'text', ['money', 'number', 'percent']) ? 'num' : '' }}">{{ $fmt($row[$col['key']] ?? null, $col['type'] ?? 'text') }}</td>
            @endforeach
        </tr>
    @empty
        <tr><td colspan="{{ count($report['columns']) + 1 }}" style="text-align:center; padding: 16px" class="muted">Tidak ada data pada periode ini.</td></tr>
    @endforelse
    </tbody>
    @if (!empty($report['summary']) && count($report['rows']))
        <tfoot>
        <tr>
            <td></td>
            @foreach ($report['columns'] as $i => $col)
                <td class="{{ in_array($col['type'] ?? 'text', ['money', 'number', 'percent']) ? 'num' : '' }}">
                    @if ($i === 0) TOTAL @elseif (array_key_exists($col['key'], $report['summary'])) {{ $fmt($report['summary'][$col['key']], $col['type'] ?? 'text') }} @endif
                </td>
            @endforeach
        </tr>
        </tfoot>
    @endif
</table>

<div class="footer">Dicetak {{ $printedAt }} oleh {{ $printedBy }}</div>
</body>
</html>
