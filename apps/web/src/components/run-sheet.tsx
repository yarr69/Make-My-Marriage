"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { useAuth } from "@clerk/nextjs";
import { CalendarDays, Check, Clock3, MapPin, Pencil, Phone, Plus, RefreshCw, Trash2, UserRound, X } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { api, body } from "@/lib/api";

type Row = Record<string, any>;
type EntryDraft = { eventId: string; title: string; startsAt: string; endsAt: string; location: string; lead: string; vendorId: string; notes: string; status: "upcoming" | "in_progress" | "done" };
const blankDraft = (eventId = ""): EntryDraft => ({ eventId, title: "", startsAt: "", endsAt: "", location: "", lead: "", vendorId: "", notes: "", status: "upcoming" });
const toEventTimeInput = (value?: string, zone = "Asia/Kolkata") => {
  if (!value) return "";
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(value));
  const fields = Object.fromEntries(parts.map(({ type, value: part }) => [type, part]));
  return `${fields.year}-${fields.month}-${fields.day}T${fields.hour}:${fields.minute}`;
};
const eventTimeToIso = (value: string, zone = "Asia/Kolkata") => {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) throw new Error("Enter a valid date and time.");
  const [, yearValue, monthValue, dayValue, hourValue, minuteValue] = match;
  const year = Number(yearValue), month = Number(monthValue), day = Number(dayValue), hour = Number(hourValue), minute = Number(minuteValue);
  const wallTime = Date.UTC(year, month - 1, day, hour, minute);
  let instant = wallTime;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(new Date(instant));
    const read = (name: string) => {
      const part = parts.find(({ type }) => type === name)?.value;
      if (!part) throw new Error("Unable to interpret this event's time zone.");
      return Number(part);
    };
    const displayedAsUtc = Date.UTC(read("year"), read("month") - 1, read("day"), read("hour"), read("minute"), read("second"));
    instant = wallTime - (displayedAsUtc - instant);
  }
  return new Date(instant).toISOString();
};

