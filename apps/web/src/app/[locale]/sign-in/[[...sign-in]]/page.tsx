import { Suspense } from "react";
import { AuthPage } from "@/components/auth-page";

export default function SignInPage() {
  return <Suspense fallback={<main className="content">Loading sign-in…</main>}><AuthPage mode="sign-in" /></Suspense>;
}
