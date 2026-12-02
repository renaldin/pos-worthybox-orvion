/**
 * Cara mengirim byte ESC/POS ke printer dari browser:
 * - Web Serial  : Chrome/Edge komputer. Printer Bluetooth klasik (SPP) atau USB. Izin diingat browser → sekali pilih.
 * - Web Bluetooth: Chrome (komputer/Android) untuk printer yang mendukung BLE. Setelah halaman dimuat ulang
 *                  kadang perlu memilih printer lagi (keterbatasan browser).
 * - RawBT       : Android. Data dikirim ke aplikasi RawBT yang meneruskannya ke printer Bluetooth.
 */

export class PrinterError extends Error {
  constructor(
    message: string,
    /** need-pick = printer belum dipilih / perlu dipilih ulang (butuh klik pengguna) */
    readonly code: "need-pick" | "unsupported" | "failed" | "cancelled" = "failed",
  ) {
    super(message);
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function nav(): Record<string, unknown> | null {
  return typeof navigator === "undefined" ? null : (navigator as unknown as Record<string, unknown>);
}

const secure = () => typeof window !== "undefined" && window.isSecureContext;

export const isAndroid = () => typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent);

export const support = {
  serial: () => secure() && !!nav()?.serial,
  bluetooth: () => secure() && !!nav()?.bluetooth,
  rawbt: () => isAndroid(),
};

function isCancel(e: unknown) {
  return e instanceof DOMException && (e.name === "NotFoundError" || e.name === "AbortError");
}

// ------------------------------------------------------------------ Web Serial

interface SerialPortLike {
  open(o: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  writable: WritableStream<Uint8Array> | null;
  getInfo(): { usbVendorId?: number; usbProductId?: number; bluetoothServiceClassId?: number | string };
  forget?: () => Promise<void>;
}
interface SerialLike {
  requestPort(o?: { filters?: unknown[]; allowedBluetoothServiceClassIds?: (string | number)[] }): Promise<SerialPortLike>;
  getPorts(): Promise<SerialPortLike[]>;
}

/** UUID profil Serial Port (SPP) Bluetooth klasik — dipakai printer thermal Bluetooth pada umumnya. */
const SPP_UUID = "00001101-0000-1000-8000-00805f9b34fb";

const serialApi = () => nav()?.serial as SerialLike | undefined;
let openPort: SerialPortLike | null = null;

function describePort(p: SerialPortLike): string {
  const info = p.getInfo();
  if (info.bluetoothServiceClassId) return "Printer Bluetooth (Serial)";
  if (info.usbVendorId) return `Printer USB (${info.usbVendorId.toString(16).padStart(4, "0")}:${(info.usbProductId ?? 0).toString(16).padStart(4, "0")})`;
  return "Port serial (COM)";
}

export async function pickSerial(): Promise<string> {
  const api = serialApi();
  if (!api) throw new PrinterError("Browser ini tidak mendukung Web Serial. Gunakan Chrome atau Edge di komputer.", "unsupported");
  let port: SerialPortLike;
  try {
    port = await api.requestPort({ allowedBluetoothServiceClassIds: [SPP_UUID] });
  } catch (e) {
    if (isCancel(e)) throw new PrinterError("Pemilihan printer dibatalkan.", "cancelled");
    throw e;
  }
  // Hanya simpan izin untuk satu printer agar pemilihan berikutnya otomatis
  for (const p of await api.getPorts()) if (p !== port) await p.forget?.().catch(() => {});
  if (openPort && openPort !== port) await closeSerial();
  return describePort(port);
}

async function closeSerial() {
  const p = openPort;
  openPort = null;
  await p?.close().catch(() => {});
}

async function writeSerialOnce(data: Uint8Array) {
  const api = serialApi();
  if (!api) throw new PrinterError("Browser ini tidak mendukung Web Serial.", "unsupported");
  if (!openPort) {
    const [port] = await api.getPorts();
    if (!port) throw new PrinterError("Printer belum dipilih. Buka Pengaturan → Printer Struk, lalu pilih printer.", "need-pick");
    try {
      await port.open({ baudRate: 9600 });
    } catch (e) {
      // Port sudah terbuka di tab ini → tetap bisa dipakai
      if (!(e instanceof DOMException && e.name === "InvalidStateError")) throw e;
    }
    openPort = port;
  }
  const writer = openPort.writable?.getWriter();
  if (!writer) throw new Error("Port printer tidak bisa ditulisi.");
  try {
    for (let i = 0; i < data.length; i += 512) await writer.write(data.subarray(i, i + 512));
  } finally {
    writer.releaseLock();
  }
}

export async function writeSerial(data: Uint8Array) {
  try {
    await writeSerialOnce(data);
  } catch (e) {
    if (e instanceof PrinterError) throw e;
    // Sambungan putus (printer dimatikan lalu dinyalakan lagi) → buka ulang sekali
    await closeSerial();
    try {
      await writeSerialOnce(data);
    } catch (e2) {
      await closeSerial();
      if (e2 instanceof PrinterError) throw e2;
      throw new PrinterError("Printer tidak terhubung. Pastikan printer menyala dan sudah di-pairing.", "failed");
    }
  }
}

// ------------------------------------------------------------------ Web Bluetooth (BLE)

interface BleCharacteristic {
  properties: { write: boolean; writeWithoutResponse: boolean };
  writeValueWithResponse?(v: BufferSource): Promise<void>;
  writeValueWithoutResponse?(v: BufferSource): Promise<void>;
  writeValue(v: BufferSource): Promise<void>;
}
interface BleDevice {
  id: string;
  name?: string;
  gatt?: {
    connected: boolean;
    connect(): Promise<{ getPrimaryService(uuid: string): Promise<{ getCharacteristics(): Promise<BleCharacteristic[]> }> }>;
    disconnect(): void;
  };
}
interface BluetoothLike {
  requestDevice(o: { acceptAllDevices?: boolean; optionalServices?: string[] }): Promise<BleDevice>;
  getDevices?: () => Promise<BleDevice[]>;
}

/** Service BLE yang umum dipakai printer thermal murah (berbagai chip). */
const BLE_SERVICES = [
  "000018f0-0000-1000-8000-00805f9b34fb",
  "e7810a71-73ae-499d-8c15-faa9aef0c3f2",
  "49535343-fe7d-4ae5-8fa9-9fafd205e455",
  "0000ff00-0000-1000-8000-00805f9b34fb",
  "0000ffe0-0000-1000-8000-00805f9b34fb",
  "0000fee7-0000-1000-8000-00805f9b34fb",
  "0000af30-0000-1000-8000-00805f9b34fb",
];

const bleApi = () => nav()?.bluetooth as BluetoothLike | undefined;
let bleDevice: BleDevice | null = null;
let bleChar: BleCharacteristic | null = null;

async function connectBle(device: BleDevice): Promise<BleCharacteristic> {
  if (!device.gatt) throw new PrinterError("Perangkat ini bukan printer BLE.", "failed");
  const server = await device.gatt.connect();
  for (const uuid of BLE_SERVICES) {
    try {
      const service = await server.getPrimaryService(uuid);
      const ch = (await service.getCharacteristics()).find((c) => c.properties.writeWithoutResponse || c.properties.write);
      if (ch) return ch;
    } catch {
      // service tidak ada di printer ini → coba berikutnya
    }
  }
  device.gatt.disconnect();
  throw new PrinterError("Printer tidak dikenali sebagai printer BLE. Gunakan metode lain (Web Serial / RawBT).", "failed");
}

export async function pickBluetooth(): Promise<{ name: string; id: string }> {
  const api = bleApi();
  if (!api) throw new PrinterError("Browser ini tidak mendukung Web Bluetooth. Gunakan Chrome.", "unsupported");
  let device: BleDevice;
  try {
    device = await api.requestDevice({ acceptAllDevices: true, optionalServices: BLE_SERVICES });
  } catch (e) {
    if (isCancel(e)) throw new PrinterError("Pemilihan printer dibatalkan.", "cancelled");
    throw e;
  }
  if (bleDevice && bleDevice !== device) bleDevice.gatt?.disconnect();
  bleChar = await connectBle(device);
  bleDevice = device;
  return { name: device.name || "Printer Bluetooth", id: device.id };
}

export async function writeBluetooth(data: Uint8Array, savedId: string | null) {
  const api = bleApi();
  if (!api) throw new PrinterError("Browser ini tidak mendukung Web Bluetooth.", "unsupported");
  if (!bleDevice && savedId && api.getDevices) {
    // Chrome versi baru bisa mengingat printer tanpa perlu memilih ulang
    bleDevice = (await api.getDevices().catch(() => [])).find((d) => d.id === savedId) ?? null;
  }
  if (!bleDevice) throw new PrinterError("Hubungkan printer Bluetooth terlebih dahulu (perlu dipilih ulang setelah halaman dimuat ulang).", "need-pick");
  try {
    if (!bleChar || !bleDevice.gatt?.connected) bleChar = await connectBle(bleDevice);
    const ch = bleChar;
    const noResp = ch.properties.writeWithoutResponse && !!ch.writeValueWithoutResponse;
    const size = noResp ? 100 : 180;
    for (let i = 0; i < data.length; i += size) {
      const part = data.slice(i, i + size);
      if (noResp) {
        await ch.writeValueWithoutResponse!(part);
        await sleep(15); // beri waktu buffer printer
      } else if (ch.writeValueWithResponse) await ch.writeValueWithResponse(part);
      else await ch.writeValue(part);
    }
  } catch (e) {
    bleChar = null;
    if (e instanceof PrinterError) throw e;
    throw new PrinterError("Printer Bluetooth tidak terhubung. Pastikan printer menyala dan dekat dengan perangkat.", "failed");
  }
}

// ------------------------------------------------------------------ RawBT (Android)

function toBase64(data: Uint8Array): string {
  let s = "";
  for (let i = 0; i < data.length; i += 0x8000) s += String.fromCharCode(...data.subarray(i, i + 0x8000));
  return btoa(s);
}

export const RAWBT_PLAY_URL = "https://play.google.com/store/apps/details?id=ru.a402d.rawbtprinter";

/** Kirim ke aplikasi RawBT. Bila RawBT belum terpasang, Android membuka halaman Play Store-nya. */
export function sendRawBt(data: Uint8Array) {
  if (!isAndroid()) throw new PrinterError("RawBT hanya tersedia di HP/tablet Android.", "unsupported");
  window.location.href = `intent:base64,${toBase64(data)}#Intent;scheme=rawbt;package=ru.a402d.rawbtprinter;end;`;
}
