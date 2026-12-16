import "../globals.css";
import type { ReactNode } from "react";
import { RootShell, buildMetadata } from "@/lib/root";

export const metadata = buildMetadata("en");

export default function Layout({ children }: { children: ReactNode }) {
  return <RootShell locale="en">{children}</RootShell>;
}
