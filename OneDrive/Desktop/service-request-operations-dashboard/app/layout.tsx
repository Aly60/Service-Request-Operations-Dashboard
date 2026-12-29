import type { Metadata } from "next";
import type { ReactNode } from "react";
import { QueryProvider } from "../components/QueryProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: "Dispatch Console | Service Operations",
  description: "A local service request operations dashboard.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return <html lang="en"><body><QueryProvider>{children}</QueryProvider></body></html>;
}
