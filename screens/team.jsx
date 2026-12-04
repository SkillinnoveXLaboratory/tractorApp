import React, { useState } from "react";
import { Alert, Linking, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { apiRequest } from "../lib/api";
import { useResource } from "../lib/hooks";
import { colors, formatDate, money, radius, shadow, shortId, space, type } from "../lib/theme";
import { hasPoint } from "../lib/location";
import {
  Avatar,
  Badge,
  Button,
  Card,
  DataState,
  EmptyState,
  Field,
  Header,
  Icon,
  IconButton,
  InlineError,
  KeyValue,
  ListRow,
  LoadingState,
  Notice,
  Screen,
  SectionHeader,
  Segmented,
  Sheet,
  StatTile,
  StatusBadge,
  StickyFooter,
} from "../components/ui";
import { Thumb } from "../components/media";
import { DrawerMenu, NAV_FAB_OFFSET } from "../components/shell";
import { StepTimeline } from "./market";

// Workers: a vendor's drivers and a shop's delivery partners. The employer adds them, sets the pay for each job,
// verifies their payout details and pays their withdrawal requests outside the app (UPI, bank or cash), then
// records the payment here. Workers see their earnings, balance and every payment. The server checks everything.

const WORKER = {
  vendor: { role: "driver", one: "driver", many: "Drivers", title: "Drivers", icon: "car-outline", job: "job" },
  shopkeeper: { role: "delivery", one: "delivery partner", many: "Delivery partners", title: "Delivery team", icon: "bicycle-outline", job: "delivery" },
};
const REFERENCE = /^[A-Za-z0-9]{6,40}$/;
const ACCOUNT = /^\d{9,18}$/;
const IFSC = /^[A-Z]{4}0[A-Z0-9]{6}$/;
const VPA = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z][a-zA-Z0-9]{1,64}$/;
const PAN = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

const DETAILS_BADGE = {
  missing: ["No payout details", "neutral", "alert-circle-outline"],
  pending: ["Details to verify", "warning", "hourglass-outline"],
  verified: ["Details verified", "success", "shield-checkmark-outline"],
  rejected: ["Details rejected", "danger", "close-circle-outline"],
};
const WITHDRAWAL_BADGE = {
  requested: ["Waiting", "warning", "hourglass-outline"],
  paid: ["Paid", "success", "checkmark-circle"],
  rejected: ["Rejected", "danger", "close-circle-outline"],
  cancelled: ["Cancelled", "neutral", "remove-circle-outline"],
};
const PAID_VIA = { upi: "UPI", bank: "Bank transfer", cash: "Cash" };

const destinationText = (d) => (!d ? "—" : d.method === "upi" ? `UPI · ${d.vpa || d.vpaMasked}` : `A/c ${d.accountNumber || d.accountMasked} · ${d.ifsc}`);
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const call = (mobile) => mobile && Linking.openURL(`tel:${mobile}`).catch(() => {});
function openMapsTo(place, label) {
  if (hasPoint(place)) {
    const name = encodeURIComponent(label || "Destination");
    const url = Platform.OS === "ios" ? `maps:0,0?q=${name}@${place.latitude},${place.longitude}` : `geo:${place.latitude},${place.longitude}?q=${place.latitude},${place.longitude}(${name})`;
    Linking.openURL(url).catch(() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${place.latitude},${place.longitude}`));
    return;
  }
  const query = encodeURIComponent(place?.address || label || "");
  if (!query) return;
  Linking.openURL(Platform.OS === "ios" ? `maps:0,0?q=${query}` : `geo:0,0?q=${query}`).catch(() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${query}`));
}

function WithdrawalBadge({ w }) {
  const [label, tone, icon] = WITHDRAWAL_BADGE[w.status] || [w.status, "neutral"];
  return (
    <View style={styles.badges}>
      <Badge label={label} tone={tone} icon={icon} />
      {w.dispute?.open ? <Badge label="Not received" tone="danger" icon="warning-outline" /> : null}
    </View>
  );
}

// ---------- Employer: team ----------

function WorkerForm({ token, kind, worker, onSaved, onCancel }) {
  const editing = !!worker;
  const [fullName, setFullName] = useState(worker?.fullName || ""),
    [email, setEmail] = useState(""),
    [mobile, setMobile] = useState(worker?.mobile || ""),
    [location, setLocation] = useState(""),
    [password, setPassword] = useState(""),
    [confirmPassword, setConfirmPassword] = useState(""),
    [saving, setSaving] = useState(false),
    [error, setError] = useState("");
  const submit = async () => {
    if (fullName.trim().length < 2) return setError("Enter the full name.");
    if (!editing && !/^\S+@\S+\.\S+$/.test(email.trim())) return setError("Enter a valid email address.");
    if (mobile.replace(/\D/g, "").length < 10) return setError("Enter a valid 10-digit mobile number.");
    if (!editing && password.length < 8) return setError("Use a password of at least 8 characters.");
    if (!editing && password !== confirmPassword) return setError("Passwords do not match.");
    setSaving(true);
    setError("");
    try {
      const result = editing
        ? await apiRequest(`/team/${worker._id}`, { method: "PATCH", token, body: { fullName: fullName.trim(), mobile: mobile.trim() } })
        : await apiRequest("/team", { method: "POST", token, body: { fullName: fullName.trim(), email: email.trim().toLowerCase(), mobile: mobile.trim(), password, confirmPassword, location: { address: location.trim() } } });
      onSaved(result.worker, result.message);
    } catch (e) {
      setError(e.message || "Couldn’t save.");
      setSaving(false);
    }
  };
  return (
    <>
      {!editing ? <Notice icon="key-outline" text={`Share the email and password with your ${kind.one}. They can sign in straight away.`} /> : null}
      <Field label="Full name" icon="person-outline" value={fullName} onChangeText={setFullName} placeholder="Full name" autoCapitalize="words" />
      {!editing ? <Field label="Email" icon="mail-outline" value={email} onChangeText={setEmail} placeholder="name@example.com" keyboardType="email-address" autoCapitalize="none" /> : null}
      <Field label="Mobile number" icon="call-outline" value={mobile} onChangeText={setMobile} placeholder="10-digit number" keyboardType="phone-pad" />
      {!editing ? (
        <>
          <Field label="Base location (optional)" icon="location-outline" value={location} onChangeText={setLocation} placeholder="Village or town" />
          <Field label="Password" icon="lock-closed-outline" value={password} onChangeText={setPassword} placeholder="At least 8 characters" secure />
          <Field label="Confirm password" icon="lock-closed-outline" value={confirmPassword} onChangeText={setConfirmPassword} placeholder="Re-enter password" secure error={confirmPassword && confirmPassword !== password ? "Passwords do not match" : undefined} />
        </>
      ) : null}
      <InlineError message={error} />
      <View style={styles.actions}>
        <Button variant="secondary" onPress={onCancel} style={{ flex: 1 }} unlocked>
          Cancel
        </Button>
        <Button loading={saving} onPress={submit} style={{ flex: 1.6 }} unlocked={editing}>
          {editing ? "Save" : `Create ${kind.one}`}
        </Button>
      </View>
    </>
  );
}

function PasswordForm({ token, worker, onDone, onCancel }) {
  const [password, setPassword] = useState(""),
    [confirmPassword, setConfirmPassword] = useState(""),
    [saving, setSaving] = useState(false),
    [error, setError] = useState("");
  const submit = async () => {
    if (password.length < 8) return setError("Use at least 8 characters.");
    if (password !== confirmPassword) return setError("Passwords do not match.");
    setSaving(true);
    try {
      const result = await apiRequest(`/team/${worker._id}/password`, { method: "POST", token, body: { password, confirmPassword } });
      onDone(result.message);
    } catch (e) {
      setError(e.message);
      setSaving(false);
    }
  };
  return (
    <>
      <Notice icon="log-out-outline" tone="warning" text="They’ll be signed out and must sign in with the new password." />
      <Field label="New password" icon="lock-closed-outline" value={password} onChangeText={setPassword} secure placeholder="At least 8 characters" />
      <Field label="Confirm password" icon="lock-closed-outline" value={confirmPassword} onChangeText={setConfirmPassword} secure placeholder="Re-enter password" />
      <InlineError message={error} />
      <View style={styles.actions}>
        <Button variant="secondary" onPress={onCancel} style={{ flex: 1 }} unlocked>
          Back
        </Button>
        <Button loading={saving} onPress={submit} style={{ flex: 1.6 }} unlocked>
          Set password
        </Button>
      </View>
    </>
  );
}

