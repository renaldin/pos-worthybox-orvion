"use client";

import { Bluetooth, CheckCircle2, ExternalLink, Hand, Info, Printer, Zap } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { PageContainer, PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Field, NumberStepper, Select, Switch } from "@/components/ui/form";
import { Badge, Card, CardBody, CardHeader, Spinner } from "@/components/ui/misc";
import { useMounted, useSettings } from "@/hooks";
import { availableMethods, buildTestPage, METHOD_INFO, pickPrinter, PrinterError, RAWBT_PLAY_URL, sendBytes } from "@/lib/printer";
import { cn } from "@/lib/utils";
import { type PrintMethod, type PrintMode, printerSettings, usePrinter } from "@/stores/printer";
import type { ReceiptData } from "@/types";

const METHODS: PrintMethod[] = ["serial", "rawbt", "bluetooth", "dialog"];

function Choice({ active, disabled, onClick, title, hint, icon: Icon, badge }: { active: boolean; disabled?: boolean; onClick: () => void; title: string; hint: string; icon?: React.ComponentType<{ className?: string }>; badge?: React.ReactNode }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={active}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex w-full cursor-pointer gap-3 rounded-xl border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50",
        active ? "border-primary bg-primary-soft ring-2 ring-primary/20" : "bg-card hover:bg-accent",
      )}
    >
      {Icon && <Icon className={cn("mt-0.5 size-5 shrink-0", active ? "text-primary" : "text-muted-foreground")} />}
      <span className="min-w-0 flex-1">
        <span className={cn("flex flex-wrap items-center gap-2 text-sm font-medium", active && "text-primary")}>
          {title} {badge}
        </span>
        <span className="mt-0.5 block text-xs text-muted-foreground">{hint}</span>
      </span>
      {active && <CheckCircle2 className="size-5 shrink-0 text-primary" />}
    </button>
  );
}

function Guide({ method }: { method: PrintMethod }) {
  if (method === "serial")
    return (
      <ol className="list-decimal space-y-1.5 pl-5 text-sm text-muted-foreground">
        <li>Nyalakan printer. Di Windows buka <b>Settings → Bluetooth &amp; devices → Add device</b>, pilih <b>MP58</b> (PIN biasanya <code>0000</code> atau <code>1234</code>).</li>
        <li>Klik <b>Pilih Printer</b> di atas. Pilih printer Bluetooth-nya, atau port <b>&quot;Standard Serial over Bluetooth link (COMx)&quot;</b> bila yang muncul berupa COM port.</li>
        <li>
          Bila tidak ada pilihan sama sekali: buka <b>Control Panel → Devices and Printers → klik kanan printer → Properties → Services</b>, centang <b>Serial Port (SPP)</b>, lalu ulangi.
        </li>
        <li>Klik <b>Tes Print</b>. Izin browser diingat, jadi selanjutnya cukup tekan Print.</li>
      </ol>
    );
  if (method === "rawbt")
    return (
      <ol className="list-decimal space-y-1.5 pl-5 text-sm text-muted-foreground">
        <li>Pairing printer di <b>Pengaturan HP → Bluetooth</b> (PIN biasanya <code>0000</code> atau <code>1234</code>).</li>
        <li>
          Install aplikasi{" "}
          <a href={RAWBT_PLAY_URL} target="_blank" rel="noreferrer" className="font-medium text-primary underline">
            RawBT
          </a>{" "}
          dari Play Store (gratis).
        </li>
        <li>Buka RawBT → <b>Settings → Connection method: Bluetooth</b> → pilih printer MP58. Driver: <b>ESC/POS</b>, kertas 58 mm.</li>
        <li>Di RawBT aktifkan opsi tanpa konfirmasi (mis. <b>&quot;Print without preview&quot;</b>) agar struk langsung keluar.</li>
        <li>Kembali ke sini, klik <b>Tes Print</b>. Saat pertama kali Chrome bisa bertanya &quot;Buka dengan RawBT?&quot; — pilih <b>Selalu</b>.</li>
      </ol>
    );
  if (method === "bluetooth")
    return (
      <ol className="list-decimal space-y-1.5 pl-5 text-sm text-muted-foreground">
        <li>Hanya untuk printer yang mendukung <b>Bluetooth Low Energy (BLE)</b>. Bila printer tidak muncul di daftar, gunakan metode lain.</li>
        <li>Klik <b>Pilih Printer</b>, pilih printer, lalu <b>Tes Print</b>.</li>
        <li>Setelah halaman dimuat ulang, browser kadang meminta memilih printer lagi — tekan tombol <b>Hubungkan</b> yang muncul saat mencetak.</li>
      </ol>
    );
  return <p className="text-sm text-muted-foreground">Struk dibuka di jendela baru lalu dialog print browser muncul. Pilih printer di dialog tersebut. Cocok sebagai cadangan atau untuk printer yang terpasang sebagai printer Windows.</p>;
}

