"use client";

import * as React from "react";
import { toast } from "sonner";
import { errorMessage } from "@/lib/api";
import { openPrintDialog, pickPrinter, PrinterError, printSaleDirect } from "@/lib/printer";
import { printerSettings, usePrinter } from "@/stores/printer";

/**
 * Cetak struk sesuai Pengaturan → Printer Struk di perangkat ini.
 * - metode "dialog": buka halaman struk + dialog print (cara lama)
 * - metode langsung: struk dikirim ke printer tanpa dialog
 * Bila gagal, muncul tombol "Coba lagi"/"Hubungkan" dan "Lewat dialog" agar transaksi tidak terhambat.
 */
export async function printReceipt(saleId: number | string, onBusy?: (busy: boolean) => void): Promise<void> {
  const settings = printerSettings();
  if (settings.method === "dialog") {
    if (!openPrintDialog(saleId)) toast.error("Jendela struk diblokir browser. Izinkan pop-up untuk situs ini.");
    return;
  }
  onBusy?.(true);
  const id = toast.loading("Mencetak struk...");
  try {
    await printSaleDirect(saleId, settings);
    toast.success(settings.method === "rawbt" ? "Struk dikirim ke RawBT." : "Struk dicetak.", { id });
  } catch (e) {
    const needPick = e instanceof PrinterError && e.code === "need-pick";
    toast.error(e instanceof PrinterError ? e.message : errorMessage(e, "Gagal mencetak struk."), {
      id,
      duration: 10000,
      action: {
        label: needPick ? "Hubungkan" : "Coba lagi",
        onClick: async () => {
          if (needPick) {
            try {
              usePrinter.getState().set(await pickPrinter(settings.method));
            } catch (err) {
              toast.error(err instanceof Error ? err.message : "Gagal menghubungkan printer.");
              return;
            }
          }
          void printReceipt(saleId, onBusy);
        },
      },
      cancel: { label: "Lewat dialog", onClick: () => openPrintDialog(saleId) },
    });
  } finally {
    onBusy?.(false);
  }
}

export function usePrintReceipt() {
  const mode = usePrinter((s) => s.mode);
  const [printing, setPrinting] = React.useState(false);
  const print = React.useCallback((saleId: number | string) => printReceipt(saleId, setPrinting), []);
  return { print, printing, auto: mode === "auto" };
}
