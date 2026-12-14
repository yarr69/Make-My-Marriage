"use client";
import { ClerkProvider } from "@clerk/nextjs";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

const key = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
export function ClientRoot({ children }: { children: React.ReactNode }) {
  const pathname=usePathname();
  useEffect(()=>{document.documentElement.lang=pathname.startsWith("/hi")?"hi":"en";},[pathname]);
  return key ? <ClerkProvider publishableKey={key}>{children}</ClerkProvider> : <>{children}</>;
}
