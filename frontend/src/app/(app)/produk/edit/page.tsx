"use client";

import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { PageContainer } from "@/components/layout/page-header";
import { ProductForm } from "@/components/product-form";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { api } from "@/lib/api";
import type { Product } from "@/types";

function Loading() {
  return (
    <PageContainer className="max-w-5xl space-y-4">
      <Skeleton className="h-10 w-64" />
      <Skeleton className="h-80 w-full" />
    </PageContainer>
  );
}

function EditProduct() {
  const id = useSearchParams().get("id");
  const { data, isLoading, isError } = useQuery({
    queryKey: ["product", Number(id)],
    queryFn: async () => (await api.get<{ data: Product }>(`/products/${id}`)).data.data,
    enabled: !!id,
  });
  if (!id || isError) return <EmptyState title="Produk tidak ditemukan" description="Produk mungkin sudah dihapus." className="py-24" />;
  if (isLoading || !data) return <Loading />;
  return <ProductForm key={data.id} product={data} />;
}

/** /produk/edit/?id=12 — query string (bukan dynamic route) agar kompatibel static export */
export default function EditProdukPage() {
  return (
    <Suspense fallback={<Loading />}>
      <EditProduct />
    </Suspense>
  );
}
