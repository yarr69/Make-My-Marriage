"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useAuth } from "@clerk/nextjs";
import { Mail, ShieldCheck, Trash2, UsersRound } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { api, body } from "@/lib/api";

type Member = { id: string; name: string; email: string; role: "partner" | "admin" | "manager"; status: string };
type Invitation = { id: string; email: string; role: "admin" | "manager"; expiresAt: string };
type Team = { members: Member[]; invitations: Invitation[]; canManage: boolean };

export function WorkspaceTeam({ token, onError }: { token: () => Promise<string | null>; onError: (message: string) => void }) {
  const t = useTranslations("app");
  const locale = useLocale();
  const { getToken } = useAuth();
  const [team, setTeam] = useState<Team>({ members: [], invitations: [], canManage: false });
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"admin" | "manager">("manager");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    try { setTeam((await api<{ data: Team }>("/workspace/team", {}, await token())).data); }
    catch (error) { onError(error instanceof Error ? error.message : t("teamLoadError")); }
    finally { setLoading(false); }
  }, [onError, t, token]);

  useEffect(() => { void load(); }, [load]);

  async function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setNotice(""); onError("");
    try {
      const result = await api<{ data: { email: string; emailStatus: { sent: number; failed: number; permanent: number; skipped: boolean } } }>("/workspace/invitations", { method: "POST", body: body({ email, role }) }, await getToken());
      const delivery = result.data.emailStatus;
      setNotice(delivery.skipped ? t("teamInvitePending") : delivery.permanent ? t("teamInvitePermanent") : delivery.sent ? t("teamInviteSent", { email: result.data.email }) : delivery.failed ? t("teamInviteFailed") : t("teamInviteQueued"));
      setEmail(""); await load();
    } catch (error) { onError(error instanceof Error ? error.message : t("teamInviteError")); }
    finally { setSaving(false); }
  }

  async function changeRole(member: Member, nextRole: "admin" | "manager") {
    try { await api(`/workspace/team/${member.id}`, { method: "PATCH", body: body({ role: nextRole }) }, await getToken()); await load(); }
    catch (error) { onError(error instanceof Error ? error.message : t("teamUpdateError")); }
  }

  async function remove(member: Member) {
    if (!window.confirm(t("teamRemoveConfirm", { name: member.name }))) return;
    try { await api(`/workspace/team/${member.id}`, { method: "DELETE" }, await getToken()); await load(); }
    catch (error) { onError(error instanceof Error ? error.message : t("teamUpdateError")); }
  }

  return <section className="team-page">
    <header className="team-hero"><span className="team-icon"><UsersRound size={20} /></span><div><h2>{t("teamTitle")}</h2><p>{t("teamCopy")}</p></div></header>
    {loading ? <div className="panel team-loading" role="status">{t("teamLoading")}</div> : <>
      {team.canManage && <form className="panel team-invite-form" onSubmit={(event) => void invite(event)}>
        <div className="team-invite-heading"><span className="team-invite-icon"><Mail size={17} /></span><div><h3>{t("inviteTeamMember")}</h3><p>{t("teamInviteHelp")}</p></div></div>
        <div className="team-invite-controls"><label className="field"><span>{t("email")}</span><input required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@example.com" /></label><label className="field"><span>{t("teamRole")}</span><select className="select" value={role} onChange={(event) => setRole(event.target.value as "admin" | "manager")}><option value="manager">{t("manager")}</option><option value="admin">{t("admin")}</option></select></label><button className="button" disabled={saving}>{saving ? t("teamSending") : t("sendTeamInvite")}</button></div>
        {notice && <p className="notice team-notice" role="status">{notice}</p>}
      </form>}
      <div className="panel team-members-panel"><div className="section-title"><h3>{t("teamMembers")}</h3><span className="pill">{team.members.length}</span></div>
        <div className="team-list">{team.members.map((member) => <div className="team-row" key={member.id}><span className="team-member-icon">{member.role === "partner" ? <UsersRound size={16} /> : <ShieldCheck size={16} />}</span><div className="team-member-info"><strong>{member.name}</strong><small>{member.email || t("partnerAccount")}</small></div>{member.role === "partner" ? <span className="team-role-chip partner">{t("partner")}</span> : team.canManage ? <><select className="select team-role-select" aria-label={t("teamRoleFor", { name: member.name })} value={member.role} onChange={(event) => void changeRole(member, event.target.value as "admin" | "manager")}><option value="manager">{t("manager")}</option><option value="admin">{t("admin")}</option></select><button className="runsheet-icon-button team-remove" type="button" aria-label={t("teamRemove", { name: member.name })} onClick={() => void remove(member)}><Trash2 size={15} /></button></> : <span className="team-role-chip">{t(member.role)}</span>}</div>)}</div>
        {!team.members.length && <p className="subtle">{t("teamEmpty")}</p>}
      </div>
      {team.invitations.length > 0 && <div className="panel team-members-panel"><div className="section-title"><h3>{t("pendingInvites")}</h3><span className="pill">{team.invitations.length}</span></div><div className="team-list">{team.invitations.map((invite) => <div className="team-row" key={invite.id}><span className="team-member-icon"><Mail size={15} /></span><div className="team-member-info"><strong>{invite.email}</strong><small>{t("expiresOn", { date: new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(invite.expiresAt)) })}</small></div><span className="team-role-chip">{t(invite.role)}</span></div>)}</div></div>}
    </>}
  </section>;
}
