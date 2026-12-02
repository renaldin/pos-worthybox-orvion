import { api } from "@/lib/api";
import { formatDate, formatNumber, formatRupiah } from "@/lib/format";
import type { PrintMethod, PrinterSettings } from "@/stores/printer";
import type { ReceiptData } from "@/types";
import { EscPos, loadRaster, paperSpec } from "./escpos";
import { PrinterError, pickBluetooth, pickSerial, sendRawBt, support, writeBluetooth, writeSerial } from "./transports";

export { PrinterError, RAWBT_PLAY_URL, isAndroid } from "./transports";

export const METHOD_INFO: Record<PrintMethod, { label: string; hint: string }> = {
  dialog: { label: "Dialog print browser", hint: "Membuka halaman struk lalu dialog print. Bisa di semua perangkat (cara lama)." },
  serial: { label: "Langsung – Bluetooth/USB (komputer)", hint: "Chrome/Edge di komputer. Printer Bluetooth di-pairing ke Windows, pilih sekali, izin diingat." },
  bluetooth: { label: "Langsung – Bluetooth BLE", hint: "Chrome. Hanya untuk printer yang mendukung BLE; setelah halaman dimuat ulang mungkin perlu memilih ulang." },
  rawbt: { label: "Lewat aplikasi RawBT (Android)", hint: "Chrome di HP Android + aplikasi gratis RawBT yang terhubung ke printer Bluetooth." },
};

/** Metode yang bisa dipakai di perangkat/browser ini. */
export function availableMethods(): Record<PrintMethod, boolean> {
  return { dialog: true, serial: support.serial(), bluetooth: support.bluetooth(), rawbt: support.rawbt() };
}

export function openPrintDialog(saleId: number | string, auto = true) {
  return window.open(`/struk/?id=${saleId}${auto ? "&print=1" : ""}`, "_blank", "width=420,height=640");
}

// ------------------------------------------------------------------ Susun struk

const dt = (v: string | Date) => formatDate(v, "dd/MM/yyyy HH:mm");

async function header(p: EscPos, store: ReceiptData["store"], settings: PrinterSettings, dots: number) {
  p.align("center");
  if (settings.printLogo && store.logo_url) {
    const img = await loadRaster(store.logo_url, Math.round(dots * 0.6));
    if (img) p.image(img.bits, img.width, img.height).line();
  }
  p.bold(true).tall(true);
  p.para(store.name.toUpperCase(), "center");
  p.tall(false).bold(false);
  if (store.address) p.para(store.address, "center");
  if (store.phone) p.para(`Telp. ${store.phone}`, "center");
  if (store.header) p.para(store.header, "center");
  p.align("left");
}

function finish(p: EscPos, settings: PrinterSettings) {
  p.feed(settings.feedLines);
  if (settings.cut) p.cut();
}

function paperOf(settings: PrinterSettings, store: ReceiptData["store"]) {
  return paperSpec(settings.paper === "store" ? store.paper : settings.paper);
}

