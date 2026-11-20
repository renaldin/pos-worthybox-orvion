"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { CartItem, Customer, DiscountType, Product, Settings } from "@/types";

interface CartState {
  items: CartItem[];
  customer: Pick<Customer, "id" | "name" | "phone"> | null;
  discount_type: DiscountType;
  discount_value: number;
  note: string;
  held_sale_id: number | null;
  add: (product: Product, qty?: number) => { ok: boolean; message?: string };
  setQty: (productId: number, qty: number) => { ok: boolean; message?: string };
  updateItem: (productId: number, patch: Partial<Pick<CartItem, "discount_type" | "discount_value" | "note">>) => void;
  remove: (productId: number) => void;
  setCustomer: (c: CartState["customer"]) => void;
  setDiscount: (type: DiscountType, value: number) => void;
  setNote: (note: string) => void;
  load: (data: Partial<Pick<CartState, "items" | "customer" | "discount_type" | "discount_value" | "note" | "held_sale_id">>) => void;
  clear: () => void;
}

const empty = {
  items: [] as CartItem[],
  customer: null,
  discount_type: null as DiscountType,
  discount_value: 0,
  note: "",
  held_sale_id: null,
};

export const useCart = create<CartState>()(
  persist(
    (set, get) => ({
      ...empty,
      add: (product, qty = 1) => {
        const existing = get().items.find((i) => i.product_id === product.id);
        const nextQty = (existing?.qty ?? 0) + qty;
        if (nextQty > product.stock) {
          return { ok: false, message: `Stok ${product.display_name} tidak mencukupi (tersisa ${product.stock}).` };
        }
        if (existing) {
          set({ items: get().items.map((i) => (i.product_id === product.id ? { ...i, qty: nextQty, stock: product.stock, price: product.selling_price } : i)) });
        } else {
          set({
            items: [
              ...get().items,
              {
                product_id: product.id,
                name: product.display_name,
                sku: product.sku,
                price: product.selling_price,
                stock: product.stock,
                unit: product.unit?.abbreviation ?? null,
                image_url: product.image_url,
                qty,
                discount_type: null,
                discount_value: 0,
                note: "",
              },
            ],
          });
        }
        return { ok: true };
      },
      setQty: (productId, qty) => {
        const item = get().items.find((i) => i.product_id === productId);
        if (!item) return { ok: false };
        if (qty <= 0) {
          get().remove(productId);
          return { ok: true };
        }
        if (qty > item.stock) {
          set({ items: get().items.map((i) => (i.product_id === productId ? { ...i, qty: item.stock } : i)) });
          return { ok: false, message: `Stok ${item.name} hanya ${item.stock}.` };
        }
        set({ items: get().items.map((i) => (i.product_id === productId ? { ...i, qty } : i)) });
        return { ok: true };
      },
      updateItem: (productId, patch) => set({ items: get().items.map((i) => (i.product_id === productId ? { ...i, ...patch } : i)) }),
      remove: (productId) => set({ items: get().items.filter((i) => i.product_id !== productId) }),
      setCustomer: (customer) => set({ customer }),
      setDiscount: (discount_type, discount_value) => set({ discount_type, discount_value: Math.max(0, discount_value) }),
      setNote: (note) => set({ note }),
      load: (data) => set({ ...empty, ...data }),
      clear: () => set({ ...empty }),
    }),
    { name: "pos-cart", storage: createJSONStorage(() => localStorage) },
  ),
);

/** Hitung diskon (sama persis dengan App\Support\Money::discount di backend). */
export function discountAmount(base: number, type: DiscountType, value: number): number {
  if (!type || value <= 0 || base <= 0) return 0;
  const amount = type === "percent" ? Math.round((base * Math.min(value, 100)) / 100) : Math.round(value);
  return Math.max(0, Math.min(amount, base));
}

export interface CartTotals {
  lines: { product_id: number; gross: number; discount: number; total: number }[];
  itemCount: number;
  subtotal: number;
  itemDiscount: number;
  discount: number;
  tax: number;
  taxRate: number;
  grandTotal: number;
}

/** Perhitungan total keranjang — mirror dari CheckoutService (server tetap jadi sumber kebenaran). */
export function computeTotals(
  cart: Pick<CartState, "items" | "discount_type" | "discount_value">,
  settings?: Pick<Settings, "tax_enabled" | "tax_rate" | "tax_inclusive"> | null,
): CartTotals {
  let subtotal = 0;
  let itemDiscount = 0;
  const lines = cart.items.map((i) => {
    const gross = i.price * i.qty;
    const discount = discountAmount(gross, i.discount_type, i.discount_value);
    subtotal += gross - discount;
    itemDiscount += discount;
    return { product_id: i.product_id, gross, discount, total: gross - discount };
  });
  const discount = discountAmount(subtotal, cart.discount_type, cart.discount_value);
  const after = subtotal - discount;
  const taxRate = settings?.tax_enabled ? Number(settings.tax_rate) : 0;
  let tax = 0;
  let grandTotal = after;
  if (taxRate > 0) {
    if (settings?.tax_inclusive) {
      tax = after - Math.round(after / (1 + taxRate / 100));
    } else {
      tax = Math.round((after * taxRate) / 100);
      grandTotal = after + tax;
    }
  }
  return {
    lines,
    itemCount: cart.items.reduce((s, i) => s + i.qty, 0),
    subtotal,
    itemDiscount,
    discount,
    tax,
    taxRate,
    grandTotal,
  };
}