// One team member: balance, full payout details (only the employer sees them), verify/reject, edit, suspend, reset password.
function MemberSheet({ token, kind, member, onClose, onChanged, notify }) {
  const [mode, setMode] = useState("view"),
    [busy, setBusy] = useState(""),
    [note, setNote] = useState(""),
    [error, setError] = useState("");
  const res = useResource(`${token}:payout:${member._id}`, () => apiRequest(`/team/${member._id}/payout-details`, { token }));
  const d = res.data?.payoutDetails;
  const wallet = res.data?.wallet || member.wallet || {};
  const suspended = member.status === "suspended";
  const review = async (decision) => {
    if (decision === "reject" && note.trim().length < 3) return setError("Tell them what’s wrong so they can fix it.");
    setBusy(decision);
    setError("");
    try {
      const result = await apiRequest(`/team/${member._id}/payout-details/review`, { method: "POST", token, body: { decision, note: note.trim() } });
      res.setData((current) => ({ ...current, payoutDetails: { ...current.payoutDetails, ...result.payoutDetails } }));
      setMode("view");
      setNote("");
      onChanged({ ...member, payoutStatus: result.payoutDetails.status });
      notify(result.message);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy("");
    }
  };
  const setStatus = (next) => {
    const run = async () => {
      setBusy("status");
      try {
        const result = await apiRequest(`/team/${member._id}/status`, { method: "PATCH", token, body: { status: next } });
        onChanged({ ...member, status: result.status });
        notify(result.message, 5000);
      } catch (e) {
        notify(e.message);
      } finally {
        setBusy("");
      }
    };
    if (next === "active") return run();
    Alert.alert(`Suspend ${member.fullName}?`, "They’re signed out and can’t sign in or get new jobs until you reactivate them. Money you owe them stays in their balance.", [
      { text: "Keep", style: "cancel" },
      { text: "Suspend", style: "destructive", onPress: run },
    ]);
  };
  return (
    <Sheet visible title={member.fullName} subtitle={`${kind.one[0].toUpperCase()}${kind.one.slice(1)} · ${member.mobile}`} onClose={onClose}>
      {mode === "edit" ? (
        <WorkerForm token={token} kind={kind} worker={member} onCancel={() => setMode("view")} onSaved={(w, message) => { onChanged({ ...member, ...w }); setMode("view"); notify(message); }} />
      ) : mode === "password" ? (
        <PasswordForm token={token} worker={member} onCancel={() => setMode("view")} onDone={(message) => { setMode("view"); notify(message, 5000); }} />
      ) : (
        <>
          {suspended ? <Notice icon="pause-circle-outline" tone="danger" title="Suspended" text="They can’t sign in or get new jobs." /> : null}
          <View style={styles.walletRow}>
            <StatTile label="Earned" value={money(wallet.earned)} icon="trending-up-outline" tone="success" />
            <StatTile label="You owe" value={money((wallet.available || 0) + (wallet.pending || 0))} icon="wallet-outline" tone="warning" hint={wallet.pending ? `${money(wallet.pending)} requested` : undefined} />
          </View>
          <SectionHeader title="Payout details" style={{ marginTop: space.md }} />
          {res.loading && !res.data ? <LoadingState label="Loading…" /> : null}
          <DataState resource={{ ...res, loading: false }} />
          {res.data && !d ? <Notice icon="alert-circle-outline" tone="neutral" text="They haven’t added a bank account or UPI ID yet. They do it in Earnings → Wallet." /> : null}
          {d ? (
            <Card>
              <View style={[styles.between, { marginBottom: space.xs }]}>
                <Text style={type.cardTitle}>{d.method === "upi" ? "UPI" : "Bank account"}</Text>
                <Badge label={DETAILS_BADGE[d.status][0]} tone={DETAILS_BADGE[d.status][1]} icon={DETAILS_BADGE[d.status][2]} />
              </View>
              <KeyValue label="Name" value={d.accountHolder} />
              {d.method === "upi" ? <KeyValue label="UPI ID" value={d.vpa || d.vpaMasked} /> : (
                <>
                  <KeyValue label="Account number" value={d.accountNumber || d.accountMasked} />
                  <KeyValue label="IFSC" value={d.ifsc} />
                </>
              )}
              {d.panMasked ? <KeyValue label="PAN" value={d.panMasked} /> : null}
              <KeyValue label="Added" value={formatDate(d.submittedAt)} last={!d.reviewNote} />
              {d.reviewNote ? <KeyValue label="Your note" value={d.reviewNote} last /> : null}
              {d.status !== "verified" || mode === "reject" ? (
                <>
                  <Text style={[type.meta, { marginTop: space.md }]}>Check the name matches your {kind.one} before you verify. Paying the wrong account can’t be undone.</Text>
                  {mode === "reject" ? <Field label="What’s wrong?" value={note} onChangeText={setNote} placeholder="e.g. Name doesn’t match the bank" maxLength={300} style={{ marginTop: space.md }} /> : null}
                  <InlineError message={error} />
                  <View style={styles.actions}>
                    {mode === "reject" ? (
                      <>
                        <Button variant="secondary" onPress={() => { setMode("view"); setError(""); }} style={{ flex: 1 }} unlocked>Back</Button>
                        <Button variant="danger" loading={busy === "reject"} onPress={() => review("reject")} style={{ flex: 1.4 }} unlocked>Reject</Button>
                      </>
                    ) : (
                      <>
                        {d.status === "pending" ? <Button variant="dangerSoft" onPress={() => setMode("reject")} style={{ flex: 1 }} unlocked>Reject</Button> : null}
                        <Button variant="success" icon="shield-checkmark-outline" loading={busy === "verify"} onPress={() => review("verify")} style={{ flex: 1.4 }} unlocked>Verify</Button>
                      </>
                    )}
                  </View>
                </>
              ) : (
                <Button variant="ghost" size="sm" onPress={() => setMode("reject")} style={{ alignSelf: "flex-start", marginTop: space.sm }} unlocked>
                  Mark as wrong
                </Button>
              )}
            </Card>
          ) : null}
          <SectionHeader title="Account" style={{ marginTop: space.md }} />
          <Card style={{ padding: 0, overflow: "hidden" }}>
            <ListRow icon="call-outline" title="Call" subtitle={member.mobile} onPress={() => call(member.mobile)} unlocked />
            <ListRow icon="create-outline" title="Edit name or mobile" onPress={() => setMode("edit")} unlocked />
            <ListRow icon="key-outline" title="Set a new password" onPress={() => setMode("password")} unlocked />
            <ListRow
              icon={suspended ? "play-circle-outline" : "pause-circle-outline"}
              title={suspended ? "Reactivate" : "Suspend"}
              danger={!suspended}
              last
              onPress={busy ? undefined : () => setStatus(suspended ? "active" : "suspended")}
              unlocked
            />
          </Card>
        </>
      )}
    </Sheet>
  );
}

