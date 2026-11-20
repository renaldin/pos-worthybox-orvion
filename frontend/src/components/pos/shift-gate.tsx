"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Clock, PlayCircle } from "lucide-react";
import * as React from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Field, MoneyInput, Textarea } from "@/components/ui/form";
import { Card } from "@/components/ui/misc";
import { api, errorMessage } from "@/lib/api";

/** Form buka shift (dipakai di halaman Kasir & Shift). */
export function OpenShiftForm({ onOpened }: { onOpened?: () => void }) {
  const qc = useQueryClient();
  const [cash, setCash] = React.useState(0);
  const [notes, setNotes] = React.useState("");
  const open = useMutation({
    mutationFn: async () => (await api.post("/shifts/open", { opening_cash: cash, notes: notes || null })).data,
    onSuccess: (res) => {
      toast.success(res.message);
      qc.invalidateQueries({ queryKey: ["me"] });
      qc.invalidateQueries({ queryKey: ["shift-current"] });
      qc.invalidateQueries({ queryKey: ["shifts"] });
      onOpened?.();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        open.mutate();
      }}
      className="space-y-4"
    >
      <Field label="Modal awal (uang di laci kasir)" htmlFor="opening_cash" hint="Jumlah uang tunai yang ada di laci saat shift dimulai.">
        <MoneyInput id="opening_cash" autoFocus value={cash} onValueChange={setCash} className="h-12 text-lg font-semibold" />
      </Field>
      <div className="flex flex-wrap gap-2">
        {[0, 100000, 200000, 300000, 500000].map((v) => (
          <Button key={v} type="button" variant={cash === v ? "soft" : "outline"} size="sm" onClick={() => setCash(v)}>
            {v === 0 ? "Rp 0" : `${v / 1000}rb`}
          </Button>
        ))}
      </div>
      <Field label="Catatan (opsional)" htmlFor="shift_notes">
        <Textarea id="shift_notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
      <Button type="submit" size="lg" className="w-full" loading={open.isPending}>
        <PlayCircle /> Buka Shift
      </Button>
    </form>
  );
}

export function ShiftGate() {
  return (
    <div className="flex min-h-[calc(100dvh-4rem)] items-center justify-center p-4">
      <Card className="w-full max-w-md p-6">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex size-14 items-center justify-center rounded-2xl bg-warning-soft text-warning">
            <Clock className="size-7" />
          </div>
          <h1 className="text-xl font-bold">Buka shift terlebih dahulu</h1>
          <p className="mt-1 text-sm text-muted-foreground">Transaksi hanya bisa dilakukan saat shift kasir aktif.</p>
        </div>
        <OpenShiftForm />
      </Card>
    </div>
  );
}
