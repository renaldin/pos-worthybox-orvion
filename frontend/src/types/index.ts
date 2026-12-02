export type ID = number;

export interface ApiResponse<T> {
  data: T;
  message: string;
  meta?: PaginationMeta & Record<string, unknown>;
}

export interface PaginationMeta {
  current_page: number;
  per_page: number;
  total: number;
  last_page: number;
  from: number | null;
  to: number | null;
}

export interface Paginated<T> {
  data: T[];
  meta: PaginationMeta & Record<string, unknown>;
  message: string;
}

export interface User {
  id: ID;
  name: string;
  email: string;
  phone: string | null;
  avatar_url: string | null;
  is_active: boolean;
  last_login_at: string | null;
  roles?: string[];
  role_ids?: number[];
  permissions?: string[];
  is_owner?: boolean;
  active_shift?: { id: ID; opened_at: string; opening_cash: number } | null;
  created_at?: string;
}

export interface Category {
  id: ID;
  name: string;
  slug: string;
  description: string | null;
  products_count?: number;
}

export interface Unit {
  id: ID;
  name: string;
  abbreviation: string;
  /** null = satuan dasar; terisi = satuan turunan dari satuan dasar ini */
  base_unit_id: ID | null;
  /** isi 1 satuan ini dalam satuan dasarnya (satuan dasar = 1) */
  factor: number;
  is_base?: boolean;
  base?: { id: ID; name: string; abbreviation: string } | null;
  products_count?: number;
  ingredients_count?: number;
  derived_count?: number;
}

/** Satuan dasar + daftar konversinya (GET units/options?base=1). */
export interface BaseUnitOption {
  id: ID;
  name: string;
  abbreviation: string;
  conversions: { id: ID; name: string; abbreviation: string; factor: number }[];
}

export interface Product {
  id: ID;
  name: string;
  variant_name: string | null;
  display_name: string;
  parent_id: ID | null;
  sku: string;
  barcode: string | null;
  description: string | null;
  category_id: ID | null;
  unit_id: ID | null;
  category?: { id: ID; name: string } | null;
  unit?: { id: ID; name?: string; abbreviation: string } | null;
  /** null bila user tidak punya izin products.view-cost */
  purchase_price: number | null;
  selling_price: number;
  stock: number;
  min_stock: number;
  is_low_stock: boolean;
  image_url: string | null;
  is_active: boolean;
  variants?: Product[];
}

export interface Customer {
  id: ID;
  code: string;
  name: string;
  phone: string | null;
  email: string | null;
  address: string | null;
  notes: string | null;
  sales_count?: number;
  sales_sum_grand_total?: number;
}

export interface Supplier {
  id: ID;
  name: string;
  contact_person: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  notes: string | null;
  purchases_count?: number;
}

export type PaymentMethod = "cash" | "qris" | "transfer" | "card";
export type DiscountType = "percent" | "nominal" | null;
export type SaleStatus = "completed" | "partially_returned" | "returned" | "void";

export interface SaleItem {
  id: ID;
  product_id: ID;
  product_name: string;
  sku: string;
  qty: number;
  returned_qty: number;
  unit_price: number;
  discount_type: DiscountType;
  discount_value: number;
  discount_amount: number;
  subtotal: number;
  note: string | null;
}

export interface SalePayment {
  id: ID;
  method: PaymentMethod;
  method_label: string;
  amount: number;
  reference: string | null;
}

export interface SaleReturn {
  id: ID;
  return_number: string;
  sale?: { id: ID; invoice_number: string };
  user?: { id: ID; name: string };
  reason: string;
  total_refund: number;
  refund_method: PaymentMethod;
  returned_at: string;
  items?: { id: ID; sale_item_id: ID; product_id: ID; product_name: string | null; qty: number; unit_price: number; subtotal: number }[];
}

