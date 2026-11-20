<?php

namespace App\Http\Controllers\Api\V1;

use App\Exports\ArrayExport;
use App\Http\Controllers\Controller;
use App\Services\ReportService;
use App\Services\SettingService;
use App\Support\ApiResponse;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Maatwebsite\Excel\Facades\Excel;
use Symfony\Component\HttpFoundation\Response;

class ReportController extends Controller
{
    public function __construct(private ReportService $reports) {}

    public function show(Request $request, string $type): JsonResponse
    {
        abort_unless(array_key_exists($type, ReportService::TYPES), 404);
        [$from, $to] = $this->dateRange($request);

        return ApiResponse::success($this->reports->generate($type, $from, $to, $this->filters($request)));
    }

    public function export(Request $request, string $type, SettingService $settings): Response
    {
        abort_unless(array_key_exists($type, ReportService::TYPES), 404);
        Gate::authorize('reports.export');
        [$from, $to] = $this->dateRange($request);
        $report = $this->reports->generate($type, $from, $to, $this->filters($request));
        $format = $request->query('format') === 'pdf' ? 'pdf' : 'xlsx';
        $filename = $type.'-'.$from->format('Ymd').'-'.$to->format('Ymd');
        $storeName = $settings->get('store_name');
        $period = $type === 'stock' ? 'Per '.now()->translatedFormat('d F Y H:i') : $from->translatedFormat('d M Y').' s/d '.$to->translatedFormat('d M Y');

        if ($format === 'pdf') {
            $pdf = Pdf::loadView('reports.pdf', [
                'report' => $report,
                'storeName' => $storeName,
                'period' => $period,
                'printedAt' => now()->translatedFormat('d F Y H:i'),
                'printedBy' => $request->user()->name,
            ])->setPaper('a4', count($report['columns']) > 6 ? 'landscape' : 'portrait');

            return $pdf->download($filename.'.pdf');
        }

        return Excel::download(
            new ArrayExport($report['columns'], $report['rows'], $report['title'], $report['summary'], [$report['title'].' - '.$storeName, 'Periode: '.$period]),
            $filename.'.xlsx'
        );
    }

    private function filters(Request $request): array
    {
        return array_filter([
            'category_id' => $request->query('category_id'),
            'user_id' => $request->query('user_id'),
            'low_stock' => $request->boolean('low_stock'),
        ]);
    }
}
