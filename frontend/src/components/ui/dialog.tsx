"use client";

import { AlertTriangle, X } from "lucide-react";
import { Dialog as D } from "radix-ui";
import * as React from "react";
import { create } from "zustand";
import { cn } from "@/lib/utils";
import { Button } from "./button";
import { Field, Textarea } from "./form";

export function Modal({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  size = "md",
  className,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  children?: React.ReactNode;
  footer?: React.ReactNode;
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
}) {
  const widths = { sm: "max-w-sm", md: "max-w-lg", lg: "max-w-2xl", xl: "max-w-4xl" };
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-overlay backdrop-blur-[2px] data-[state=open]:animate-[fade-in_150ms_ease-out]" />
        <D.Content
          className={cn(
            "fixed left-1/2 top-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col rounded-2xl border bg-card shadow-[var(--shadow-pop)] outline-none data-[state=open]:animate-[pop-in_180ms_cubic-bezier(0.16,1,0.3,1)]",
            widths[size],
            className,
          )}
        >
          <div className="flex items-start justify-between gap-4 border-b px-5 py-4">
            <div>
              <D.Title className="text-base font-semibold">{title}</D.Title>
              {description ? <D.Description className="mt-0.5 text-sm text-muted-foreground">{description}</D.Description> : <D.Description className="sr-only">{String(title)}</D.Description>}
            </div>
            <D.Close asChild>
              <Button variant="ghost" size="icon-sm" aria-label="Tutup">
                <X />
              </Button>
            </D.Close>
          </div>
          <div className="scrollbar-thin flex-1 overflow-y-auto px-5 py-4">{children}</div>
          {footer && <div className="flex flex-wrap justify-end gap-2 border-t px-5 py-3">{footer}</div>}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

/** Drawer samping (untuk sidebar di HP / panel keranjang). */
export function Drawer({
  open,
  onOpenChange,
  side = "left",
  title,
  children,
  className,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  side?: "left" | "right";
  title: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-overlay data-[state=open]:animate-[fade-in_150ms_ease-out]" />
        <D.Content
          className={cn(
            "fixed top-0 z-50 flex h-dvh w-[85vw] max-w-sm flex-col bg-sidebar shadow-[var(--shadow-pop)] outline-none",
            side === "left" ? "left-0 data-[state=open]:animate-[slide-in-left_220ms_cubic-bezier(0.16,1,0.3,1)]" : "right-0 data-[state=open]:animate-[slide-in-right_220ms_cubic-bezier(0.16,1,0.3,1)]",
            className,
          )}
        >
          <D.Title className="sr-only">{title}</D.Title>
          <D.Description className="sr-only">{title}</D.Description>
          {children}
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

// ------------------------------------------------------------------ Konfirmasi global

interface ConfirmOptions {
  title: string;
  description?: React.ReactNode;
  confirmText?: string;
  cancelText?: string;
  variant?: "destructive" | "default";
  /** Wajib isi alasan (void/retur/hapus) */
  requireReason?: boolean;
  reasonLabel?: string;
}

interface ConfirmState {
  options: ConfirmOptions | null;
  resolve: ((v: { confirmed: boolean; reason?: string }) => void) | null;
  open: (o: ConfirmOptions) => Promise<{ confirmed: boolean; reason?: string }>;
  close: (v: { confirmed: boolean; reason?: string }) => void;
}

const useConfirmStore = create<ConfirmState>((set, get) => ({
  options: null,
  resolve: null,
  open: (options) => new Promise((resolve) => set({ options, resolve })),
  close: (v) => {
    get().resolve?.(v);
    set({ options: null, resolve: null });
  },
}));

/** const ok = await confirm({ title: "Hapus produk?" }) */
export async function confirm(options: ConfirmOptions): Promise<boolean> {
  return (await useConfirmStore.getState().open(options)).confirmed;
}

/** Konfirmasi dengan input alasan. Mengembalikan alasan atau null bila batal. */
export async function confirmWithReason(options: Omit<ConfirmOptions, "requireReason">): Promise<string | null> {
  const r = await useConfirmStore.getState().open({ ...options, requireReason: true });
  return r.confirmed ? (r.reason ?? "") : null;
}

export function ConfirmHost() {
  const { options, close } = useConfirmStore();
  const [reason, setReason] = React.useState("");
  const [error, setError] = React.useState("");
  React.useEffect(() => {
    setReason("");
    setError("");
  }, [options]);

  if (!options) return null;
  const destructive = (options.variant ?? "destructive") === "destructive";

  const submit = () => {
    if (options.requireReason && reason.trim().length < 5) {
      setError("Alasan wajib diisi minimal 5 karakter.");
      return;
    }
    close({ confirmed: true, reason: reason.trim() });
  };

  return (
    <Modal
      open
      size="sm"
      onOpenChange={(o) => !o && close({ confirmed: false })}
      title={
        <span className="flex items-center gap-2">
          {destructive && <AlertTriangle className="size-5 text-destructive" />}
          {options.title}
        </span>
      }
      footer={
        <>
          <Button variant="outline" onClick={() => close({ confirmed: false })}>
            {options.cancelText ?? "Batal"}
          </Button>
          <Button variant={destructive ? "destructive" : "default"} onClick={submit} autoFocus={!options.requireReason}>
            {options.confirmText ?? "Ya, lanjutkan"}
          </Button>
        </>
      }
    >
      {options.description && <div className="text-sm text-muted-foreground">{options.description}</div>}
      {options.requireReason && (
        <Field label={options.reasonLabel ?? "Alasan"} required error={error} className="mt-4" htmlFor="confirm-reason">
          <Textarea id="confirm-reason" autoFocus value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Tuliskan alasan..." aria-invalid={!!error} />
        </Field>
      )}
    </Modal>
  );
}
