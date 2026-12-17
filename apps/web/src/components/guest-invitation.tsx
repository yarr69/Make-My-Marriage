"use client";
import { Suspense, useCallback, useEffect, useState, type ChangeEvent } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { api, body } from "@/lib/api";
import { LanguageSwitch } from "./language-switch";

type EventItem = Record<string, any>;
type PhotoAuth = { cloudName: string; apiKey: string; timestamp: number; public_id: string; type: string; overwrite: boolean; upload_preset: string; signature: string };
export function GuestInvitation() { return <Suspense fallback={<main className="guest-content"><div className="panel">Loading invitation…</div></main>}><GuestPage /></Suspense>; }
function GuestPage() {
  const search = useSearchParams(); const t = useTranslations("app"); const locale = useLocale();
  const [invitationToken, setInvitationToken] = useState<string|null>(null); const [tokenReady, setTokenReady] = useState(false);
  const [events, setEvents] = useState<EventItem[]>([]); const [authorized, setAuthorized] = useState(false); const [error, setError] = useState(""); const [message, setMessage] = useState(""); const [uploading, setUploading] = useState(false); const [photos, setPhotos] = useState<EventItem[]>([]); const [galleryPage,setGalleryPage]=useState(1); const [galleryTotal,setGalleryTotal]=useState(0);
  const load = useCallback(async () => { try { const data = await api<{data:EventItem[] }>("/guest/events"); setEvents(data.data); setAuthorized(true); } catch { setAuthorized(false); } }, []);
  useEffect(() => {
    setInvitationToken(search.get("token") ?? new URLSearchParams(window.location.hash.slice(1)).get("token"));
    setTokenReady(true);
  }, [search]);
  useEffect(() => {
    if (!tokenReady) return;
    const token = invitationToken;
    if (token) { api("/guest-access/redeem", { method:"POST", body:body({token}) }).then(async () => { window.history.replaceState({}, "", window.location.pathname); await load(); }).catch(() => setError(t("notAuthorized"))); }
    else void load();
  }, [invitationToken, load, t, tokenReady]);
  useEffect(() => { if (authorized) void api("/guest/preferences",{method:"PATCH",body:body({preferredLocale:locale})}).catch(()=>{}); },[authorized,locale]);
  async function saveRsvp(eventId: string, status: "attending"|"not_attending"|"unanswered", plusOne?: boolean) {
    setError(""); try { await api(`/guest/events/${eventId}/rsvp`, { method:"PUT", body:body(status === "attending" ? {status,plusOne:Boolean(plusOne)} : {status}) }); setMessage(t("rsvpSaved")); await load(); }
    catch (e) { setError(e instanceof Error ? e.message : t("responseClosed")); }
  }
  async function showGallery(page=galleryPage) { try { const result=await api<{data:EventItem[];page:{total:number}}>(`/guest/photo-gallery?page=${page}&limit=30`); setPhotos(result.data); setGalleryTotal(result.page.total); setGalleryPage(page); } catch (e) { setError(e instanceof Error ? e.message : "Gallery unavailable."); } }
  async function upload(event: EventItem, fileEvent: ChangeEvent<HTMLInputElement>) {
    const file = fileEvent.target.files?.[0]; if (!file) return;
    if (!file.type.startsWith("image/") || file.size > 10 * 1024 * 1024) { setError("Choose an image under 10 MB."); return; }
    setUploading(true); setError("");
    try {
      const auth = (await api<{data:PhotoAuth}>(`/guest/events/${event._id}/photo-upload-authorizations`, {method:"POST",body:body({})})).data;
      const form = new FormData(); const { cloudName, apiKey, ...signedParams } = auth; Object.entries(signedParams).forEach(([key,value]) => form.append(key,String(value))); form.append("api_key",apiKey); form.append("file",file);
      const result = await fetch(`https://api.cloudinary.com/v1_1/${auth.cloudName}/image/upload`,{method:"POST",body:form}); const uploaded = await result.json(); if (!result.ok) throw new Error("Photo upload failed.");
      await api("/guest/photo-submissions",{method:"POST",body:body({eventId:event._id,publicId:uploaded.public_id})}); setMessage("Photo sent for couple approval.");
    } catch(e) { setError(e instanceof Error?e.message:"Photo upload failed."); } finally { setUploading(false); fileEvent.target.value=""; }
  }
  async function signOut() { await api("/guest-access/session",{method:"DELETE"}); setAuthorized(false); setEvents([]); }
  return <div className="guest-shell"><header className="topbar"><a href={`/${locale}`} className="brand"><span className="brand-mark">♥</span>{t("title")}</a><div className="top-actions"><LanguageSwitch />{authorized && <button className="button ghost" onClick={() => void signOut()}>{t("signOut")}</button>}</div></header>
    <main className="guest-content"><div className="hero"><div><div className="eyebrow">A celebration together</div><h1 className="serif">You’re invited.</h1><p className="subtle">Your private event details and RSVP.</p></div></div>
      {error && <div className="notice error" style={{marginBottom:14}}>{error}</div>}{message && <div className="notice" style={{marginBottom:14}}>{message}</div>}
      {!authorized && !invitationToken && <div className="panel"><h2>{t("openInvitation")}</h2><p className="subtle">Open the private invitation link shared with you to view your events.</p></div>}
      {authorized && <><div className="panel"><h2>Your occasions</h2>{events.map((event) => { const details = event.details?.[locale] || event.details?.en || event.details?.hi; const untranslated = !event.details?.[locale] && Boolean(details); const deadline = event.rsvpDeadline ? new Date(event.rsvpDeadline) : new Date(event.startsAt); const locked = !event.rsvpReopenedAt && Date.now() >= deadline.getTime(); return <article className="guest-event" key={event._id}><div className="row"><div><span className="eyebrow">{new Date(event.startsAt).toLocaleDateString(locale,{weekday:"long",month:"long",day:"numeric"})}</span><h2>{event.name}</h2></div><span className="pill">{new Date(event.startsAt).toLocaleTimeString(locale,{hour:"numeric",minute:"2-digit",timeZone:event.timeZone})}</span></div><p className="subtle">{event.venueName}{event.address ? ` · ${event.address}`:""}</p>{details && <p>{details}</p>}{untranslated && <div className="notice">{t("sourceNotice")}</div>}{event.dressCode?.[locale] && <p><strong>{t("dressCode")}:</strong> {event.dressCode[locale]}</p>}{event.youtubeUrl && <a className="button secondary" href={event.youtubeUrl} target="_blank" rel="noreferrer">Watch livestream</a>}
          <div className="guest-actions">{locked ? <span className="pill">{t("responseClosed")}</span> : <><button className={`button ${event.rsvp?.rsvpStatus === "attending"?"":"secondary"}`} onClick={() => void saveRsvp(event._id,"attending",event.rsvp?.plusOne)}>{t("attending")}</button><button className={`button ${event.rsvp?.rsvpStatus === "not_attending"?"":"ghost"}`} onClick={() => void saveRsvp(event._id,"not_attending")}>{t("notAttending")}</button>{event.rsvp?.rsvpStatus !== "unanswered" && <button className="button ghost" onClick={() => void saveRsvp(event._id,"unanswered")}>{t("noResponse")}</button>}</>}
            {event.rsvp?.rsvpStatus === "attending" && !locked && <label className="pill"><input type="checkbox" checked={Boolean(event.rsvp.plusOne)} onChange={(e) => void saveRsvp(event._id,"attending",e.target.checked)}/> {t("plusOne")}</label>}
            <label className="button ghost" style={{display:"inline-flex",alignItems:"center",gap:8}}>{uploading?t("loading"):t("upload")}<input type="file" accept="image/*" hidden disabled={uploading} onChange={(e) => void upload(event,e)}/></label>
          </div></article>; })}</div>
        <div className="panel" style={{marginTop:16}}><div className="row"><h2>{t("gallery")}</h2><button className="button secondary" onClick={() => void showGallery(1)}>View approved photos</button></div><div className="photo-grid">{photos.map(photo => <div className="photo-card" key={photo.id}><img src={photo.url} alt="Approved wedding photo" loading="lazy"/></div>)}</div>{!photos.length && <p className="subtle">Photos appear here after the couple approves them.</p>}{galleryTotal>30 && <div className="row" style={{justifyContent:"center",marginTop:16}}><button className="button ghost" disabled={galleryPage<=1} onClick={()=>void showGallery(galleryPage-1)}>Previous</button><span className="subtle">Page {galleryPage} of {Math.ceil(galleryTotal/30)}</span><button className="button ghost" disabled={galleryPage*30>=galleryTotal} onClick={()=>void showGallery(galleryPage+1)}>Next</button></div>}</div>
      </>}
      <p className="footer-note">Your link only shows events you are invited to. Please contact the couple if you need a replacement invitation.</p>
    </main></div>;
}