// A withdrawal request: who to pay and where (full details), then record the payment, reject it, or answer a "not received".
function WithdrawalSheet({ token, item, onClose, onChanged, notify }) {
  const res = useResource(`${token}:withdrawal:${item._id}`, () => apiRequest(`/team/withdrawals/${item._id}`, { token }));
  const w = res.data?.withdrawal || item;
  const dest = w.destination || {};
  const [mode, setMode] = useState("view"),
    [method, setMethod] = useState(dest.method === "upi" ? "upi" : "bank"),
    [reference, setReference] = useState(""),
    [paidOn, setPaidOn] = useState(today()),
    [text, setText] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const act = async (path, body, done) => {
    setBusy(true);
    setError("");
    try {
      const result = await apiRequest(`/team/withdrawals/${w._id}/${path}`, { method: "POST", token, body });
      onChanged({ ...w, ...result.withdrawal, worker: w.worker });
      notify(done || result.message);
      onClose();
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  };
  const pay = () => {
    const ref = reference.trim().replace(/\s+/g, "");
    if (method !== "cash" && !REFERENCE.test(ref)) return setError("Enter the UTR / transaction reference from your UPI or bank app (6–40 letters or numbers).");
    if (method === "cash" && ref && !REFERENCE.test(ref)) return setError("Receipt number can only contain letters and numbers.");
    const day = new Date(`${paidOn}T00:00:00`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(paidOn) || Number.isNaN(day.getTime())) return setError("Enter the date as YYYY-MM-DD.");
    if (day > new Date()) return setError("The date can’t be in the future.");
    // Today → now; an earlier day → the start of that day on this phone. Sent as an exact instant.
    const when = (paidOn === today() ? new Date() : day).toISOString();
    Alert.alert("Record this payment?", `${money(w.amount)} to ${w.worker?.fullName || "them"} by ${PAID_VIA[method]}. They’ll be told it’s paid; it can’t be undone.`, [
      { text: "Check again", style: "cancel" },
      { text: "Yes, I paid", onPress: () => act("pay", { method, reference: ref, paidOn: when, note: text.trim() }) },
    ]);
  };
  // Opens any UPI app with the worker's UPI ID and the amount filled in; the employer still approves it there.
  const openUpi = () => {
    const url = `upi://pay?pa=${encodeURIComponent(dest.vpa)}&pn=${encodeURIComponent(dest.accountHolder || "")}&am=${Number(w.amount).toFixed(2)}&cu=INR&tn=${encodeURIComponent("AgroTrack pay")}`;
    Linking.openURL(url).catch(() => notify("No UPI app found on this phone."));
  };
  const open = w.status === "requested";
  return (
    <Sheet visible title={`${money(w.amount)} for ${w.worker?.fullName || "team member"}`} subtitle={`Requested ${formatDate(w.createdAt)}`} onClose={onClose}>
      <View style={[styles.between, { marginBottom: space.md }]}>
        <WithdrawalBadge w={w} />
        {w.worker?.mobile ? <Button variant="soft" size="sm" icon="call-outline" onPress={() => call(w.worker.mobile)} unlocked>Call</Button> : null}
      </View>
      <DataState resource={res} loadingLabel="Loading…" />
      <Card>
        <Text style={[type.overline, { marginBottom: space.xs }]}>{open ? "Pay to" : "Paid to"}</Text>
        <KeyValue label="Name" value={dest.accountHolder || "—"} />
        {dest.method === "upi" ? <KeyValue label="UPI ID" value={dest.vpa || dest.vpaMasked} last /> : (
          <>
            <KeyValue label="Account number" value={dest.accountNumber || dest.accountMasked} />
            <KeyValue label="IFSC" value={dest.ifsc} last />
          </>
        )}
        {open && dest.method === "upi" && dest.vpa ? (
          <Button variant="soft" icon="phone-portrait-outline" onPress={openUpi} style={{ marginTop: space.md }} unlocked>
            Open UPI app with {money(w.amount)}
          </Button>
        ) : null}
      </Card>
      {w.status === "paid" ? (
        <Card>
          <KeyValue label="Paid by" value={PAID_VIA[w.paidVia]} />
          {w.reference ? <KeyValue label="Reference" value={w.reference} /> : null}
          <KeyValue label="Paid on" value={formatDate(w.paidOn)} last={!w.note} />
          {w.note ? <KeyValue label="Note" value={w.note} last /> : null}
        </Card>
      ) : null}
      {w.status === "rejected" ? <Notice icon="close-circle-outline" tone="danger" title="You rejected this" text={w.rejectReason} /> : null}
      {w.dispute?.open ? <Notice icon="warning-outline" tone="danger" title="They say it didn’t arrive" text={w.dispute.note} /> : null}
      {!w.dispute?.open && w.dispute?.resolvedAt ? <Notice icon="checkmark-done-outline" tone="success" title="Problem resolved" text={w.dispute.resolution} /> : null}

      {open && mode === "view" ? (
        <>
          <Notice icon="information-circle-outline" text="Send the money from your own UPI or bank app (or in cash), then record it here with the transaction reference." />
          <View style={styles.actions}>
            <Button variant="dangerSoft" onPress={() => setMode("reject")} style={{ flex: 1 }} unlocked>Reject</Button>
            <Button variant="success" icon="checkmark-circle-outline" onPress={() => setMode("pay")} style={{ flex: 1.6 }} unlocked>I’ve paid</Button>
          </View>
        </>
      ) : null}
      {open && mode === "pay" ? (
        <>
          <Text style={styles.label}>How did you pay?</Text>
          <Segmented options={[["upi", "UPI", "phone-portrait-outline"], ["bank", "Bank", "business-outline"], ["cash", "Cash", "cash-outline"]]} value={method} onChange={(m) => { setMethod(m); setError(""); }} />
          <Field
            label={method === "cash" ? "Receipt number (optional)" : "UTR / transaction reference"}
            icon="receipt-outline"
            value={reference}
            onChangeText={setReference}
            placeholder={method === "cash" ? "If you gave a receipt" : "e.g. 412345678901"}
            autoCapitalize="characters"
            maxLength={40}
            style={{ marginTop: space.md }}
          />
          <Field label="Paid on" icon="calendar-outline" value={paidOn} onChangeText={setPaidOn} placeholder="YYYY-MM-DD" maxLength={10} hint="Within the last 60 days." />
          <Field label="Note (optional)" value={text} onChangeText={setText} placeholder="Anything they should know" maxLength={300} />
          <InlineError message={error} />
          <View style={styles.actions}>
            <Button variant="secondary" onPress={() => { setMode("view"); setError(""); }} style={{ flex: 1 }} unlocked>Back</Button>
            <Button variant="success" loading={busy} onPress={pay} style={{ flex: 1.6 }} unlocked>Record payment</Button>
          </View>
        </>
      ) : null}
      {open && mode === "reject" ? (
        <>
          <Field label="Reason" value={text} onChangeText={setText} placeholder="e.g. Let’s settle at the end of the month" maxLength={300} />
          <Text style={type.meta}>The amount goes back to their balance; they can ask again.</Text>
          <InlineError message={error} />
          <View style={styles.actions}>
            <Button variant="secondary" onPress={() => { setMode("view"); setError(""); }} style={{ flex: 1 }} unlocked>Back</Button>
            <Button variant="danger" loading={busy} onPress={() => (text.trim().length < 3 ? setError("Give a reason.") : act("reject", { reason: text.trim() }))} style={{ flex: 1.6 }} unlocked>Reject request</Button>
          </View>
        </>
      ) : null}
      {w.dispute?.open ? (
        mode === "resolve" ? (
          <>
            <Field label="Your reply" value={text} onChangeText={setText} placeholder="e.g. Paid again, new UTR 41234…" maxLength={300} />
            <InlineError message={error} />
            <View style={styles.actions}>
              <Button variant="secondary" onPress={() => { setMode("view"); setError(""); }} style={{ flex: 1 }} unlocked>Back</Button>
              <Button loading={busy} onPress={() => (text.trim().length < 3 ? setError("Explain how it was resolved.") : act("resolve", { note: text.trim() }))} style={{ flex: 1.6 }} unlocked>Mark resolved</Button>
            </View>
          </>
        ) : (
          <Button icon="chatbox-ellipses-outline" onPress={() => setMode("resolve")} block unlocked>Reply and resolve</Button>
        )
      ) : null}
    </Sheet>
  );
}

// Employer screen: "Drivers" for vendors, "Delivery team" for shops. Works without Premium except adding people.
export function Team(p) {
  const kind = WORKER[p.user?.role] || WORKER.vendor;
  const [view, setView] = useState("members"),
    [adding, setAdding] = useState(false),
    [member, setMember] = useState(null),
    [withdrawal, setWithdrawal] = useState(null);
  const team = useResource(`${p.token}:team`, () => apiRequest("/team", { token: p.token }));
  const pay = useResource(`${p.token}:teampay`, () => apiRequest("/team/withdrawals", { token: p.token }));
  const list = team.data?.team || [];
  const withdrawals = pay.data?.withdrawals || [];
  const waiting = withdrawals.filter((w) => w.status === "requested");
  const disputes = withdrawals.filter((w) => w.dispute?.open);
  const toReview = pay.data?.detailsToReview || [];
  const owed = list.reduce((sum, w) => sum + (w.wallet?.available || 0) + (w.wallet?.pending || 0), 0);
  const attention = waiting.length + disputes.length + toReview.length;
  const reload = () => { team.reload(); pay.reload(); };
  const add = () => (p.locked ? p.upgrade() : setAdding(true));
  const updateMember = (next) => {
    setMember(next);
    team.setData((current) => current && { ...current, team: current.team.map((w) => (w._id === next._id ? { ...w, ...next } : w)) });
    pay.reload();
  };
  return (
    <>
      <Header
        title={kind.title}
        subtitle={team.data ? `${list.length} in your team · you owe ${money(owed)}` : undefined}
        onBack={p.isTab ? undefined : p.back}
        right={<IconButton icon={p.locked ? "lock-closed-outline" : "person-add-outline"} tone="soft" color={colors.primary} onPress={add} accessibilityLabel={`Add ${kind.one}`} unlocked />}
      />
      <Screen tab={p.isTab} onRefresh={reload} refreshing={(team.loading && !!team.data) || (pay.loading && !!pay.data)}>
        <Segmented
          options={[["members", "Team", "people-outline"], ["payments", attention ? `Payments (${attention})` : "Payments", "wallet-outline"]]}
          value={view}
          onChange={setView}
          style={{ marginBottom: space.lg }}
        />
        {view === "members" ? (
          <>
            <DataState
              resource={team}
              loadingLabel="Loading your team…"
              empty={!!team.data && !list.length}
              emptyProps={{ icon: kind.icon, title: `No ${kind.many.toLowerCase()} yet`, text: `Create an account for each ${kind.one}. They sign in and see only the ${kind.job}s you give them.`, actionLabel: `Add ${kind.one}`, onAction: add }}
            />
            {list.length ? (
              <Notice icon="cash-outline" text={`Set the pay when you assign each ${kind.job} (suggested ${money(team.data.defaultPay)}). It’s added to their balance when the ${kind.job} is done; you pay them from Payments.`} />
            ) : null}
            {list.map((w) => {
              const [label, tone, icon] = DETAILS_BADGE[w.payoutStatus] || DETAILS_BADGE.missing;
              const due = (w.wallet?.available || 0) + (w.wallet?.pending || 0);
              return (
                <Card key={w._id} onPress={() => setMember(w)} style={styles.memberRow} unlocked>
                  <Avatar name={w.fullName} uri={w.avatarUrl} tone="violet" />
                  <View style={{ flex: 1 }}>
                    <View style={styles.between}>
                      <Text style={[type.cardTitle, { flex: 1 }]} numberOfLines={1}>{w.fullName}</Text>
                      <Text style={[styles.amount, !due && { color: colors.muted }]}>{money(due)}</Text>
                    </View>
                    <Text style={type.meta}>{w.mobile} · earned {money(w.wallet?.earned)}</Text>
                    <View style={styles.badges}>
                      {w.status === "suspended" ? <Badge label="Suspended" tone="danger" icon="pause-circle-outline" /> : null}
                      <Badge label={label} tone={tone} icon={icon} />
                      {w.openRequest ? <Badge label={`Asked ${money(w.openRequest)}`} tone="warning" icon="hourglass-outline" /> : null}
                    </View>
                  </View>
                </Card>
              );
            })}
          </>
        ) : (
          <>
            <DataState resource={pay} loadingLabel="Loading payments…" />
            {toReview.length ? <SectionHeader title="Payout details to verify" /> : null}
            {toReview.map((d) => (
              <Card key={d.user?._id} onPress={() => setMember(list.find((w) => w._id === d.user?._id) || { ...d.user, wallet: null })} style={styles.memberRow} unlocked>
                <Avatar name={d.user?.fullName} uri={d.user?.avatarUrl} tone="warning" />
                <View style={{ flex: 1 }}>
                  <Text style={type.cardTitle}>{d.user?.fullName}</Text>
                  <Text style={type.meta}>{d.method === "upi" ? `UPI ${d.vpaMasked}` : `A/c ${d.accountMasked} · ${d.ifsc}`}</Text>
                </View>
                <Badge label="Verify" tone="warning" icon="shield-outline" />
              </Card>
            ))}
            {pay.data && !withdrawals.length && !toReview.length ? (
              <EmptyState compact icon="wallet-outline" title="No payment requests" text={`When a ${kind.one} asks to withdraw their earnings, it shows here.`} />
            ) : null}
            {withdrawals.length ? <SectionHeader title="Withdrawal requests" style={{ marginTop: toReview.length ? space.lg : 0 }} /> : null}
            {withdrawals.map((w) => (
              <Card key={w._id} onPress={() => setWithdrawal(w)} style={styles.memberRow} unlocked>
                <Avatar name={w.worker?.fullName} uri={w.worker?.avatarUrl} tone="violet" />
                <View style={{ flex: 1 }}>
                  <View style={styles.between}>
                    <Text style={[type.cardTitle, { flex: 1 }]} numberOfLines={1}>{w.worker?.fullName || "Team member"}</Text>
                    <Text style={styles.amount}>{money(w.amount)}</Text>
                  </View>
                  <Text style={type.meta}>{formatDate(w.createdAt)} · {destinationText(w.destination)}</Text>
                  <WithdrawalBadge w={w} />
                </View>
              </Card>
            ))}
          </>
        )}
      </Screen>
      {view === "members" && list.length ? (
        <Pressable style={[styles.fab, { bottom: p.isTab ? NAV_FAB_OFFSET : space.xl }]} onPress={add} accessibilityRole="button" accessibilityLabel={p.locked ? `Add ${kind.one}, locked` : `Add ${kind.one}`}>
          <Icon name={p.locked ? "lock-closed" : "person-add"} size={19} color={colors.white} />
          <Text style={styles.fabText}>Add</Text>
        </Pressable>
      ) : null}
      <Sheet visible={adding} title={`Add ${kind.one}`} subtitle="Create their sign-in" onClose={() => setAdding(false)}>
        {adding ? (
          <WorkerForm
            token={p.token}
            kind={kind}
            onCancel={() => setAdding(false)}
            onSaved={(_, message) => {
              setAdding(false);
              team.reload();
              p.notify(message);
            }}
          />
        ) : null}
      </Sheet>
      {member ? <MemberSheet token={p.token} kind={kind} member={member} notify={p.notify} onClose={() => setMember(null)} onChanged={updateMember} /> : null}
      {withdrawal ? (
        <WithdrawalSheet
          token={p.token}
          item={withdrawal}
          notify={p.notify}
          onClose={() => setWithdrawal(null)}
          onChanged={(next) => {
            pay.setData((current) => current && { ...current, withdrawals: current.withdrawals.map((w) => (w._id === next._id ? next : w)) });
            team.reload();
          }}
        />
      ) : null}
    </>
  );
}

// ---------- Worker: wallet ----------

function DetailsForm({ token, details, onSaved, onCancel }) {
  const [method, setMethod] = useState(details?.method || "upi"),
    [accountHolder, setHolder] = useState(details?.accountHolder || ""),
    [accountNumber, setAccount] = useState(""),
    [confirmAccountNumber, setConfirm] = useState(""),
    [ifsc, setIfsc] = useState(details?.ifsc || ""),
    [vpa, setVpa] = useState(""),
    [pan, setPan] = useState(""),
    [saving, setSaving] = useState(false),
    [error, setError] = useState("");
  const submit = async () => {
    if (!/^[A-Za-z][A-Za-z .'-]{1,99}$/.test(accountHolder.trim())) return setError("Enter the name exactly as on your bank account (letters only).");
    if (method === "bank") {
      if (!ACCOUNT.test(accountNumber.replace(/\s/g, ""))) return setError("Enter a valid account number (9–18 digits).");
      if (accountNumber.replace(/\s/g, "") !== confirmAccountNumber.replace(/\s/g, "")) return setError("The two account numbers don’t match.");
      if (!IFSC.test(ifsc.trim().toUpperCase())) return setError("Enter a valid 11-character IFSC (e.g. SBIN0001234).");
    } else if (!VPA.test(vpa.trim())) return setError("Enter a valid UPI ID (e.g. name@okaxis).");
    if (pan && !PAN.test(pan.trim().toUpperCase())) return setError("Enter a valid PAN or leave it empty.");
    setSaving(true);
    setError("");
    try {
      const result = await apiRequest("/wallet/payout-details", { method: "PUT", token, body: { method, accountHolder: accountHolder.trim(), accountNumber, confirmAccountNumber, ifsc: ifsc.trim().toUpperCase(), vpa: vpa.trim(), pan: pan.trim().toUpperCase() } });
      onSaved(result.payoutDetails, result.message);
    } catch (e) {
      setError(e.message);
      setSaving(false);
    }
  };
  return (
    <>
      <Segmented options={[["upi", "UPI ID", "phone-portrait-outline"], ["bank", "Bank account", "business-outline"]]} value={method} onChange={(m) => { setMethod(m); setError(""); }} style={{ marginBottom: space.lg }} />
      <Field label="Name on account" icon="person-outline" value={accountHolder} onChangeText={setHolder} placeholder="As your bank shows it" autoCapitalize="words" maxLength={100} />
      {method === "upi" ? (
        <Field label="UPI ID" icon="at-outline" value={vpa} onChangeText={setVpa} placeholder="name@okaxis" autoCapitalize="none" keyboardType="email-address" maxLength={100} />
      ) : (
        <>
          <Field label="Account number" icon="card-outline" value={accountNumber} onChangeText={setAccount} placeholder="9–18 digits" keyboardType="number-pad" secure maxLength={18} />
          <Field label="Re-enter account number" icon="card-outline" value={confirmAccountNumber} onChangeText={setConfirm} placeholder="Same number again" keyboardType="number-pad" maxLength={18} />
          <Field label="IFSC" icon="business-outline" value={ifsc} onChangeText={(t) => setIfsc(t.toUpperCase())} placeholder="e.g. SBIN0001234" autoCapitalize="characters" maxLength={11} hint="Printed on your passbook or cheque." />
        </>
      )}
      <Field label="PAN (optional)" icon="document-text-outline" value={pan} onChangeText={(t) => setPan(t.toUpperCase())} placeholder="ABCDE1234F" autoCapitalize="characters" maxLength={10} hint="Only the last 4 characters are kept." />
      <Notice icon="lock-closed-outline" text="Stored encrypted. Only your employer sees the full number, to pay you. AgroTrack staff see it masked." />
      <InlineError message={error} />
      <View style={styles.actions}>
        <Button variant="secondary" onPress={onCancel} style={{ flex: 1 }}>Cancel</Button>
        <Button loading={saving} onPress={submit} style={{ flex: 1.6 }}>Save details</Button>
      </View>
    </>
  );
}

export function WorkerWallet(p) {
  const res = useResource(`${p.token}:wallet`, () => apiRequest("/wallet", { token: p.token }));
  const [sheet, setSheet] = useState(null),
    [amount, setAmount] = useState(""),
    [note, setNote] = useState(""),
    [busy, setBusy] = useState(""),
    [error, setError] = useState("");
  const data = res.data;
  const w = data?.wallet || {};
  const d = data?.payoutDetails;
  const list = data?.withdrawals || [];
  const open = list.find((x) => x.status === "requested");
  const employer = data?.employer?.fullName || "your employer";
  const canWithdraw = d?.status === "verified" && !open && w.available >= 1;
  const close = () => { setSheet(null); setError(""); setNote(""); };
  const withdraw = async () => {
    const n = Number(amount);
    if (!Number.isFinite(n) || n < 1) return setError("Enter at least ₹1.");
    if (n > w.available) return setError(`You can withdraw up to ${money(w.available)}.`);
    setBusy("withdraw");
    setError("");
    try {
      const result = await apiRequest("/wallet/withdrawals", { method: "POST", token: p.token, body: { amount: Math.round(n * 100) / 100 } });
      res.setData((current) => ({ ...current, wallet: result.wallet, withdrawals: [result.withdrawal, ...current.withdrawals] }));
      close();
      p.notify(result.message, 4000);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy("");
    }
  };
  const cancel = (item) =>
    Alert.alert("Cancel this request?", `${money(item.amount)} goes back to your balance.`, [
      { text: "Keep", style: "cancel" },
      {
        text: "Cancel request",
        style: "destructive",
        onPress: async () => {
          setBusy(item._id);
          try {
            const result = await apiRequest(`/wallet/withdrawals/${item._id}/cancel`, { method: "POST", token: p.token });
            res.setData((current) => ({ ...current, wallet: result.wallet, withdrawals: current.withdrawals.map((x) => (x._id === item._id ? result.withdrawal : x)) }));
            p.notify(result.message);
          } catch (e) {
            p.notify(e.message);
          } finally {
            setBusy("");
          }
        },
      },
    ]);
  const dispute = async () => {
    if (note.trim().length < 3) return setError("Tell your employer what’s wrong.");
    setBusy("dispute");
    setError("");
    try {
      const result = await apiRequest(`/wallet/withdrawals/${sheet.item._id}/dispute`, { method: "POST", token: p.token, body: { note: note.trim() } });
      res.setData((current) => ({ ...current, withdrawals: current.withdrawals.map((x) => (x._id === result.withdrawal._id ? result.withdrawal : x)) }));
      close();
      p.notify(result.message, 4000);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy("");
    }
  };
  return (
    <>
      <Header title="Wallet" subtitle={`Paid by ${employer}`} onBack={p.back} />
      <Screen onRefresh={res.reload} refreshing={res.loading && !!data}>
        <DataState resource={res} loadingLabel="Loading your wallet…" />
        {data ? (
          <>
            <View style={styles.hero}>
              <Text style={styles.heroLabel}>Available to withdraw</Text>
              <Text style={styles.heroValue}>{money(w.available)}</Text>
              <View style={styles.heroDivider} />
              <View style={styles.between}>
                <Text style={styles.heroMeta}>Earned {money(w.earned)}</Text>
                <Text style={styles.heroMeta}>Paid {money(w.paid)}</Text>
                {w.pending ? <Text style={[styles.heroMeta, { color: "#FDE68A" }]}>Asked {money(w.pending)}</Text> : null}
              </View>
            </View>
            {!d ? <Notice icon="alert-circle-outline" tone="warning" title="Add how you want to be paid" text={`Add your UPI ID or bank account. ${employer} checks it, then you can ask for your money.`} style={{ marginTop: space.lg }} /> : null}
            {d?.status === "pending" ? <Notice icon="hourglass-outline" tone="warning" text={`${employer} is checking your payout details. You can ask for money once they’re verified.`} style={{ marginTop: space.lg }} /> : null}
            {d?.status === "rejected" ? <Notice icon="close-circle-outline" tone="danger" title="Payout details need changes" text={d.reviewNote || "Please check and save them again."} style={{ marginTop: space.lg }} /> : null}
            <Button
              block
              icon="arrow-down-circle-outline"
              disabled={!canWithdraw}
              onPress={() => { setAmount(String(w.available)); setSheet({ kind: "withdraw" }); }}
              style={{ marginTop: space.lg }}
            >
              {open ? "Request waiting" : `Withdraw ${money(w.available)}`}
            </Button>
            <SectionHeader title="Payout details" actionLabel={d ? "Change" : "Add"} onAction={() => setSheet({ kind: "details" })} style={{ marginTop: space.xl }} />
            {d ? (
              <Card>
                <View style={[styles.between, { marginBottom: space.xs }]}>
                  <Text style={type.cardTitle}>{d.method === "upi" ? "UPI" : "Bank account"}</Text>
                  <Badge label={DETAILS_BADGE[d.status][0]} tone={DETAILS_BADGE[d.status][1]} icon={DETAILS_BADGE[d.status][2]} />
                </View>
                <KeyValue label="Name" value={d.accountHolder} />
                {d.method === "upi" ? <KeyValue label="UPI ID" value={d.vpaMasked} last={!d.panMasked} /> : <KeyValue label="Account" value={`${d.accountMasked} · ${d.ifsc}`} last={!d.panMasked} />}
                {d.panMasked ? <KeyValue label="PAN" value={d.panMasked} last /> : null}
              </Card>
            ) : (
              <Card onPress={() => setSheet({ kind: "details" })} style={styles.memberRow}>
                <Icon name="add-circle-outline" size={22} color={colors.primary} />
                <Text style={[type.cardTitle, { color: colors.primary }]}>Add UPI ID or bank account</Text>
              </Card>
            )}
            <SectionHeader title="Withdrawals" style={{ marginTop: space.xl }} />
            {!list.length ? <EmptyState compact icon="receipt-outline" title="No withdrawals yet" text="Your requests and payments show here." /> : null}
            {list.map((item) => (
              <Card key={item._id}>
                <View style={styles.between}>
                  <Text style={styles.amount}>{money(item.amount)}</Text>
                  <WithdrawalBadge w={item} />
                </View>
                <Text style={type.meta}>Asked {formatDate(item.createdAt)} · to {destinationText(item.destination)}</Text>
                {item.status === "paid" ? (
                  <Text style={[type.meta, { color: colors.text, marginTop: 4 }]}>
                    Paid by {PAID_VIA[item.paidVia]} on {formatDate(item.paidOn)}{item.reference ? ` · ref ${item.reference}` : ""}{item.note ? `\n“${item.note}”` : ""}
                  </Text>
                ) : null}
                {item.status === "rejected" ? <Text style={[type.meta, { color: colors.danger, marginTop: 4 }]}>Reason: {item.rejectReason}</Text> : null}
                {item.dispute?.open ? <Text style={[type.meta, { color: colors.danger, marginTop: 4 }]}>You reported: “{item.dispute.note}”. Waiting for {employer}.</Text> : null}
                {!item.dispute?.open && item.dispute?.resolvedAt ? <Text style={[type.meta, { color: colors.success, marginTop: 4 }]}>Reply: {item.dispute.resolution}</Text> : null}
                {item.status === "requested" ? (
                  <Button variant="dangerSoft" size="sm" loading={busy === item._id} onPress={() => cancel(item)} style={{ alignSelf: "flex-start", marginTop: space.md }}>
                    Cancel request
                  </Button>
                ) : null}
                {item.status === "paid" && !item.dispute?.open && !item.dispute?.raisedAt ? (
                  <Button variant="ghost" size="sm" icon="warning-outline" onPress={() => setSheet({ kind: "dispute", item })} style={{ alignSelf: "flex-start", marginTop: space.sm }}>
                    Didn’t get this money?
                  </Button>
                ) : null}
              </Card>
            ))}
          </>
        ) : null}
      </Screen>
      <Sheet visible={sheet?.kind === "details"} title="Payout details" subtitle={`Where ${employer} sends your money`} onClose={close}>
        {sheet?.kind === "details" ? (
          <DetailsForm
            token={p.token}
            details={d}
            onCancel={close}
            onSaved={(details, message) => {
              res.setData((current) => ({ ...current, payoutDetails: details }));
              close();
              p.notify(message, 4000);
            }}
          />
        ) : null}
      </Sheet>
      <Sheet
        visible={sheet?.kind === "withdraw"}
        title="Ask for your money"
        subtitle={`${employer} pays you to ${destinationText(d)}`}
        onClose={close}
        footer={
          <>
            <Button variant="secondary" onPress={close} style={{ flex: 1 }}>Cancel</Button>
            <Button loading={busy === "withdraw"} onPress={withdraw} style={{ flex: 1.6 }}>Send request</Button>
          </>
        }
      >
        <Field label="Amount" prefix="₹" value={amount} onChangeText={(t) => setAmount(t.replace(/[^\d.]/g, ""))} keyboardType="decimal-pad" hint={`Up to ${money(w.available)}`} />
        <Text style={type.meta}>You’ll get a notification when it’s paid. You can have one request at a time.</Text>
        <InlineError message={error} />
      </Sheet>
      <Sheet
        visible={sheet?.kind === "dispute"}
        title="Payment not received?"
        subtitle={sheet?.item ? `${money(sheet.item.amount)} marked paid on ${formatDate(sheet.item.paidOn)}` : undefined}
        onClose={close}
        footer={
          <>
            <Button variant="secondary" onPress={close} style={{ flex: 1 }}>Cancel</Button>
            <Button variant="danger" loading={busy === "dispute"} onPress={dispute} style={{ flex: 1.6 }}>Report</Button>
          </>
        }
      >
        <Text style={[type.body, { marginBottom: space.md }]}>Check your bank or UPI app first. Bank transfers can take a few hours.</Text>
        <Field label="What happened?" value={note} onChangeText={setNote} placeholder="e.g. Nothing came to my account" maxLength={300} multiline />
        <Text style={type.meta}>{employer} and AgroTrack support see this.</Text>
        <InlineError message={error} />
      </Sheet>
    </>
  );
}

// Small card on the Earnings screen that leads to the wallet.
export function WalletCard({ token, go }) {
  const res = useResource(`${token}:walletcard`, () => apiRequest("/wallet", { token }));
  const w = res.data?.wallet;
  const d = res.data?.payoutDetails;
  const hint = !res.data ? "Loading…" : !d ? "Add your UPI or bank to get paid" : d.status !== "verified" ? "Payout details waiting for check" : w.pending ? `${money(w.pending)} requested` : "Tap to withdraw";
  return (
    <Card onPress={() => go("wallet")} style={[styles.memberRow, { marginTop: space.lg }]}>
      <View style={styles.walletIcon}>
        <Icon name="wallet" size={22} color={colors.primary} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={type.overline}>Wallet balance</Text>
        <Text style={styles.amount}>{w ? money(w.available) : "—"}</Text>
        <Text style={type.meta}>{hint}</Text>
      </View>
      <Icon name="chevron-forward" size={18} color={colors.subtle} />
    </Card>
  );
}

// ---------- Delivery partner ----------

const DELIVERY_STEPS = [
  ["confirmed", "Shop is packing", "time-outline"],
  ["packed", "Ready for pickup", "cube-outline"],
  ["out_for_delivery", "On the way", "bicycle-outline"],
  ["delivered", "Delivered", "home-outline"],
];
const ACTIVE_DELIVERY = ["confirmed", "packed", "out_for_delivery"];
const cashDue = (o) => o.paymentMethod !== "online" && o.paymentStatus !== "received";

function DeliveryCard({ order, onPress }) {
  return (
    <Card onPress={onPress} style={styles.deliveryRow}>
      <Thumb uri={order.items?.[0]?.image} style={styles.deliveryThumb} icon="cube-outline" />
      <View style={{ flex: 1 }}>
        <View style={styles.between}>
          <Text style={type.cardTitle}>#{shortId(order._id)}</Text>
          <Text style={[styles.amount, { color: colors.success }]}>+{money(order.deliveryPay)}</Text>
        </View>
        <Text style={type.meta} numberOfLines={1}>To {order.buyer?.fullName || "customer"} · {order.deliveryAddress}</Text>
        <View style={styles.badges}>
          <StatusBadge status={order.status} />
          {cashDue(order) && order.status !== "delivered" && order.status !== "cancelled" ? <Badge label={`Collect ${money(order.amount)}`} tone="warning" icon="cash-outline" /> : null}
        </View>
      </View>
    </Card>
  );
}

export function DeliveryHome(p) {
  const [drawer, setDrawer] = useState(false);
  const res = useResource(p.token, async () => {
    const [orderData, dash] = await Promise.all([apiRequest("/orders", { token: p.token }), apiRequest("/dashboard", { token: p.token })]);
    return { orders: orderData.orders || [], metrics: dash.metrics || {} };
  });
  const ready = !!res.data;
  const orders = res.data?.orders || [];
  const m = res.data?.metrics || {};
  const active = orders.filter((o) => ACTIVE_DELIVERY.includes(o.status));
  const done = orders.filter((o) => o.status === "delivered");
  const focus = active.find((o) => o.status === "out_for_delivery") || active.find((o) => o.status === "packed") || active[0];
  return (
    <View style={{ flex: 1 }}>
      <View style={styles.top}>
        <IconButton icon="menu" onPress={() => setDrawer(true)} accessibilityLabel="Open menu" />
        <View style={{ flex: 1 }}>
          <Text style={type.meta}>Delivery partner</Text>
          <Text style={styles.topName} numberOfLines={1}>{p.user?.fullName || "Delivery"}</Text>
        </View>
        <Pressable onPress={() => p.go("profile")} accessibilityRole="button" accessibilityLabel="Open profile">
          <Avatar name={p.user?.fullName} uri={p.user?.avatarUrl} tone="violet" />
        </Pressable>
      </View>
      <Screen tab onRefresh={res.reload} refreshing={res.loading && ready}>
        {res.error && !ready ? <DataState resource={res} /> : null}
        {focus ? (
          <Pressable onPress={() => p.go("orderDetail", focus)} accessibilityRole="button" style={styles.focus}>
            <View style={styles.between}>
              <Text style={styles.focusEyebrow}>{focus.status === "out_for_delivery" ? "DELIVER NOW" : focus.status === "packed" ? "PICK UP NOW" : "NEXT DELIVERY"}</Text>
              <StatusBadge status={focus.status} />
            </View>
            <Text style={styles.focusTitle} numberOfLines={1}>{focus.buyer?.fullName || `Order #${shortId(focus._id)}`}</Text>
            <View style={styles.focusMeta}>
              <Icon name="location-outline" size={15} color="#BFDBFE" />
              <Text style={styles.focusText} numberOfLines={2}>{focus.deliveryAddress}</Text>
            </View>
            <View style={styles.focusCta}>
              <Text style={styles.focusCtaText}>{cashDue(focus) ? `Collect ${money(focus.amount)} · ` : ""}You earn {money(focus.deliveryPay)}</Text>
              <Icon name="arrow-forward" size={18} color={colors.primaryDeep} />
            </View>
          </Pressable>
        ) : null}
        <View style={styles.walletRow}>
          <StatTile label="Active" value={ready ? (m.activeJobs ?? active.length) : "—"} icon="bicycle-outline" tone="primary" />
          <StatTile label="Delivered" value={ready ? (m.completedJobs ?? done.length) : "—"} icon="checkmark-done-outline" tone="success" />
        </View>
        <SectionHeader title="Current deliveries" onAction={orders.length ? () => p.go("orders") : undefined} style={{ marginTop: space.xl }} />
        {res.loading && !ready ? <DataState resource={res} loadingLabel="Loading your deliveries…" /> : null}
        {ready && !active.length ? <EmptyState compact icon="bicycle-outline" title="No deliveries right now" text="Orders your shop gives you will appear here." /> : null}
        {active.map((o) => <DeliveryCard key={o._id} order={o} onPress={() => p.go("orderDetail", o)} />)}
        {done.length ? <SectionHeader title="Recently delivered" style={{ marginTop: space.xl }} /> : null}
        {done.slice(0, 5).map((o) => <DeliveryCard key={o._id} order={o} onPress={() => p.go("orderDetail", o)} />)}
      </Screen>
      <DrawerMenu visible={drawer} onClose={() => setDrawer(false)} user={p.user} go={p.go} signOut={p.signOut} current="home" />
    </View>
  );
}

export function DeliveryList(p) {
  const [filter, setFilter] = useState("active");
  const res = useResource(p.token, async () => (await apiRequest("/orders", { token: p.token })).orders || []);
  const all = res.data || [];
  const list = all.filter((o) => (filter === "active" ? ACTIVE_DELIVERY.includes(o.status) : filter === "delivered" ? o.status === "delivered" : true));
  return (
    <>
      <Header title="My deliveries" subtitle="Orders your shop gave you" onBack={p.isTab ? undefined : p.back} />
      <Screen tab={p.isTab} onRefresh={res.reload} refreshing={res.loading && !!res.data}>
        <Segmented options={[["active", "Active"], ["delivered", "Delivered"], ["all", "All"]]} value={filter} onChange={setFilter} style={{ marginBottom: space.lg }} />
        <DataState resource={res} loadingLabel="Loading deliveries…" empty={!!res.data && !list.length} emptyProps={{ icon: "bicycle-outline", title: "Nothing here", text: filter === "active" ? "No deliveries waiting for you." : "No deliveries yet." }} />
        {list.map((o) => <DeliveryCard key={o._id} order={o} onPress={() => p.go("orderDetail", o)} />)}
      </Screen>
    </>
  );
}

export function DeliveryDetail(p) {
  const [order, setOrder] = useState(p.order || {}),
    [busy, setBusy] = useState(false),
    [delivering, setDelivering] = useState(false),
    [method, setMethod] = useState(order.paymentMethod === "upi" ? "upi" : "cod"),
    [reference, setReference] = useState(""),
    [error, setError] = useState("");
  const due = cashDue(order);
  const seller = order.seller || {};
  const buyer = order.buyer || {};
  const update = async (status, collection) => {
    setBusy(true);
    setError("");
    try {
      const result = await apiRequest(`/orders/${order._id}/delivery-status`, { method: "PATCH", token: p.token, body: { status, collection } });
      setOrder(result.order);
      setDelivering(false);
      p.notify(result.message);
    } catch (e) {
      if (delivering) setError(e.message);
      else p.notify(e.message);
    } finally {
      setBusy(false);
    }
  };
  const deliver = () => {
    if (!due) return update("delivered");
    const ref = reference.trim().replace(/\s+/g, "");
    if (method === "upi" && !REFERENCE.test(ref)) return setError("Enter the UPI reference from the customer’s payment screen (6–40 letters or numbers).");
    return update("delivered", { method, amount: method === "none" ? 0 : order.amount, reference: method === "upi" ? ref : "" });
  };
  let footer = null;
  if (order.status === "packed")
    footer = <Button block icon="cube-outline" loading={busy} onPress={() => update("out_for_delivery")} style={{ flex: 1 }}>I’ve picked it up</Button>;
  else if (order.status === "out_for_delivery")
    footer = <Button block variant="success" icon="home-outline" disabled={busy} onPress={() => (due ? setDelivering(true) : Alert.alert("Mark as delivered?", "Only once the customer has the order.", [{ text: "Not yet", style: "cancel" }, { text: "Delivered", onPress: deliver }]))} style={{ flex: 1 }}>Mark delivered</Button>;
  return (
    <>
      <Header title={`Delivery #${shortId(order._id)}`} subtitle={formatDate(order.createdAt)} onBack={p.back} />
      <Screen footer={!!footer}>
        <Card>
          <View style={[styles.between, { marginBottom: space.lg }]}>
            <Text style={type.section}>Status</Text>
            <StatusBadge status={order.status} />
          </View>
          {order.status === "cancelled" ? (
            <Notice icon="close-circle-outline" tone="danger" title="Cancelled" text="The shop cancelled this order. Don’t deliver it." style={{ marginBottom: 0 }} />
          ) : (
            <StepTimeline steps={DELIVERY_STEPS} current={order.status} />
          )}
          {order.status === "confirmed" ? <Text style={[type.meta, { marginTop: space.md }]}>The shop is packing it. You can pick it up once it’s marked packed.</Text> : null}
        </Card>
        <Card>
          <View style={styles.between}>
            <Text style={type.section}>Your pay</Text>
            <Text style={[styles.amount, { color: colors.success }]}>{money(order.deliveryPay)}</Text>
          </View>
          <Text style={type.meta}>{order.status === "delivered" ? "Added to your wallet." : "Added to your wallet when you deliver it."}</Text>
        </Card>
        {due && order.status !== "cancelled" ? (
          <Notice icon="cash-outline" tone="warning" title={`Collect ${money(order.amount)}`} text={`The customer pays on delivery (${order.paymentMethod === "upi" ? "UPI" : "cash"}). Hand it to the shop; they confirm they received it.`} />
        ) : order.paymentStatus === "received" ? (
          <Notice icon="checkmark-circle-outline" tone="success" text="Already paid. Don’t collect any money." />
        ) : null}
        {order.collection?.method ? (
          <Card>
            <Text style={[type.overline, { marginBottom: space.xs }]}>You recorded</Text>
            <KeyValue label="Collected" value={order.collection.method === "none" ? "Not paid" : `${money(order.collection.amount)} by ${order.collection.method === "upi" ? "UPI" : "cash"}`} last={!order.collection.reference} />
            {order.collection.reference ? <KeyValue label="UPI reference" value={order.collection.reference} last /> : null}
          </Card>
        ) : null}
        <SectionHeader title="Pick up from" style={{ marginTop: space.md }} />
        <Card>
          <Text style={type.cardTitle}>{seller.fullName || "Shop"}</Text>
          <Text style={type.meta}>{seller.location?.address || "Address not set"}</Text>
          <View style={styles.actions}>
            {seller.mobile ? <Button variant="soft" size="sm" icon="call-outline" onPress={() => call(seller.mobile)} style={{ flex: 1 }}>Call shop</Button> : null}
            {hasPoint(seller.location) || seller.location?.address ? <Button variant="soft" size="sm" icon="navigate-outline" onPress={() => openMapsTo(seller.location, seller.fullName)} style={{ flex: 1 }}>Directions</Button> : null}
          </View>
        </Card>
        <SectionHeader title="Deliver to" style={{ marginTop: space.md }} />
        <Card>
          <Text style={type.cardTitle}>{buyer.fullName || "Customer"}</Text>
          <Text style={type.meta}>{order.deliveryAddress}</Text>
          <View style={styles.actions}>
            {buyer.mobile ? <Button variant="soft" size="sm" icon="call-outline" onPress={() => call(buyer.mobile)} style={{ flex: 1 }}>Call customer</Button> : null}
            <Button variant="soft" size="sm" icon="navigate-outline" onPress={() => openMapsTo({ address: order.deliveryAddress }, buyer.fullName)} style={{ flex: 1 }}>Directions</Button>
          </View>
        </Card>
        <SectionHeader title="Items" style={{ marginTop: space.md }} />
        <Card>
          {(order.items || []).map((item, i, all) => (
            <KeyValue key={`${item.name}-${i}`} label={item.name} value={`${item.quantity} ${item.unit || ""}`.trim()} last={i === all.length - 1} />
          ))}
        </Card>
      </Screen>
      {footer ? <StickyFooter>{footer}</StickyFooter> : null}
      <Sheet
        visible={delivering}
        title="Payment at the door"
        subtitle={`Order #${shortId(order._id)} · ${money(order.amount)}`}
        onClose={() => { setDelivering(false); setError(""); }}
        footer={
          <>
            <Button variant="secondary" onPress={() => setDelivering(false)} style={{ flex: 1 }}>Back</Button>
            <Button variant="success" loading={busy} onPress={deliver} style={{ flex: 1.6 }}>Delivered</Button>
          </>
        }
      >
        <Text style={styles.label}>How did the customer pay?</Text>
        <Segmented options={[["cod", "Cash", "cash-outline"], ["upi", "UPI", "phone-portrait-outline"], ["none", "Didn’t pay", "close-circle-outline"]]} value={method} onChange={(m) => { setMethod(m); setError(""); }} />
        {method === "upi" ? (
          <Field label="UPI reference" icon="receipt-outline" value={reference} onChangeText={setReference} placeholder="From the customer’s payment screen" autoCapitalize="characters" maxLength={40} style={{ marginTop: space.md }} />
        ) : null}
        <Notice
          icon={method === "none" ? "alert-circle-outline" : "cash-outline"}
          tone={method === "none" ? "danger" : "primary"}
          text={method === "none" ? "Tell the shop. They’ll follow up with the customer." : `Collect exactly ${money(order.amount)}. The shop confirms it when you hand it over.`}
          style={{ marginTop: space.md, marginBottom: 0 }}
        />
        <InlineError message={error} />
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space.md },
  actions: { flexDirection: "row", gap: space.md, marginTop: space.lg },
  badges: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6 },
  label: { fontSize: 13, fontWeight: "700", color: colors.textSecondary, marginBottom: space.sm },
  memberRow: { flexDirection: "row", alignItems: "center", gap: space.md },
  amount: { fontSize: 16, fontWeight: "800", color: colors.text },
  walletRow: { flexDirection: "row", gap: space.md, marginTop: space.sm },
  walletIcon: { width: 48, height: 48, borderRadius: radius.md, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  assignText: { color: colors.primary, fontWeight: "800", fontSize: 14 },
  cancelRow: { padding: space.lg, alignItems: "center", borderTopWidth: 1, borderTopColor: colors.divider },
  cancelText: { color: colors.textSecondary, fontWeight: "700" },
  fab: {
    position: "absolute",
    right: space.lg,
    minHeight: 52,
    paddingHorizontal: space.xl,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    ...shadow.raised,
  },
  fabText: { color: colors.white, fontSize: 15, fontWeight: "800" },
  hero: { backgroundColor: colors.primaryDeep, borderRadius: radius.xl, padding: space.xl, overflow: "hidden", ...shadow.raised },
  heroLabel: { color: "#BFDBFE", fontSize: 13, fontWeight: "700", textTransform: "uppercase", letterSpacing: 0.8 },
  heroValue: { color: colors.white, fontSize: 38, fontWeight: "800", marginTop: space.xs },
  heroMeta: { color: "#DBEAFE", fontSize: 13 },
  heroDivider: { height: 1, backgroundColor: "rgba(255,255,255,0.15)", marginVertical: space.lg },
  top: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingHorizontal: space.lg,
    paddingVertical: space.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  topName: { fontSize: 20, fontWeight: "800", color: colors.text },
  focus: { backgroundColor: colors.primaryDeep, borderRadius: radius.lg, padding: space.xl, marginBottom: space.md, ...shadow.raised },
  focusEyebrow: { color: "#93C5FD", fontSize: 11, fontWeight: "800", letterSpacing: 0.8 },
  focusTitle: { color: colors.white, fontSize: 22, fontWeight: "800", marginTop: space.sm, marginBottom: space.sm },
  focusMeta: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 4 },
  focusText: { flex: 1, color: "#DBEAFE", fontSize: 14 },
  focusCta: { marginTop: space.lg, minHeight: 48, borderRadius: radius.md, backgroundColor: colors.white, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: space.lg },
  focusCtaText: { color: colors.primaryDeep, fontSize: 14, fontWeight: "800", flex: 1 },
  deliveryRow: { flexDirection: "row", gap: space.md, padding: space.md },
  deliveryThumb: { width: 72, height: 72 },
});
