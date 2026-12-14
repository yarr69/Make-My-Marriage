import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = { title: "Together — Wedding Management", description: "Plan your wedding occasions together." };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html><body>{children}</body></html>;
}
