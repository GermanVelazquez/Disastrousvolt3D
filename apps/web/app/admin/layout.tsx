import type { Metadata } from "next";
import type { ReactNode } from "react";

export const metadata: Metadata = { title: { absolute: "Panel de administración" }, robots: { index: false, follow: false } };

/** Común a todo /admin (login incluido). El marco del panel (AdminShell, con sesión) está en `(panel)/layout`. */
export default function AdminLayout({ children }: { children: ReactNode }) {
  return children;
}
