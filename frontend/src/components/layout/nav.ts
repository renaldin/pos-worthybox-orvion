import {
  ArrowLeftRight,
  BarChart3,
  Boxes,
  ChefHat,
  ClipboardCheck,
  ClipboardList,
  Clock,
  FileClock,
  FlaskConical,
  LayoutDashboard,
  type LucideIcon,
  Package,
  Printer,
  PackagePlus,
  Ruler,
  Settings,
  ShieldCheck,
  ShoppingCart,
  SlidersHorizontal,
  Store,
  Tags,
  Truck,
  Undo2,
  Users,
  UserSquare2,
  DatabaseBackup,
} from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  /** butuh salah satu permission */
  permission?: string | string[];
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

export const NAV: NavGroup[] = [
  {
    label: "Utama",
    items: [
      { label: "Dashboard", href: "/dashboard/", icon: LayoutDashboard, permission: "dashboard.view" },
      { label: "Kasir", href: "/kasir/", icon: ShoppingCart, permission: "pos.access" },
      { label: "Shift Kasir", href: "/shift/", icon: Clock, permission: ["shifts.open", "shifts.view-all"] },
    ],
  },
  {
    label: "Transaksi",
    items: [
      { label: "Riwayat Transaksi", href: "/transaksi/", icon: ClipboardList, permission: ["sales.view-own", "sales.view-all"] },
      { label: "Retur Penjualan", href: "/retur/", icon: Undo2, permission: ["sales.return", "sales.view-all"] },
    ],
  },
  {
    label: "Master Data",
    items: [
      { label: "Produk", href: "/produk/", icon: Package, permission: "products.view" },
      { label: "Kategori", href: "/kategori/", icon: Tags, permission: "categories.view" },
      { label: "Satuan", href: "/satuan/", icon: Ruler, permission: "units.view" },
      { label: "Pelanggan", href: "/pelanggan/", icon: UserSquare2, permission: "customers.view" },
      { label: "Supplier", href: "/supplier/", icon: Truck, permission: "suppliers.view" },
    ],
  },
  {
    label: "Stok",
    items: [
      { label: "Kartu Stok", href: "/stok/", icon: ArrowLeftRight, permission: "stock.view" },
      { label: "Stok Masuk", href: "/stok/masuk/", icon: PackagePlus, permission: "purchases.view" },
      { label: "Penyesuaian Stok", href: "/stok/penyesuaian/", icon: SlidersHorizontal, permission: ["stock.adjust", "stock.view"] },
      { label: "Stock Opname", href: "/stok/opname/", icon: ClipboardCheck, permission: "stock.opname" },
    ],
  },
  {
    label: "Produksi",
    items: [
      { label: "Data Komposisi", href: "/komposisi/", icon: FlaskConical, permission: "ingredients.view" },
      { label: "Resep & HPP", href: "/resep/", icon: ChefHat, permission: "recipes.view" },
    ],
  },
  {
    label: "Laporan",
    items: [{ label: "Laporan", href: "/laporan/", icon: BarChart3, permission: "reports.view" }],
  },
  {
    label: "Pengaturan",
    items: [
      { label: "Profil Toko", href: "/pengaturan/toko/", icon: Store, permission: "settings.manage" },
      { label: "Printer Struk", href: "/pengaturan/printer/", icon: Printer, permission: ["pos.access", "sales.view-own", "sales.view-all"] },
      { label: "Pengguna", href: "/pengaturan/user/", icon: Users, permission: "users.view" },
      { label: "Role & Akses", href: "/pengaturan/role/", icon: ShieldCheck, permission: "roles.manage" },
      { label: "Log Aktivitas", href: "/pengaturan/log/", icon: FileClock, permission: "activity-logs.view" },
      { label: "Backup", href: "/pengaturan/backup/", icon: DatabaseBackup, permission: "backup.create" },
    ],
  },
];

export const SETTINGS_ICON = Settings;
export const BOXES_ICON = Boxes;

/** Judul halaman berdasarkan path (untuk breadcrumb). */
export const PAGE_TITLES: Record<string, string> = {
  dashboard: "Dashboard",
  kasir: "Kasir",
  shift: "Shift Kasir",
  transaksi: "Riwayat Transaksi",
  detail: "Detail",
  retur: "Retur Penjualan",
  produk: "Produk",
  tambah: "Tambah",
  edit: "Ubah",
  kategori: "Kategori",
  satuan: "Satuan",
  pelanggan: "Pelanggan",
  supplier: "Supplier",
  stok: "Stok",
  masuk: "Stok Masuk",
  penyesuaian: "Penyesuaian",
  opname: "Stock Opname",
  laporan: "Laporan",
  pengaturan: "Pengaturan",
  toko: "Profil Toko",
  user: "Pengguna",
  role: "Role & Akses",
  log: "Log Aktivitas",
  backup: "Backup",
  printer: "Printer Struk",
  profil: "Profil Saya",
  komposisi: "Data Komposisi",
  resep: "Resep & HPP",
};

/** Permission yang dibutuhkan per prefix path (route guard client). */
export function requiredPermission(pathname: string): string | string[] | undefined {
  const all = NAV.flatMap((g) => g.items).sort((a, b) => b.href.length - a.href.length);
  const p = pathname.endsWith("/") ? pathname : pathname + "/";
  if (p.startsWith("/produk/tambah/")) return "products.create";
  if (p.startsWith("/produk/edit/")) return "products.update";
  if (p.startsWith("/stok/masuk/tambah/")) return "purchases.create";
  if (p.startsWith("/transaksi/detail/")) return ["sales.view-own", "sales.view-all"];
  if (p.startsWith("/resep/detail/")) return "recipes.view";
  return all.find((i) => p.startsWith(i.href))?.permission;
}