export interface Sale {
  id: ID;
  invoice_number: string;
  sold_at: string;
  status: SaleStatus;
  status_label: string;
  user?: { id: ID; name: string };
  customer?: { id: ID; name: string; phone: string | null } | null;
  shift_id: ID | null;
  subtotal: number;
  item_discount_total: number;
  discount_type: DiscountType;
  discount_value: number;
  discount_amount: number;
  tax_rate: number;
  tax_inclusive: boolean;
  tax_amount: number;
  grand_total: number;
  paid_amount: number;
  change_amount: number;
  refunded_amount: number;
  note: string | null;
  payment_methods?: string[];
  items?: SaleItem[];
  payments?: SalePayment[];
  returns?: SaleReturn[];
  voided_at: string | null;
  void_reason: string | null;
  voider?: { id: ID; name: string } | null;
}

export interface ShiftSummary {
  transaction_count: number;
  void_count: number;
  total_sales: number;
  total_discount: number;
  total_tax: number;
  payment_methods: { method: PaymentMethod; label: string; amount: number; count: number }[];
  opening_cash: number;
  cash_sales: number;
  cash_refunds: number;
  expected_cash: number;
  actual_cash: number | null;
  difference: number | null;
}

export interface Shift {
  id: ID;
  user?: { id: ID; name: string };
  opened_at: string;
  closed_at: string | null;
  opening_cash: number;
  expected_cash: number | null;
  actual_cash: number | null;
  difference: number | null;
  notes: string | null;
  status: "open" | "closed";
  sales_count?: number;
  summary?: ShiftSummary;
}

export interface StockMovement {
  id: ID;
  product?: { id: ID; name: string; sku: string };
  type: string;
  type_label: string;
  qty: number;
  stock_before: number;
  stock_after: number;
  reference_type: string | null;
  reference_id: ID | null;
  note: string | null;
  user?: { id: ID; name: string } | null;
  created_at: string;
}

export interface Purchase {
  id: ID;
  purchase_number: string;
  purchase_date: string;
  supplier?: { id: ID; name: string } | null;
  user?: { id: ID; name: string };
  supplier_invoice: string | null;
  subtotal: number;
  discount: number;
  total: number;
  note: string | null;
  items_count?: number;
  items?: { id: ID; product_id: ID; product_name: string; sku: string; qty: number; unit_cost: number; subtotal: number }[];
  created_at: string;
}

export interface StockAdjustment {
  id: ID;
  number: string;
  type: "adjustment" | "opname";
  type_label: string;
  reason: string;
  note: string | null;
  adjusted_at: string;
  user?: { id: ID; name: string };
  items_count?: number;
  items?: { id: ID; product_id: ID; product_name: string; sku: string; system_qty: number; actual_qty: number; difference: number }[];
}

export interface Role {
  id: ID;
  name: string;
  is_system: boolean;
  is_owner: boolean;
  users_count: number | null;
  permissions?: string[];
  permissions_count?: number;
}

export interface PermissionModule {
  module: string;
  label: string;
  permissions: { name: string; label: string }[];
}

export interface ActivityLog {
  id: ID;
  action: string;
  action_label: string;
  description: string;
  properties: Record<string, unknown> | null;
  subject_type: string | null;
  subject_id: ID | null;
  user?: { id: ID; name: string } | null;
  ip_address: string | null;
  user_agent: string | null;
  created_at: string;
}

export interface HeldSale {
  id: ID;
  label: string | null;
  customer?: { id: ID; name: string; phone: string | null } | null;
  cart: { items: CartItem[]; discount_type?: DiscountType; discount_value?: number; note?: string };
  items_count: number;
  created_at: string;
}

export interface CartItem {
  product_id: ID;
  name: string;
  sku: string;
  price: number;
  stock: number;
  unit: string | null;
  image_url: string | null;
  qty: number;
  discount_type: DiscountType;
  discount_value: number;
  note: string;
}

export interface Settings {
  store_name: string;
  store_address: string;
  store_phone: string;
  store_email: string;
  store_logo: string | null;
  store_logo_url: string | null;
  tax_enabled: boolean;
  tax_name: string;
  tax_rate: number;
  tax_inclusive: boolean;
  receipt_header: string;
  receipt_footer: string;
  receipt_paper: "58" | "80";
  receipt_show_logo: boolean;
  invoice_prefix: string;
  low_stock_alert: boolean;
}

export interface ReportColumn {
  key: string;
  label: string;
  type: "text" | "money" | "number" | "percent" | "date" | "month" | "datetime";
}

