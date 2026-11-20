"use client";

import axios, { AxiosError } from "axios";
import { toast } from "sonner";
import { useAuth } from "@/stores/auth";

export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000").replace(/\/$/, "");

export const api = axios.create({
  baseURL: `${API_URL}/api/v1`,
  headers: { Accept: "application/json" },
  timeout: 30000,
});

api.interceptors.request.use((config) => {
  const token = useAuth.getState().token;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

let redirecting = false;

api.interceptors.response.use(
  (res) => res,
  (error: AxiosError<{ message?: string }>) => {
    const status = error.response?.status;
    const isLogin = error.config?.url?.includes("auth/login");
    if (status === 401 && !isLogin && !redirecting) {
      redirecting = true;
      useAuth.getState().logout();
      toast.error(error.response?.data?.message ?? "Sesi Anda telah berakhir. Silakan login kembali.");
      const next = encodeURIComponent(window.location.pathname + window.location.search);
      // Di luar komponen React (interceptor), jadi pakai navigasi penuh — sekaligus membersihkan cache.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.href = `/login/?next=${next}`;
      setTimeout(() => (redirecting = false), 2000);
    }
    return Promise.reject(error);
  },
);

/** Ambil pesan error yang ramah dari response API. */
export function errorMessage(error: unknown, fallback = "Terjadi kesalahan. Silakan coba lagi."): string {
  if (axios.isAxiosError(error)) {
    if (!error.response) return "Tidak dapat terhubung ke server. Periksa koneksi internet Anda.";
    const data = error.response.data as { message?: string } | Blob | undefined;
    if (data && !(data instanceof Blob) && data.message) return data.message;
    if (error.response.status === 403) return "Anda tidak memiliki akses untuk melakukan aksi ini.";
    if (error.response.status >= 500) return "Terjadi kesalahan pada server.";
  }
  return fallback;
}

/** Error validasi per field: { field: "pesan" } */
export function fieldErrors(error: unknown): Record<string, string> {
  if (axios.isAxiosError(error) && error.response?.status === 422) {
    const errs = (error.response.data as { errors?: Record<string, string[]> })?.errors ?? {};
    return Object.fromEntries(Object.entries(errs).map(([k, v]) => [k, Array.isArray(v) ? v[0] : String(v)]));
  }
  return {};
}

/** Unduh file (Excel/PDF/SQL) dengan token Bearer. */
export async function downloadFile(path: string, params: Record<string, unknown> = {}, fallbackName = "download") {
  const res = await api.get(path, { params, responseType: "blob", timeout: 300000 });
  const disposition = String(res.headers["content-disposition"] ?? "");
  const match = /filename\*?=(?:UTF-8'')?"?([^";]+)"?/i.exec(disposition);
  const filename = match ? decodeURIComponent(match[1]) : fallbackName;
  const url = URL.createObjectURL(res.data as Blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Error blob (download gagal) → teks pesan */
export async function blobErrorMessage(error: unknown): Promise<string> {
  if (axios.isAxiosError(error) && error.response?.data instanceof Blob) {
    try {
      const json = JSON.parse(await error.response.data.text());
      return json.message ?? errorMessage(error);
    } catch {
      /* abaikan */
    }
  }
  return errorMessage(error);
}
