import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center p-6 text-center">
      <p className="bg-gradient-to-br from-primary to-[oklch(0.6_0.2_300)] bg-clip-text text-7xl font-black text-transparent">404</p>
      <h1 className="mt-4 text-xl font-bold">Halaman tidak ditemukan</h1>
      <p className="mt-2 max-w-sm text-sm text-muted-foreground">Halaman yang Anda cari tidak ada atau sudah dipindahkan.</p>
      <Link href="/" className="mt-6 inline-flex h-10 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:brightness-110">
        Kembali ke beranda
      </Link>
    </div>
  );
}
