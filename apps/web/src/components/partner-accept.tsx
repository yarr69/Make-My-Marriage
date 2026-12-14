"use client";
import { Suspense, useEffect, useState } from "react";
import { SignIn, useAuth } from "@clerk/nextjs";
import { useSearchParams } from "next/navigation";
import { api, body } from "@/lib/api";
import { ClientShell } from "./client-shell";
function Content() {
  const search = useSearchParams(); const { isLoaded,isSignedIn,getToken } = useAuth(); const [message,setMessage] = useState(""); const [error,setError] = useState("");
  useEffect(()=>{ if (!isLoaded||!isSignedIn) return; const token=search.get("token") ?? (typeof window !== "undefined" ? new URLSearchParams(window.location.hash.slice(1)).get("token") : null); if (!token) { setError("Partner invitation token is missing."); return; } void getToken().then((session)=>api<{data:{name:string}}>("/partner-access/accept",{method:"POST",body:body({token})},session)).then((result)=>{setMessage(`You joined ${result.data.name}.`);window.history.replaceState({},"",window.location.pathname);}).catch((e)=>setError(e instanceof Error?e.message:"Unable to accept invitation.")); },[isLoaded,isSignedIn,getToken,search]);
  if (!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) return <main className="content"><div className="panel">Sign-in is not configured yet.</div></main>;
  return <main className="content"><div className="panel" style={{maxWidth:600,margin:"60px auto"}}><div className="eyebrow">Partner invitation</div><h1 className="serif">Join the wedding workspace</h1>{message&&<p className="notice">{message}</p>}{error&&<p className="notice error">{error}</p>}{!isSignedIn&&<SignIn />}</div></main>;
}
export function PartnerAccept() { if (!process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY) return <ClientShell><main className="content"><div className="panel">Sign-in is not configured yet.</div></main></ClientShell>; return <ClientShell><Suspense fallback={<main className="content">Loading invitation…</main>}><Content /></Suspense></ClientShell>; }