export interface Report {
  type: string;
  title: string;
  from: string;
  to: string;
  columns: ReportColumn[];
  rows: Record<string, string | number | null>[];
  summary: Record<string, number>;
}

// ------------------------------------------------------------------ Data Komposisi & Resep

/** Singkatan satuan dasar bahan dari master Satuan (mis. "gr", "ml", "Pcs"). */
export type BaseUnit = string;

export interface Ingredient {
  id: ID;
  name: string;
  unit_id: ID | null;
  base_unit: BaseUnit;
  unit_label: string;
  unit?: { id: ID; name: string; abbreviation: string } | null;
  /** satuan dasar + turunannya untuk input & tampilan (mis. gr, Ons, Kg) */
  display_units?: { id: ID; name: string; abbreviation: string; factor: number }[];
  /** isi per kemasan dalam satuan dasar (mis. 1000 gr) */
  package_qty: number;
  /** harga per kemasan */
  package_price: number;
  /** harga per satuan dasar (Rp/gr, Rp/ml, Rp/pcs) */
  cost_per_unit: number;
  stock: number;
  min_stock: number;
  stock_value: number;
  is_low_stock: boolean;
  supplier_id: ID | null;
  supplier?: { id: ID; name: string } | null;
  notes: string | null;
  is_active: boolean;
  recipes_count?: number;
  deleted?: boolean;
}

export interface IngredientMovement {
  id: ID;
  type: string;
  type_label: string;
  qty: number;
  stock_before: number;
  stock_after: number;
  cost_per_unit: number | null;
  note: string | null;
  user?: { id: ID; name: string } | null;
  created_at: string;
}

export interface RecipeCalcLine {
  ingredient_id: ID;
  name: string;
  base_unit: BaseUnit;
  qty: number;
  cost_per_unit: number;
  package_qty?: number;
  package_price?: number;
  cost: number;
  stock?: number;
  enough_for_one?: boolean;
  deleted?: boolean;
}

export interface RecipeCalculation {
  yield_qty: number;
  items: RecipeCalcLine[];
  total_cost: number;
  unit_cost: number;
  max_batches: number;
  max_output: number;
}

export interface RecipeSummary {
  id: ID;
  name: string;
  sku: string;
  unit: string | null;
  selling_price: number;
  purchase_price: number | null;
  stock: number;
  is_active: boolean;
  has_recipe: boolean;
  version: number | null;
  yield_qty: number | null;
  items_count: number;
  total_cost: number | null;
  unit_cost: number | null;
  margin: number | null;
  max_output: number | null;
  recipe_updated_at: string | null;
  recipe_editor: string | null;
}

export interface RecipeDetail extends RecipeSummary {
  recipe: {
    id: ID;
    version: number;
    yield_qty: number;
    notes: string | null;
    updated_at: string | null;
    editor: { id: ID; name: string } | null;
    items: { ingredient_id: ID; qty: number; ingredient: Ingredient | null }[];
  } | null;
  calculation: RecipeCalculation | null;
  logs_count: number;
}

export interface RecipeLog {
  id: ID;
  product_id: ID;
  product?: { id: ID; name: string; sku: string } | null;
  version: number;
  action: "created" | "updated" | "restored" | "deleted";
  action_label: string;
  snapshot: { product_name?: string; yield_qty: number; notes: string | null; items: RecipeCalcLine[] };
  total_cost: number;
  unit_cost: number;
  note: string | null;
  user?: { id: ID; name: string } | null;
  created_at: string;
}

export interface Production {
  id: ID;
  number: string;
  product?: { id: ID; name: string; sku: string } | null;
  recipe_version: number;
  qty: number;
  total_cost: number;
  unit_cost: number;
  snapshot: { yield_qty: number; items: RecipeCalcLine[] };
  note: string | null;
  user?: { id: ID; name: string } | null;
  produced_at: string;
}

/** GET /sales/{id}/receipt */
export interface ReceiptData {
  sale: Sale;
  store: { name: string; address: string; phone: string; logo_url: string | null; header: string; footer: string; paper: "58" | "80"; tax_name: string };
}
