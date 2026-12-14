"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { useTheme } from "@/components/theme-provider";
import { Activity, Eye, EyeOff, Monitor, Moon, Sun, Shield, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/feedback/confirm-dialog";
import { useToast } from "@/components/feedback/toast";
import { authClient } from "@/lib/auth/client";
import { getInitials } from "@/lib/auth/initials";
import { clearClientAssessmentState } from "@/lib/client/assessment-state";

type Profile = { name: string; email: string; createdAt: string };
type Session = { id: string; createdAt: string; updatedAt: string; expiresAt: string; current: boolean };
type Snapshot = { user: Profile; sessions: Session[]; currentSessionId: string };
type ConfirmAction = { title: string; description: string; label: string; action: () => Promise<void>; destructive?: boolean } | null;

function date(value: string) { return new Date(value).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }); }

export function AccountSettings({ initialUser }: { initialUser: Profile }) {
  const router = useRouter();
  const toast = useToast();
  const { theme, setTheme } = useTheme();
  const [snapshot, setSnapshot] = React.useState<Snapshot | null>(null);
  const [name, setName] = React.useState(initialUser.name);
  const [currentPassword, setCurrentPassword] = React.useState("");
  const [newPassword, setNewPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [deletePassword, setDeletePassword] = React.useState("");
  const [deleteConfirmation, setDeleteConfirmation] = React.useState("");
  const [showCurrent, setShowCurrent] = React.useState(false);
  const [showNew, setShowNew] = React.useState(false);
  const [showDelete, setShowDelete] = React.useState(false);
  const [busy, setBusy] = React.useState("");
  const [confirmAction, setConfirmAction] = React.useState<ConfirmAction>(null);

  const load = React.useCallback(async () => {
    const response = await fetch("/api/account", { cache: "no-store" });
    if (response.status === 401) { router.replace("/login"); return; }
    if (!response.ok) throw new Error("Account settings could not be loaded.");
    const data = await response.json() as Snapshot;
    setSnapshot(data);
    setName(data.user.name);
  }, [router]);
  // Load the protected account snapshot after hydration; the server page already renders profile basics.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  React.useEffect(() => { void load().catch(() => toast("error", "Could not load account settings")); }, [load, toast]);

  async function post(body: Record<string, unknown>) {
    const response = await fetch("/api/account", { method: "POST", headers: { "Content-Type": "application/json", "X-Requested-With": "CardioAI" }, body: JSON.stringify(body), cache: "no-store" });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(typeof data.message === "string" ? data.message : "The account request could not be completed.");
    return data;
  }

  async function saveName(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (trimmed.length < 2 || trimmed.length > 100) { toast("error", "Enter a name between 2 and 100 characters."); return; }
    setBusy("profile");
    try {
      const result = await authClient.updateUser({ name: trimmed });
      if (result.error) throw new Error("Your profile could not be updated.");
      setName(trimmed);
      toast("success", "Profile updated", "Your name and avatar initials are up to date.");
      await load();
      router.refresh();
    } catch (error) { toast("error", error instanceof Error ? error.message : "Your profile could not be updated."); }
    finally { setBusy(""); }
  }

  async function changePassword(event: React.FormEvent) {
    event.preventDefault();
    if (newPassword !== confirmPassword) { toast("error", "New passwords do not match."); return; }
    setBusy("password");
    try {
      await post({ action: "change-password", currentPassword, newPassword });
      setCurrentPassword(""); setNewPassword(""); setConfirmPassword("");
      toast("success", "Password changed", "Other signed-in sessions were revoked.");
      await load();
    } catch (error) { toast("error", error instanceof Error ? error.message : "Password could not be changed."); }
    finally { setBusy(""); }
  }

  async function signOut() {
    await authClient.signOut();
    clearClientAssessmentState();
    router.replace("/login");
    router.refresh();
  }

  function ask(action: ConfirmAction) { setConfirmAction(action); }
  async function executeConfirmed() {
    if (!confirmAction) return;
    setBusy("session");
    try { await confirmAction.action(); }
    catch (error) { toast("error", error instanceof Error ? error.message : "The session action failed."); }
    finally { setBusy(""); setConfirmAction(null); }
  }

  function revokeOne(session: Session) {
    ask({ title: session.current ? "Sign out this device?" : "Revoke this session?", description: "This session will lose access to CardioAI immediately.", label: session.current ? "Sign Out" : "Revoke Session", destructive: true, action: async () => { await post({ action: "revoke-session", sessionId: session.id }); toast("success", "Session revoked"); if (session.current) await signOut(); else await load(); } });
  }

  function revokeGroup(all: boolean) {
    ask({ title: all ? "Sign out everywhere?" : "Sign out other devices?", description: all ? "Every CardioAI session, including this device, will be revoked." : "All other CardioAI sessions will be revoked. This device stays signed in.", label: all ? "Sign Out Everywhere" : "Sign Out Other Devices", destructive: true, action: async () => { await post({ action: all ? "revoke-all" : "revoke-others" }); if (all) await signOut(); else { toast("success", "Other sessions revoked"); await load(); } } });
  }

  async function deleteAccount(event: React.FormEvent) {
    event.preventDefault();
    if (deleteConfirmation !== "DELETE") { toast("error", "Type DELETE to confirm account removal."); return; }
    ask({ title: "Permanently delete your account?", description: "Your account, all active sessions, and assessment history owned by this account will be permanently deleted. The existing unassigned legacy record will not be affected.", label: "Delete Account", destructive: true, action: async () => { await post({ action: "delete-account", currentPassword: deletePassword, confirmation: "DELETE" }); setDeletePassword(""); setDeleteConfirmation(""); clearClientAssessmentState(); router.replace("/login?accountDeleted=1"); router.refresh(); } });
  }

  const modes = [{ value: "light", label: "Light", Icon: Sun }, { value: "dark", label: "Dark", Icon: Moon }, { value: "system", label: "System", Icon: Monitor }] as const;
  const user = snapshot?.user ?? initialUser;

  return <div className="space-y-7">
    <header><p className="text-sm font-semibold text-teal-700 dark:text-teal-300">Account settings</p><h1 className="mt-1 text-3xl font-bold tracking-tight text-brand-950 dark:text-slate-100">Your account</h1><p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-300">Manage your profile, security, appearance, privacy, and signed-in devices.</p></header>
    <nav aria-label="Account settings sections" className="flex flex-wrap gap-2 text-sm">{["overview","personal-information","security","appearance","privacy","active-sessions","danger-zone"].map((section) => <a key={section} href={`#${section}`} className="inline-flex min-h-11 items-center rounded-full border border-slate-200 px-3 capitalize text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">{section.replaceAll("-", " ")}</a>)}</nav>

    <section id="overview" aria-labelledby="overview-title"><Card><CardContent className="flex flex-col gap-5 pt-6 sm:flex-row sm:items-center"><div aria-hidden="true" className="flex size-16 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xl font-bold text-brand-800 ring-4 ring-brand-50 dark:bg-slate-700 dark:text-teal-200 dark:ring-slate-800">{getInitials(user.name)}</div><div className="min-w-0 flex-1"><h2 id="overview-title" className="text-xl font-semibold text-slate-900 dark:text-slate-100">{user.name}</h2><p className="break-all text-sm text-slate-600 dark:text-slate-300">{user.email}</p><p className="mt-1 text-xs text-slate-500">CardioAI account since {date(user.createdAt)}</p></div><span className="inline-flex items-center gap-2 text-sm text-teal-800 dark:text-teal-300"><Shield className="size-4" aria-hidden="true"/>Protected account</span></CardContent></Card></section>

    <section id="personal-information" aria-labelledby="personal-title"><Card><CardHeader><CardTitle id="personal-title">Personal Information</CardTitle><CardDescription>Update your display name. Your registered email remains read-only.</CardDescription></CardHeader><CardContent><form onSubmit={saveName} className="grid grid-cols-1 gap-4 sm:grid-cols-2"><div className="space-y-2"><Label htmlFor="account-name">Full name</Label><Input id="account-name" value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={100} required autoComplete="name" /></div><div className="space-y-2"><Label htmlFor="account-email">Registered email address</Label><Input id="account-email" value={user.email} readOnly aria-readonly="true" className="bg-slate-50 dark:bg-slate-800" /></div><div className="sm:col-span-2"><Button disabled={busy === "profile"}>{busy === "profile" ? "Saving…" : "Save Changes"}</Button></div></form></CardContent></Card></section>

    <section id="security" aria-labelledby="security-title"><Card><CardHeader><CardTitle id="security-title">Security</CardTitle><CardDescription>Change your password. Your current password is required, and other devices will be signed out.</CardDescription></CardHeader><CardContent><form onSubmit={changePassword} className="grid grid-cols-1 gap-4 sm:grid-cols-2"><PasswordField label="Current password" value={currentPassword} onChange={setCurrentPassword} visible={showCurrent} onToggle={() => setShowCurrent(!showCurrent)} autoComplete="current-password"/><PasswordField label="New password" value={newPassword} onChange={setNewPassword} visible={showNew} onToggle={() => setShowNew(!showNew)} autoComplete="new-password"/><PasswordField label="Confirm new password" value={confirmPassword} onChange={setConfirmPassword} visible={showNew} onToggle={() => setShowNew(!showNew)} autoComplete="new-password"/><p className="text-xs leading-relaxed text-slate-500 sm:col-span-2">Use at least 12 characters with three character types, or a long four-word passphrase.</p><div className="sm:col-span-2"><Button disabled={busy === "password"}>{busy === "password" ? "Updating…" : "Change Password"}</Button></div></form><p className="mt-4 text-sm"><a href="/forgot-password" className="font-medium text-brand-700 underline dark:text-teal-300">Forgot your password?</a></p></CardContent></Card></section>

    <section id="appearance" aria-labelledby="appearance-title"><Card><CardHeader><CardTitle id="appearance-title">Appearance</CardTitle><CardDescription>Choose the appearance used throughout CardioAI. This stays synchronized with the navigation theme switcher.</CardDescription></CardHeader><CardContent><fieldset><legend className="sr-only">Theme preference</legend><div className="grid grid-cols-1 gap-3 sm:grid-cols-3">{modes.map(({value,label,Icon})=><label key={value} className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-lg border p-3 text-sm font-medium focus-within:ring-2 focus-within:ring-brand-500 ${theme===value?"border-brand-600 bg-brand-50 text-brand-900 dark:bg-slate-800 dark:text-teal-200":"border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-200"}`}><input className="accent-brand-700" type="radio" name="theme" value={value} checked={theme===value} onChange={()=>setTheme(value)} /><Icon className="size-4" aria-hidden="true"/>{label}</label>)}</div></fieldset></CardContent></Card></section>

    <section id="privacy" aria-labelledby="privacy-title"><Card><CardHeader><CardTitle id="privacy-title">Privacy</CardTitle><CardDescription>Your choices and the information CardioAI retains.</CardDescription></CardHeader><CardContent className="space-y-4 text-sm leading-relaxed text-slate-700 dark:text-slate-200"><div className="rounded-lg bg-slate-50 p-4 dark:bg-slate-800/70"><p className="font-semibold">Assessment history is opt-in for each assessment</p><p className="mt-1">CardioAI does not store raw health measurements in assessment history. When you explicitly choose to save a result, the prediction, probability, risk category, model version, and date are associated with your account. Saving is never enabled by an account-wide preference.</p></div><div className="flex flex-wrap gap-4"><a className="font-medium text-brand-700 underline dark:text-teal-300" href="/privacy">Read the Privacy Policy</a><a className="font-medium text-brand-700 underline dark:text-teal-300" href="/history">Manage assessment history</a></div><p className="flex gap-2 text-xs text-slate-500"><Activity className="size-4 shrink-0" aria-hidden="true"/>CardioAI is an academic educational project, not a medical service. Predictions are not a diagnosis and should not replace professional medical advice.</p></CardContent></Card></section>

    <section id="active-sessions" aria-labelledby="sessions-title"><Card><CardHeader><CardTitle id="sessions-title">Active Sessions</CardTitle><CardDescription>Review session start, last activity, and expiry. Browser/device details are omitted because they are not reliably available.</CardDescription></CardHeader><CardContent className="space-y-4">{snapshot ? snapshot.sessions.length ? <ul className="divide-y divide-slate-200 dark:divide-slate-700">{snapshot.sessions.map((session)=> <li key={session.id} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0 sm:flex-row sm:items-center"><div className="min-w-0 flex-1"><p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">{session.current?"This device":"Signed-in session"}{session.current&&<span className="rounded-full bg-teal-100 px-2 py-0.5 text-xs text-teal-900 dark:bg-teal-950 dark:text-teal-200">Current</span>}</p><p className="mt-1 text-xs text-slate-500">Started {date(session.createdAt)} · Last activity {date(session.updatedAt)} · Expires {date(session.expiresAt)}</p></div><Button variant="outline" size="sm" disabled={busy==="session"} onClick={()=>revokeOne(session)}>Revoke</Button></li>)}</ul> : <p className="text-sm text-slate-600 dark:text-slate-300">No active sessions were returned.</p> : <p role="status" className="text-sm text-slate-500">Loading sessions…</p>}<div className="flex flex-wrap gap-2 border-t border-slate-200 pt-4 dark:border-slate-700"><Button variant="outline" onClick={()=>revokeGroup(false)} disabled={busy==="session"}>Sign Out Other Devices</Button><Button variant="outline" onClick={()=>revokeGroup(true)} disabled={busy==="session"}>Sign Out Everywhere</Button></div></CardContent></Card></section>

    <section id="danger-zone" aria-labelledby="danger-title"><Card className="border-red-200 dark:border-red-900"><CardHeader><CardTitle id="danger-title" className="text-red-800 dark:text-red-300">Danger Zone</CardTitle><CardDescription>Permanently remove your CardioAI account.</CardDescription></CardHeader><CardContent><form onSubmit={deleteAccount} className="space-y-4"><p className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">Deletion removes your account, active sessions, and account-owned assessment history. It cannot be undone. Unassigned legacy records are not part of your account and will not be deleted.</p><div className="grid grid-cols-1 gap-4 sm:grid-cols-2"><PasswordField label="Current password" value={deletePassword} onChange={setDeletePassword} visible={showDelete} onToggle={()=>setShowDelete(!showDelete)} autoComplete="current-password"/><div className="space-y-2"><Label htmlFor="delete-confirm">Type DELETE to confirm</Label><Input id="delete-confirm" value={deleteConfirmation} onChange={(e)=>setDeleteConfirmation(e.target.value)} autoComplete="off" /></div></div><Button className="bg-red-700 hover:bg-red-800" disabled={busy==="session"}><Trash2 aria-hidden="true"/>Delete Account</Button></form></CardContent></Card></section>

    <ConfirmDialog open={Boolean(confirmAction)} title={confirmAction?.title ?? "Confirm"} description={confirmAction?.description} confirmLabel={busy==="session"?"Working…":confirmAction?.label} destructive={confirmAction?.destructive} busy={busy==="session"} onCancel={()=>setConfirmAction(null)} onConfirm={()=>void executeConfirmed()} />
  </div>;
}

function PasswordField({label,value,onChange,visible,onToggle,autoComplete}:{label:string;value:string;onChange:(value:string)=>void;visible:boolean;onToggle:()=>void;autoComplete:string}) {
  const id=React.useId();
  return <div className="space-y-2"><Label htmlFor={id}>{label}</Label><div className="relative"><Input id={id} type={visible?"text":"password"} value={value} onChange={(e)=>onChange(e.target.value)} autoComplete={autoComplete} required maxLength={128} className="pr-11"/><button type="button" aria-label={visible?"Hide password":"Show password"} onClick={onToggle} className="absolute inset-y-0 right-1 inline-flex w-10 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 dark:hover:bg-slate-800">{visible?<EyeOff className="size-4" aria-hidden="true"/>:<Eye className="size-4" aria-hidden="true"/>}</button></div></div>;
}
