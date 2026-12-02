"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

/** manual = cetak saat tombol Print ditekan; auto = langsung cetak setelah pembayaran berhasil. */
export type PrintMode = "manual" | "auto";

/**
 * dialog = jendela struk + dialog print browser (cara lama, cadangan)
 * serial = langsung ke printer lewat Web Serial (Bluetooth klasik / USB, Chrome/Edge komputer)
 * bluetooth = langsung lewat Web Bluetooth (printer BLE, Chrome)
 * rawbt = kirim ke aplikasi RawBT (Android)
 */
export type PrintMethod = "dialog" | "serial" | "bluetooth" | "rawbt";

export interface PrinterSettings {
  mode: PrintMode;
  method: PrintMethod;
  /** "store" = ikut Pengaturan Toko */
  paper: "store" | "58" | "80";
  copies: number;
  /** baris kosong di akhir struk agar mudah disobek */
  feedLines: number;
  /** kirim perintah potong kertas (printer dengan auto-cutter) */
  cut: boolean;
  /** cetak logo toko (bila diaktifkan di Pengaturan Toko) */
  printLogo: boolean;
  /** nama printer terakhir yang dipilih (hanya tampilan) */
  deviceName: string | null;
  /** id perangkat Web Bluetooth, untuk menyambung ulang tanpa memilih lagi */
  bleDeviceId: string | null;
}

interface PrinterState extends PrinterSettings {
  set: (patch: Partial<PrinterSettings>) => void;
}

export const PRINTER_DEFAULTS: PrinterSettings = {
  mode: "manual",
  method: "dialog",
  paper: "store",
  copies: 1,
  feedLines: 4,
  cut: false,
  printLogo: true,
  deviceName: null,
  bleDeviceId: null,
};

/** Pengaturan printer disimpan per perangkat (localStorage), karena tiap kasir bisa memakai printer berbeda. */
export const usePrinter = create<PrinterState>()(
  persist(
    (set) => ({
      ...PRINTER_DEFAULTS,
      set: (patch) => set(patch),
    }),
    { name: "pos-printer", storage: createJSONStorage(() => localStorage) },
  ),
);

export function printerSettings(): PrinterSettings {
  const st = usePrinter.getState();
  return Object.fromEntries((Object.keys(PRINTER_DEFAULTS) as (keyof PrinterSettings)[]).map((k) => [k, st[k]])) as unknown as PrinterSettings;
}
