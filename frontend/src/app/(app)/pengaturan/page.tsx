"use client";

import { ChevronRight } from "lucide-react";
import Link from "next/link";
import { NAV } from "@/components/layout/nav";
import { PageContainer, PageHeader } from "@/components/layout/page-header";
import { Card } from "@/components/ui/misc";
import { useAuth } from "@/stores/auth";

export default function PengaturanPage() {
  const can = useAuth((s) => s.can);
  useAuth((s) => s.user);
  const items = NAV.find((g) => g.label === "Pengaturan")!.items.filter((i) => !i.permission || can(i.permission));
  return (
    <PageContainer className="max-w-3xl">
      <PageHeader title="Pengaturan" description="Konfigurasi toko, pengguna, dan keamanan." />
      <Card className="divide-y">
        {items.map((i) => (
          <Link key={i.href} href={i.href} className="flex items-center gap-4 px-5 py-4 hover:bg-muted/40">
            <span className="flex size-10 items-center justify-center rounded-xl bg-primary-soft text-primary">
              <i.icon className="size-5" />
            </span>
            <span className="flex-1 font-medium">{i.label}</span>
            <ChevronRight className="size-4 text-muted-foreground" />
          </Link>
        ))}
      </Card>
    </PageContainer>
  );
}
