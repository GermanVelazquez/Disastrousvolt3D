import type { ReactNode } from "react";
import { TiendaShell } from "@/components/TiendaShell";

export default function TiendaLayout({ children }: { children: ReactNode }) {
  return <TiendaShell>{children}</TiendaShell>;
}
