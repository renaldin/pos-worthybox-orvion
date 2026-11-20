"use client";

import { DatabaseBackup, Download, Info } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { PageContainer, PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/misc";
import { blobErrorMessage, downloadFile } from "@/lib/api";

export default function BackupPage() {
  const [loading, setLoading] = React.useState(false);
  const run = async () => {
    setLoading(true);
    try {
      await downloadFile("/backup/database", {}, "backup-pos.sql");
      toast.success("Backup database berhasil diunduh.");
    } catch (e) {
      toast.error(await blobErrorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <PageContainer className="max-w-3xl">
      <PageHeader title="Backup Database" description="Unduh salinan seluruh data aplikasi dalam format SQL." />
      <Card>
        <CardHeader title="Backup Manual" />
        <CardBody className="space-y-4">
          <div className="flex items-start gap-4">
            <div className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary">
              <DatabaseBackup className="size-6" />
            </div>
            <p className="text-sm text-muted-foreground">
              File <code>.sql</code> berisi struktur tabel dan seluruh data (produk, transaksi, user, dll). Simpan di tempat aman, misalnya Google Drive.
              File ini bisa di-import kembali melalui <b>phpMyAdmin</b> di cPanel.
            </p>
          </div>
          <Button onClick={run} loading={loading} size="lg">
            <Download /> Unduh Backup Sekarang
          </Button>
        </CardBody>
      </Card>
      <Card className="mt-6">
        <CardHeader title={<span className="flex items-center gap-2"><Info className="size-4" /> Rekomendasi</span>} />
        <CardBody>
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
            <li>Lakukan backup minimal seminggu sekali, dan sebelum update aplikasi.</li>
            <li>Aktifkan juga fitur <b>Backup</b> / <b>JetBackup</b> bawaan cPanel bila tersedia.</li>
            <li>Untuk database besar, gunakan menu <b>phpMyAdmin → Export</b> di cPanel.</li>
            <li>Folder <code>public/uploads</code> (gambar produk & logo) perlu dibackup terpisah lewat File Manager.</li>
          </ul>
        </CardBody>
      </Card>
    </PageContainer>
  );
}
