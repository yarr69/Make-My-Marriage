import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = { title: "Make My Marriage — Plan your wedding together", description: "Plan every wedding occasion, guest list, and detail together in one shared space." };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html><body>{children}</body></html>;
}
