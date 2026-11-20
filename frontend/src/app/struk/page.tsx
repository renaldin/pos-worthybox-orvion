"use client";

import { useQuery } from "@tanstack/react-query";
import { MessageCircle, Printer, X } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/misc";
import { useMounted } from "@/hooks";
import { api, errorMessage } from "@/lib/api";
import { formatDateTime, formatNumber, formatRupiah } from "@/lib/format";
import { waNumber } from "@/lib/utils";
import { useAuth } from "@/stores/auth";
import type { Sale } from "@/types";

interface ReceiptData {
  sale: Sale;
  store: { name: string; address: string; phone: string; logo_url: string | null; header: string; footer: string; paper: "58" | "80"; tax_name: string };
}

function Row({ left, right, bold }: { left: React.ReactNode; right: React.ReactNode; bold?: boolean }) {
  return (
    <div className={`flex justify-between gap-2 ${bold ? "font-bold" : ""}`}>
      <span>{left}</span>
      <span className="text-right tabular-nums">{right}</span>
    </div>
  );
}

function Receipt() {
  const params = useSearchParams();
  const id = params.get("id");
  const autoPrint = params.get("print") === "1";
  const token = useAuth((s) => s.token);
  const hydrated = useAuth((s) => s.hydrated);
  const [paper, setPaper] = useState<"58" | "80" | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ["receipt", id],
    queryFn: async () => (await api.get<{ data: ReceiptData }>(`/sales/${id}/receipt`)).data.data,
    enabled: !!id && hydrated && !!token,
  });
  const size = paper ?? data?.store.paper ?? "58";

  useEffect(() => {
    if (data && autoPrint) {
      const t = setTimeout(() => window.print(), 400);
      return () => clearTimeout(t);
    }
  }, [data, autoPrint]);

  if (hydrated && !token) return <p className="p-6 text-center text-sm">Silakan login terlebih dahulu.</p>;
  if (isLoading || !hydrated)
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <Spinner />
      </div>
    );
  if (error || !data) return <p className="p-6 text-center text-sm text-destructive">{errorMessage(error, "Struk tidak ditemukan.")}</p>;

  const { sale, store } = data;
  const width = size === "80" ? "80mm" : "58mm";
  const phone = sale.customer?.phone;
  const waText = encodeURIComponent(
    [
      `*${store.name}*`,
      `No: ${sale.invoice_number}`,
      formatDateTime(sale.sold_at),
      "",
      ...(sale.items ?? []).map((i) => `${i.product_name} x${i.qty} = ${formatRupiah(i.subtotal)}`),
      "",
      `Total: ${formatRupiah(sale.grand_total)}`,
      `Bayar: ${formatRupiah(sale.paid_amount)}`,
      `Kembali: ${formatRupiah(sale.change_amount)}`,
      "",
      store.footer,
    ].join("\n"),
  );

  return (
    <div className="min-h-dvh bg-muted py-6 print:bg-white print:py-0">
      <style>{`@media print { @page { size: ${width} auto; margin: 0; } }`}</style>
      <div className="no-print mx-auto mb-4 flex max-w-md flex-wrap items-center justify-center gap-2 px-4">
        <div className="flex overflow-hidden rounded-lg border bg-card" role="group" aria-label="Ukuran kertas">
          {(["58", "80"] as const).map((p) => (
            <button key={p} type="button" onClick={() => setPaper(p)} className={`cursor-pointer px-3 py-1.5 text-sm ${size === p ? "bg-primary text-primary-foreground" : "hover:bg-accent"}`}>
              {p}mm
            </button>
          ))}
        </div>
        <Button size="sm" onClick={() => window.print()}>
          <Printer /> Cetak
        </Button>
        <Button size="sm" variant="outline" asChild>
          <a href={`https://wa.me/${phone ? waNumber(phone) : ""}?text=${waText}`} target="_blank" rel="noreferrer">
            <MessageCircle /> WhatsApp
          </a>
        </Button>
        <Button size="sm" variant="ghost" onClick={() => window.close()}>
          <X /> Tutup
        </Button>
      </div>

      <div
        className="receipt mx-auto bg-white p-3 font-mono text-black shadow-lg"
        style={{ width, fontSize: size === "80" ? "12px" : "10.5px", lineHeight: 1.35 }}
      >
        <div className="text-center">
          {store.logo_url && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={store.logo_url} alt="" className="mx-auto mb-1 h-12 w-auto object-contain grayscale" />
          )}
          <p className="text-[1.2em] font-bold uppercase">{store.name}</p>
          {store.address && <p>{store.address}</p>}
          {store.phone && <p>Telp. {store.phone}</p>}
          {store.header && <p className="mt-1">{store.header}</p>}
        </div>
        <div className="my-2 border-t border-dashed border-black" />
        <Row left="No" right={sale.invoice_number} />
        <Row left="Tanggal" right={formatDateTime(sale.sold_at)} />
        <Row left="Kasir" right={sale.user?.name} />
        {sale.customer && <Row left="Pelanggan" right={sale.customer.name} />}
        <div className="my-2 border-t border-dashed border-black" />
        {sale.items?.map((i) => (
          <div key={i.id} className="mb-1">
            <p>{i.product_name}</p>
            <Row left={`  ${formatNumber(i.qty)} x ${formatNumber(i.unit_price)}`} right={formatNumber(i.qty * i.unit_price)} />
            {i.discount_amount > 0 && <Row left="  Diskon" right={`-${formatNumber(i.discount_amount)}`} />}
            {i.note && <p className="pl-2 italic">* {i.note}</p>}
          </div>
        ))}
        <div className="my-2 border-t border-dashed border-black" />
        <Row left="Subtotal" right={formatNumber(sale.subtotal)} />
        {sale.discount_amount > 0 && <Row left={`Diskon${sale.discount_type === "percent" ? ` ${sale.discount_value}%` : ""}`} right={`-${formatNumber(sale.discount_amount)}`} />}
        {sale.tax_amount > 0 && <Row left={`${store.tax_name} ${sale.tax_rate}%${sale.tax_inclusive ? " (incl.)" : ""}`} right={formatNumber(sale.tax_amount)} />}
        <Row left="TOTAL" right={formatRupiah(sale.grand_total)} bold />
        <div className="my-2 border-t border-dashed border-black" />
        {sale.payments?.map((p) => <Row key={p.id} left={p.method_label} right={formatNumber(p.amount)} />)}
        <Row left="Kembali" right={formatNumber(sale.change_amount)} bold />
        {sale.status === "void" && <p className="mt-2 border border-black py-1 text-center font-bold">*** DIBATALKAN (VOID) ***</p>}
        {sale.refunded_amount > 0 && <Row left="Diretur" right={`-${formatNumber(sale.refunded_amount)}`} />}
        <div className="my-2 border-t border-dashed border-black" />
        <p className="whitespace-pre-line text-center">{store.footer}</p>
        <p className="mt-2 text-center text-[0.85em]">Dicetak {formatDateTime(new Date())}</p>
      </div>
    </div>
  );
}

/** /struk/?id=123&print=1 — halaman cetak struk thermal 58/80mm */
export default function StrukPage() {
  const mounted = useMounted();
  return (
    <Suspense
      fallback={
        <div className="flex min-h-dvh items-center justify-center">
          <Spinner />
        </div>
      }
    >
      {mounted ? <Receipt /> : null}
    </Suspense>
  );
}