export async function buildReceipt({ sale, store }: ReceiptData, settings: PrinterSettings): Promise<Uint8Array> {
  const { cols, dots } = paperOf(settings, store);
  const p = new EscPos(cols);
  await header(p, store, settings, dots);
  p.divider();
  p.lr("No", sale.invoice_number);
  p.lr("Tanggal", dt(sale.sold_at));
  if (sale.user?.name) p.lr("Kasir", sale.user.name);
  if (sale.customer) p.lr("Pelanggan", sale.customer.name);
  p.divider();
  for (const i of sale.items ?? []) {
    p.para(i.product_name);
    p.lr(`  ${formatNumber(i.qty)} x ${formatNumber(i.unit_price)}`, formatNumber(i.qty * i.unit_price));
    if (i.discount_amount > 0) p.lr("  Diskon", `-${formatNumber(i.discount_amount)}`);
    if (i.note) p.para(`  * ${i.note}`);
  }
  p.divider();
  p.lr("Subtotal", formatNumber(sale.subtotal));
  if (sale.discount_amount > 0) p.lr(`Diskon${sale.discount_type === "percent" ? ` ${sale.discount_value}%` : ""}`, `-${formatNumber(sale.discount_amount)}`);
  if (sale.tax_amount > 0) p.lr(`${store.tax_name} ${sale.tax_rate}%${sale.tax_inclusive ? " (incl.)" : ""}`, formatNumber(sale.tax_amount));
  p.bold(true).tall(true).lr("TOTAL", formatRupiah(sale.grand_total)).tall(false).bold(false);
  p.divider();
  for (const pay of sale.payments ?? []) p.lr(pay.method_label, formatNumber(pay.amount));
  p.bold(true).lr("Kembali", formatNumber(sale.change_amount)).bold(false);
  if (sale.status === "void") p.line().bold(true).para("*** DIBATALKAN (VOID) ***", "center").bold(false);
  if (sale.refunded_amount > 0) p.lr("Diretur", `-${formatNumber(sale.refunded_amount)}`);
  p.divider();
  if (store.footer) p.para(store.footer, "center");
  p.para(`Dicetak ${dt(new Date())}`, "center");
  finish(p, settings);
  return p.bytes();
}

export async function buildTestPage(store: ReceiptData["store"], settings: PrinterSettings): Promise<Uint8Array> {
  const { cols, dots } = paperOf(settings, store);
  const p = new EscPos(cols);
  await header(p, store, settings, dots);
  p.divider();
  p.para("TES PRINTER", "center");
  p.lr("Kertas", `${cols === 48 ? 80 : 58} mm (${cols} karakter)`);
  p.lr("Waktu", dt(new Date()));
  p.divider();
  p.line("1234567890".repeat(Math.ceil(cols / 10)).slice(0, cols));
  p.lr("Kiri", "Kanan");
  p.bold(true).lr("TEBAL", "Rp 10.000").bold(false);
  p.divider();
  p.para("Printer siap dipakai.", "center");
  finish(p, settings);
  return p.bytes();
}

function repeat(data: Uint8Array, copies: number): Uint8Array {
  const n = Math.max(1, Math.min(5, copies));
  if (n === 1) return data;
  const out = new Uint8Array(data.length * n);
  for (let i = 0; i < n; i++) out.set(data, i * data.length);
  return out;
}

// ------------------------------------------------------------------ Kirim

export async function sendBytes(data: Uint8Array, settings: PrinterSettings) {
  switch (settings.method) {
    case "serial":
      return writeSerial(data);
    case "bluetooth":
      return writeBluetooth(data, settings.bleDeviceId);
    case "rawbt":
      return sendRawBt(data);
    default:
      throw new PrinterError("Metode dialog tidak mengirim langsung ke printer.", "unsupported");
  }
}

export async function fetchReceipt(saleId: number | string): Promise<ReceiptData> {
  return (await api.get<{ data: ReceiptData }>(`/sales/${saleId}/receipt`)).data.data;
}

/** Cetak struk transaksi langsung ke printer (metode serial/bluetooth/rawbt). */
export async function printSaleDirect(saleId: number | string, settings: PrinterSettings) {
  const data = await fetchReceipt(saleId);
  await sendBytes(repeat(await buildReceipt(data, settings), settings.copies), settings);
}

/** Pilih/hubungkan printer untuk metode serial/bluetooth. Hasil: nama & id perangkat untuk disimpan. */
export async function pickPrinter(method: PrintMethod): Promise<{ deviceName: string; bleDeviceId: string | null }> {
  if (method === "serial") return { deviceName: await pickSerial(), bleDeviceId: null };
  if (method === "bluetooth") {
    const d = await pickBluetooth();
    return { deviceName: d.name, bleDeviceId: d.id };
  }
  throw new PrinterError("Metode ini tidak perlu memilih printer di sini.", "unsupported");
}
