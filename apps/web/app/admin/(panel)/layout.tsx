import type { ReactNode } from "react";
import { AdminShell } from "@/components/admin/AdminShell";

/** Todas las pantallas del panel menos /admin/login (que es pública y va sin marco). */
export default function PanelLayout({ children }: { children: ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}