export default function PrinterSettingsPage() {
  const mounted = useMounted();
  const s = usePrinter();
  const { data: settings } = useSettings();
  const [busy, setBusy] = React.useState<"pick" | "test" | null>(null);
  const avail = React.useMemo(() => (mounted ? availableMethods() : null), [mounted]);

  if (!mounted || !avail)
    return (
      <div className="flex justify-center py-20">
        <Spinner />
      </div>
    );

  const needsDevice = s.method === "serial" || s.method === "bluetooth";
  const unsupported = !avail[s.method];

  const pick = async () => {
    setBusy("pick");
    try {
      const res = await pickPrinter(s.method);
      s.set(res);
      toast.success(`Printer terhubung: ${res.deviceName}`);
    } catch (e) {
      if (!(e instanceof PrinterError && e.code === "cancelled")) toast.error(e instanceof Error ? e.message : "Gagal memilih printer.");
    } finally {
      setBusy(null);
    }
  };

  const test = async () => {
    if (s.method === "dialog") {
      toast.info("Metode dialog: cetak dari tombol Cetak Struk di transaksi, lalu pilih printer di dialog print.");
      return;
    }
    setBusy("test");
    try {
      const store: ReceiptData["store"] = {
        name: settings?.store_name ?? "Toko",
        address: settings?.store_address ?? "",
        phone: settings?.store_phone ?? "",
        logo_url: settings?.receipt_show_logo ? settings.store_logo_url : null,
        header: settings?.receipt_header ?? "",
        footer: "",
        paper: settings?.receipt_paper ?? "58",
        tax_name: settings?.tax_name ?? "",
      };
      await sendBytes(await buildTestPage(store, printerSettings()), printerSettings());
      toast.success(s.method === "rawbt" ? "Tes print dikirim ke RawBT." : "Tes print terkirim. Periksa printer.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Tes print gagal.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <PageContainer className="max-w-3xl">
      <PageHeader title="Printer Struk" description="Atur cara mencetak struk di perangkat ini. Pengaturan disimpan per perangkat/browser, jadi setiap kasir bisa memakai printernya sendiri." />

      <div className="space-y-6">
        <Card>
          <CardHeader title="Mode Cetak" description="Kapan struk dicetak setelah transaksi." />
          <CardBody className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Mode cetak">
            {(
              [
                { value: "manual", title: "Print Manual", hint: "Struk dicetak saat tombol Cetak Struk ditekan.", icon: Hand },
                { value: "auto", title: "Print Otomatis", hint: "Struk langsung dicetak begitu pembayaran berhasil.", icon: Zap },
              ] as { value: PrintMode; title: string; hint: string; icon: typeof Hand }[]
            ).map((m) => (
              <Choice key={m.value} active={s.mode === m.value} onClick={() => s.set({ mode: m.value })} title={m.title} hint={m.hint} icon={m.icon} />
            ))}
            {s.mode === "auto" && s.method === "dialog" && (
              <p className="rounded-lg bg-warning-soft px-3 py-2 text-xs sm:col-span-2">Dengan metode dialog, mode otomatis tetap membuka dialog print. Untuk benar-benar langsung keluar, pilih metode cetak langsung di bawah.</p>
            )}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Metode Koneksi" description="Metode yang tidak didukung perangkat/browser ini tidak bisa dipilih." />
          <CardBody className="space-y-2" role="radiogroup" aria-label="Metode koneksi">
            {METHODS.map((m) => (
              <Choice
                key={m}
                active={s.method === m}
                disabled={!avail[m] && s.method !== m}
                onClick={() => s.set({ method: m, deviceName: null, bleDeviceId: null })}
                title={METHOD_INFO[m].label}
                hint={METHOD_INFO[m].hint}
                icon={m === "dialog" ? Printer : Bluetooth}
                badge={!avail[m] ? <Badge variant="muted">Tidak didukung di sini</Badge> : m !== "dialog" ? <Badge variant="success">Langsung print</Badge> : null}
              />
            ))}
          </CardBody>
        </Card>

        <Card>
          <CardHeader title="Printer" />
          <CardBody className="space-y-4">
            {unsupported && <p className="rounded-lg bg-destructive-soft px-3 py-2 text-sm text-destructive">Metode ini tidak didukung di perangkat/browser ini. Pilih metode lain.</p>}
            {needsDevice && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3">
                <div className="text-sm">
                  <p className="text-muted-foreground">Printer terpilih</p>
                  <p className="font-medium">{s.deviceName ?? "Belum dipilih"}</p>
                </div>
                <Button variant="outline" onClick={pick} loading={busy === "pick"} disabled={unsupported}>
                  <Bluetooth /> {s.deviceName ? "Ganti Printer" : "Pilih Printer"}
                </Button>
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Ukuran kertas" htmlFor="pr-paper">
                <Select id="pr-paper" value={s.paper} onChange={(e) => s.set({ paper: e.target.value as typeof s.paper })}>
                  <option value="store">Ikut Profil Toko ({settings?.receipt_paper ?? "58"} mm)</option>
                  <option value="58">58 mm (32 karakter)</option>
                  <option value="80">80 mm (48 karakter)</option>
                </Select>
              </Field>
              <Field label="Jumlah salinan" htmlFor="pr-copies">
                <NumberStepper id="pr-copies" min={1} max={5} value={s.copies} onChange={(v) => s.set({ copies: v })} suffix="lembar" aria-label="jumlah salinan" />
              </Field>
              <Field label="Baris kosong di akhir" htmlFor="pr-feed" hint="Agar struk mudah disobek.">
                <NumberStepper id="pr-feed" min={0} max={10} value={s.feedLines} onChange={(v) => s.set({ feedLines: v })} suffix="baris" aria-label="baris kosong" />
              </Field>
              <div className="space-y-3 pt-1">
                <label className="flex items-center justify-between gap-3">
                  <span className="text-sm">
                    Cetak logo toko
                    <span className="block text-xs text-muted-foreground">Bila logo diaktifkan di Profil Toko.</span>
                  </span>
                  <Switch checked={s.printLogo} onCheckedChange={(v) => s.set({ printLogo: v })} label="Cetak logo toko" />
                </label>
                <label className="flex items-center justify-between gap-3">
                  <span className="text-sm">
                    Potong kertas otomatis
                    <span className="block text-xs text-muted-foreground">Hanya printer dengan auto-cutter (MP58 tidak punya).</span>
                  </span>
                  <Switch checked={s.cut} onCheckedChange={(v) => s.set({ cut: v })} label="Potong kertas otomatis" />
                </label>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 border-t pt-4">
              <Button onClick={test} loading={busy === "test"} disabled={unsupported || (needsDevice && !s.deviceName)}>
                <Printer /> Tes Print
              </Button>
              {s.method === "dialog" && (
                <Button variant="outline" asChild>
                  <a href="/transaksi/">
                    <ExternalLink /> Buka Riwayat Transaksi
                  </a>
                </Button>
              )}
            </div>
          </CardBody>
        </Card>

        <Card>
          <CardHeader title={<span className="flex items-center gap-2"><Info className="size-4" /> Cara menyiapkan — {METHOD_INFO[s.method].label}</span>} />
          <CardBody>
            <Guide method={s.method} />
            {s.method !== "dialog" && (
              <p className="mt-4 text-xs text-muted-foreground">
                Bila suatu saat printer gagal (mati/di luar jangkauan), muncul tombol <b>Coba lagi</b> dan <b>Lewat dialog</b> sehingga transaksi tetap bisa jalan. Struk lama bisa dicetak ulang dari Riwayat Transaksi.
              </p>
            )}
          </CardBody>
        </Card>
      </div>
    </PageContainer>
  );
}