export function RunSheet({ onCreateEvent }: { onCreateEvent: () => void }) {
  const { getToken } = useAuth();
  const locale = useLocale();
  const t = useTranslations("runSheet");
  const [events, setEvents] = useState<Row[]>([]);
  const [vendors, setVendors] = useState<Row[]>([]);
  const [entries, setEntries] = useState<Row[]>([]);
  const [eventFilter, setEventFilter] = useState("all");
  const [draft, setDraft] = useState<EntryDraft>(blankDraft());
  const [editingId, setEditingId] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const auth = await getToken();
      const [eventResult, vendorResult, entryResult] = await Promise.all([
        api<{ data: Row[] }>("/events", {}, auth),
        api<{ data: Row[] }>("/vendors", {}, auth),
        api<{ data: Row[] }>("/run-sheet", {}, auth)
      ]);
      setEvents(eventResult.data);
      setVendors(vendorResult.data);
      setEntries(entryResult.data);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("loadError"));
    } finally {
      setLoading(false);
    }
  }, [getToken, t]);

  useEffect(() => { void load(); }, [load]);

  const visibleEvents = useMemo(() => events.filter((event) => eventFilter === "all" || String(event._id) === eventFilter), [eventFilter, events]);
  const visibleEntries = useMemo(() => entries.filter((entry) => visibleEvents.some((event) => String(event._id) === String(entry.eventId?._id ?? entry.eventId))), [entries, visibleEvents]);
  const completedCount = visibleEntries.filter((entry) => entry.status === "done").length;

  function startCreate() {
    setEditingId("");
    setDraft(blankDraft(eventFilter === "all" ? String(events[0]?._id ?? "") : eventFilter));
    setError("");
    setFormOpen(true);
  }

  function startEdit(entry: Row) {
    const event = events.find((item) => String(item._id) === String(entry.eventId?._id ?? entry.eventId));
    const zone = event?.timeZone || "Asia/Kolkata";
    setEditingId(String(entry._id));
    setDraft({
      eventId: String(entry.eventId?._id ?? entry.eventId), title: entry.title, startsAt: toEventTimeInput(entry.startsAt, zone),
      endsAt: toEventTimeInput(entry.endsAt, zone), location: entry.location ?? "", lead: entry.lead ?? "",
      vendorId: String(entry.vendorId?._id ?? entry.vendorId ?? ""), notes: entry.notes ?? "", status: entry.status
    });
    setError("");
    setFormOpen(true);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    const payload = {
      ...draft,
      startsAt: eventTimeToIso(draft.startsAt, events.find((event) => String(event._id) === draft.eventId)?.timeZone || "Asia/Kolkata"),
      endsAt: draft.endsAt ? eventTimeToIso(draft.endsAt, events.find((event) => String(event._id) === draft.eventId)?.timeZone || "Asia/Kolkata") : null,
      location: draft.location.trim() || null,
      lead: draft.lead.trim() || null,
      vendorId: draft.vendorId || null,
      notes: draft.notes.trim() || null
    };
    try {
      const auth = await getToken();
      await api(editingId ? `/run-sheet/${editingId}` : "/run-sheet", { method: editingId ? "PATCH" : "POST", body: body(payload) }, auth);
      setFormOpen(false);
      setEditingId("");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("saveError"));
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(entry: Row, status: EntryDraft["status"]) {
    setError("");
    try {
      await api(`/run-sheet/${entry._id}`, { method: "PATCH", body: body({ status }) }, await getToken());
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("saveError"));
    }
  }

  async function removeEntry(entry: Row) {
    if (!window.confirm(t("deleteConfirm"))) return;
    try {
      await api(`/run-sheet/${entry._id}`, { method: "DELETE" }, await getToken());
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t("deleteError"));
    }
  }

  const formatTime = (date: string, zone?: string) => new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit", timeZone: zone || undefined }).format(new Date(date));
  const formatDate = (date: string, zone?: string) => new Intl.DateTimeFormat(locale, { weekday: "long", month: "long", day: "numeric", timeZone: zone || undefined }).format(new Date(date));

  return <section className="runsheet-page">
    <div className="runsheet-hero">
      <div className="runsheet-hero-copy">
        <span className="runsheet-kicker"><Clock3 size={14} /> {t("kicker")}</span>
        <h2 className="serif">{t("title")}</h2>
        <p>{t("subtitle")}</p>
      </div>
      <div className="runsheet-progress" aria-label={t("progressLabel", { done: completedCount, total: visibleEntries.length })}>
        <span className="runsheet-progress-value">{completedCount}<small>/{visibleEntries.length}</small></span>
        <span className="runsheet-progress-caption">{t("completed")}</span>
      </div>
    </div>

    <div className="runsheet-toolbar">
      <label className="runsheet-filter"><CalendarDays size={16} /><span>{t("showEvent")}</span>
        <select className="select" value={eventFilter} onChange={(event) => setEventFilter(event.target.value)}>
          <option value="all">{t("allEvents")}</option>
          {events.map((event) => <option key={event._id} value={event._id}>{event.name}</option>)}
        </select>
      </label>
      <div className="runsheet-toolbar-actions"><button className="runsheet-icon-button runsheet-refresh" type="button" onClick={() => void load()} disabled={loading} aria-label={t("refresh")} title={t("refresh")}><RefreshCw size={16} className={loading ? "runsheet-spinning" : ""} /></button><button className="runsheet-add-button" type="button" onClick={startCreate} disabled={!events.length}><Plus size={17} /> {t("addItem")}</button></div>
    </div>

    {error && <div className="notice error runsheet-notice" role="alert">{error}</div>}
    {formOpen && <form className="runsheet-form" onSubmit={(event) => void save(event)}>
      <div className="runsheet-form-heading"><div><span className="eyebrow">{editingId ? t("editLabel") : t("newLabel")}</span><h3>{editingId ? t("editItem") : t("newItem")}</h3></div><button className="runsheet-icon-button" type="button" aria-label={t("closeForm")} onClick={() => setFormOpen(false)}><X size={18} /></button></div>
      <div className="runsheet-form-grid">
        <label className="field"><span>{t("itemTitle")}</span><input required maxLength={160} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} placeholder={t("titlePlaceholder")} /></label>
        <label className="field"><span>{t("event")}</span><select required className="select" value={draft.eventId} onChange={(e) => setDraft({ ...draft, eventId: e.target.value })}><option value="">{t("chooseEvent")}</option>{events.map((event) => <option key={event._id} value={event._id}>{event.name}</option>)}</select></label>
        <label className="field"><span>{t("startsAt")}</span><input required type="datetime-local" value={draft.startsAt} onChange={(e) => setDraft({ ...draft, startsAt: e.target.value })} /></label>
        <label className="field"><span>{t("endsAt")}</span><input type="datetime-local" min={draft.startsAt || undefined} value={draft.endsAt} onChange={(e) => setDraft({ ...draft, endsAt: e.target.value })} /></label>
        <label className="field"><span>{t("location")}</span><input maxLength={240} value={draft.location} onChange={(e) => setDraft({ ...draft, location: e.target.value })} placeholder={t("locationPlaceholder")} /></label>
        <label className="field"><span>{t("lead")}</span><input maxLength={120} value={draft.lead} onChange={(e) => setDraft({ ...draft, lead: e.target.value })} placeholder={t("leadPlaceholder")} /></label>
        <label className="field"><span>{t("vendor")}</span><select className="select" value={draft.vendorId} onChange={(e) => setDraft({ ...draft, vendorId: e.target.value })}><option value="">{t("noVendor")}</option>{vendors.map((vendor) => <option key={vendor._id} value={vendor._id}>{vendor.name}{vendor.category ? ` · ${vendor.category}` : ""}</option>)}</select></label>
        {editingId && <label className="field"><span>{t("status")}</span><select className="select" value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value as EntryDraft["status"] })}><option value="upcoming">{t("upcoming")}</option><option value="in_progress">{t("inProgress")}</option><option value="done">{t("done")}</option></select></label>}
        <label className="field runsheet-notes-field"><span>{t("notes")}</span><textarea maxLength={2000} rows={3} value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} placeholder={t("notesPlaceholder")} /></label>
      </div>
      <div className="runsheet-form-actions"><button type="button" className="button ghost" onClick={() => setFormOpen(false)}>{t("cancel")}</button><button className="button" disabled={saving}>{saving ? t("saving") : t("saveItem")}</button></div>
    </form>}

    {loading ? <div className="runsheet-loading" role="status"><span className="auth-spinner" /> {t("loading")}</div>
      : !events.length ? <div className="runsheet-empty"><span className="runsheet-empty-icon"><CalendarDays size={21} /></span><h3>{t("noEventsTitle")}</h3><p>{t("noEventsCopy")}</p><button className="button" type="button" onClick={onCreateEvent}><Plus size={16} /> {t("createEvent")}</button></div>
        : <div className="runsheet-days">
          {visibleEvents.map((event) => {
            const eventEntries = visibleEntries.filter((entry) => String(entry.eventId?._id ?? entry.eventId) === String(event._id));
            return <section className="runsheet-day" key={event._id}>
              <div className="runsheet-day-heading"><span className="runsheet-day-marker"><CalendarDays size={15} /></span><div><h3>{event.name}</h3><p>{formatDate(event.startsAt, event.timeZone)}{event.venueName ? ` · ${event.venueName}` : ""}</p></div><span className="runsheet-count">{t("itemsCount", { count: eventEntries.length })}</span></div>
              {eventEntries.length ? <div className="runsheet-timeline">{eventEntries.map((entry, index) => {
                const vendor = entry.vendorId && typeof entry.vendorId === "object" ? entry.vendorId : vendors.find((item) => String(item._id) === String(entry.vendorId));
                const isDone = entry.status === "done";
                return <article className={`runsheet-item ${isDone ? "is-done" : ""}`} key={entry._id}>
                  <div className="runsheet-time"><strong>{formatTime(entry.startsAt, event.timeZone)}</strong>{entry.endsAt && <span>{t("toTime", { time: formatTime(entry.endsAt, event.timeZone) })}</span>}</div>
                  <span className={`runsheet-timeline-dot ${entry.status}`} aria-hidden="true" />
                  <div className="runsheet-item-card">
                    <div className="runsheet-item-main"><div><div className="runsheet-item-title-row"><h4>{entry.title}</h4><span className={`runsheet-status ${entry.status}`}>{t(entry.status === "in_progress" ? "inProgress" : entry.status)}</span></div>
                      {(entry.location || entry.lead) && <div className="runsheet-meta">{entry.location && <span><MapPin size={13} />{entry.location}</span>}{entry.lead && <span><UserRound size={13} />{entry.lead}</span>}</div>}
                      {vendor && <div className="runsheet-vendor"><strong>{vendor.name}</strong>{vendor.phone && <a href={`tel:${vendor.phone}`}><Phone size={12} />{vendor.phone}</a>}{vendor.email && <a href={`mailto:${vendor.email}`}>{vendor.email}</a>}</div>}
                      {entry.notes && <p className="runsheet-notes">{entry.notes}</p>}
                    </div><div className="runsheet-item-actions"><button className={`runsheet-complete ${isDone ? "completed" : ""}`} type="button" aria-label={isDone ? t("markUpcoming") : t("markDone")} title={isDone ? t("markUpcoming") : t("markDone")} onClick={() => void changeStatus(entry, isDone ? "upcoming" : "done")}><Check size={15} /></button><button className="runsheet-icon-button" type="button" aria-label={t("editItem")} onClick={() => startEdit(entry)}><Pencil size={15} /></button><button className="runsheet-icon-button runsheet-delete-button" type="button" aria-label={t("deleteItem")} onClick={() => void removeEntry(entry)}><Trash2 size={15} /></button></div></div>
                  </div>
                  {index < eventEntries.length - 1 && <span className="runsheet-time-connector" aria-hidden="true" />}
                </article>;
              })}</div> : <div className="runsheet-event-empty"><p>{t("emptyEvent")}</p><button type="button" className="text-link" onClick={() => { setEventFilter(String(event._id)); setEditingId(""); setDraft(blankDraft(String(event._id))); setFormOpen(true); }}><Plus size={15} /> {t("addFirst")}</button></div>}
            </section>;
          })}
        </div>}
  </section>;
}
