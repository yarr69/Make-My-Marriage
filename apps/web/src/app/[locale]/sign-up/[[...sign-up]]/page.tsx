import { Suspense } from "react";
import { AuthPage } from "@/components/auth-page";

export default function SignUpPage() {
  return <Suspense fallback={<main className="content">Loading sign-up…</main>}><AuthPage mode="sign-up" /></Suspense>;
}
