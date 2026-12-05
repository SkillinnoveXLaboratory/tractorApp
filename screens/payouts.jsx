import React, { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { apiRequest } from "../lib/api";
import { useResource } from "../lib/hooks";
import { colors, formatDate, radius, space, type } from "../lib/theme";
import { Badge, Button, Card, DataState, Field, Header, Icon, InlineError, Notice, Screen, Sheet, StickyFooter } from "../components/ui";

// Vendors and shopkeepers add the bank account where the payment provider (Razorpay or Cashfree, chosen by AgroTrack)
// settles their share of online payments. Full account numbers and PAN go to the server once, which passes them to
// the provider and keeps only masked copies. After AgroTrack switches provider, details are verified once more.

const IFSC = /^[A-Z]{4}0[A-Z0-9]{6}$/;
// Personal PAN: the 4th letter is P.
const PAN = /^[A-Z]{3}P[A-Z][0-9]{4}[A-Z]$/;
const ACCOUNT_NUMBER = /^\d{9,18}$/;
const HOLDER = /^[A-Za-z][A-Za-z .&/-]{1,99}$/;
const PIN = /^[1-9][0-9]{5}$/;

const statusInfo = (name) => ({
  pending: ["warning", "Verifying", "time-outline", `${name} is checking your details. This can take up to a few working days.`],
  active: ["success", "Active", "checkmark-circle", "Farmers can pay you online. Your share settles straight to this account."],
  action_required: ["danger", "Needs attention", "alert-circle", `${name} couldn't verify these details. Check them and save again.`],
  blocked: ["danger", "Paused", "close-circle", "Payouts to this account are paused. Please contact AgroTrack support."],
});
const titleCase = (text) => String(text || "").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());

function validate(form, name) {
  if (!HOLDER.test(form.accountHolder.trim())) return "Enter the account holder's name exactly as on the bank account.";
  const number = form.accountNumber.replace(/\s+/g, "");
  if (!ACCOUNT_NUMBER.test(number)) return "Enter a valid bank account number (9–18 digits).";
  if (number !== form.confirmAccountNumber.replace(/\s+/g, "")) return "The two account numbers don't match.";
  if (!IFSC.test(form.ifsc.trim().toUpperCase())) return "Enter a valid 11-character IFSC (e.g. SBIN0001234).";
  if (!PAN.test(form.pan.trim().toUpperCase())) return "Enter your personal PAN (10 characters, 4th letter P, e.g. ABCPE1234F).";
  if (form.street.trim().length < 5) return "Enter your address (house, street, village).";
  if (form.city.trim().length < 2) return "Enter your town or city.";
  if (!form.state) return "Choose your state.";
  if (!PIN.test(form.postalCode.trim())) return "Enter a valid 6-digit PIN code.";
  if (!form.consent) return `Please confirm the details and agree to receive payouts through ${name}.`;
  return "";
}

// `onboarding`: shown right after sign-up, with "Skip for now" instead of Back.
export function Payouts(p) {
  const onboarding = !!p.onboarding;
  const res = useResource(p.token, () => apiRequest("/payouts/account", { token: p.token }));
  const account = res.data?.account;
  const states = res.data?.states || [];
  const [editing, setEditing] = useState(false),
    [saving, setSaving] = useState(false),
    [checking, setChecking] = useState(false),
    [choosingState, setChoosingState] = useState(false),
    [error, setError] = useState(""),
    [form, setForm] = useState({ accountHolder: p.user?.fullName || "", accountNumber: "", confirmAccountNumber: "", ifsc: "", pan: "", street: "", city: "", state: "", postalCode: "", consent: false });
  const set = (patch) => {
    setForm((current) => ({ ...current, ...patch }));
    setError("");
  };
  const showForm = editing || (res.data && !account);
  const provider = res.data?.gatewayName || "our payment partner";
  const STATUS = statusInfo(provider);
  const status = account ? STATUS[account.status] || STATUS.pending : null;
  // After AgroTrack switches payment provider: prefill what was saved before (never the account number or PAN).
  const previous = res.data?.previous;
  // Applied once, during render (React's "adjust state when props change" pattern), when the data arrives.
  const [prefilledFrom, setPrefilledFrom] = useState(null);
  if (previous && prefilledFrom !== previous) {
    setPrefilledFrom(previous);
    setForm((f) => ({
      ...f,
      accountHolder: f.accountHolder && f.accountHolder !== p.user?.fullName ? f.accountHolder : previous.accountHolder || f.accountHolder,
      ifsc: f.ifsc || previous.ifsc || "", city: f.city || previous.city || "", state: f.state || previous.state || "", postalCode: f.postalCode || previous.postalCode || "",
    }));
  }

  const save = async () => {
    const problem = validate(form, provider);
    if (problem) return setError(problem);
    setSaving(true);
    try {
      const body = {
        method: "bank",
        accountHolder: form.accountHolder.trim(),
        accountNumber: form.accountNumber.replace(/\s+/g, ""),
        confirmAccountNumber: form.confirmAccountNumber.replace(/\s+/g, ""),
        ifsc: form.ifsc.trim().toUpperCase(),
        pan: form.pan.trim().toUpperCase(),
        street: form.street.trim(),
        city: form.city.trim(),
        state: form.state,
        postalCode: form.postalCode.trim(),
        consent: true,
      };
      const result = await apiRequest("/payouts/account", { method: "PUT", token: p.token, body });
      // Clear sensitive fields as soon as they are sent.
      setForm((current) => ({ ...current, accountNumber: "", confirmAccountNumber: "", pan: "", consent: false }));
      setEditing(false);
      res.setData((current) => ({ ...(current || {}), account: result.account }));
      p.notify?.(result.message, 4000);
      if (onboarding) p.onDone?.();
    } catch (e) {
      setError(e.message || "Couldn't save your payout details.");
    } finally {
      setSaving(false);
    }
  };

  const check = async () => {
    setChecking(true);
    try {
      const result = await apiRequest("/payouts/account?refresh=1", { token: p.token });
      res.setData(result);
      p.notify?.(result.account?.status === "active" ? "Your payout account is active." : "Still being verified. We'll notify you when it's done.");
    } catch (e) {
      p.notify?.(e.message);
    } finally {
      setChecking(false);
    }
  };

  const startEditing = () => {
    setEditing(true);
    setForm((f) => ({ ...f, accountHolder: account.accountHolder, city: account.city || "", state: account.state || "", postalCode: account.postalCode || "" }));
  };

  const pct = res.data?.commissionPercent;
  return (
    <>
      <Header title={onboarding ? "Get paid online" : "Payouts"} subtitle={onboarding ? "Step 2 of 2 · you can do this later" : "Where your online payments go"} onBack={onboarding ? undefined : p.back} />
      <Screen footer>
        {onboarding ? (
          <View style={styles.hero}>
            <View style={styles.heroIcon}>
              <Icon name="wallet" size={26} color={colors.primary} />
            </View>
            <Text style={type.title}>Receive money straight to your bank</Text>
            <Text style={[type.body, { marginTop: space.xs }]}>
              Farmers pay in the app and {provider} settles your share to your bank account automatically. No cash collection, no waiting.
            </Text>
          </View>
        ) : null}
        <DataState resource={res} loadingLabel="Loading payout details…" />

        {res.data && !account && previous ? (
          <Notice
            tone="warning"
            icon="swap-horizontal-outline"
            title={`Verify your bank account with ${provider}`}
            text={`AgroTrack now takes online payments through ${provider}. Your details from ${previous.gatewayName} (${previous.accountMasked}) are filled in — enter the account number and PAN again so ${provider} can verify them. Until then farmers pay you directly.`}
          />
        ) : null}
        {res.data && !res.data.onlinePaymentsEnabled ? <Notice tone="warning" icon="pause-circle-outline" text="Online payments are switched off right now. Farmers pay you directly until they're back on." /> : null}
        {res.data ? (
          <Notice
            icon="pricetag-outline"
            title={pct ? `Platform fee: ${pct}% per online payment` : "No platform fee right now"}
            text={pct ? `Example: on ₹1,000 you receive ₹${(1000 - Math.round(1000 * pct) / 100).toLocaleString("en-IN")}. ${provider} settles your share to your bank, usually within 2 working days.` : "You receive the full amount of each online payment, usually within 2 working days."}
          />
        ) : null}

        {account && !editing ? (
          <Card style={styles.accountCard}>
            <View style={styles.accountTop}>
              <View style={styles.accountIcon}>
                <Icon name="business-outline" size={22} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={type.cardTitle}>{account.accountMasked}</Text>
                <Text style={type.meta}>IFSC {account.ifsc} · {account.accountHolder}</Text>
              </View>
              <Badge label={status[1]} tone={status[0]} icon={status[2]} />
            </View>
            <Text style={[type.meta, { marginTop: space.md }]}>{status[3]}</Text>
            {account.remarks ? <Text style={styles.remarks}>{account.remarks}</Text> : null}
            <Text style={[type.meta, { marginTop: space.sm }]}>
              PAN {account.panMasked}{account.city ? ` · ${account.city}, ${titleCase(account.state)}` : ""}{account.activatedAt ? ` · Active since ${formatDate(account.activatedAt)}` : ""}
            </Text>
            <View style={styles.actions}>
              {account.status !== "active" ? (
                <Button variant="soft" icon="refresh" loading={checking} onPress={check} style={{ flex: 1 }}>
                  Check status
                </Button>
              ) : null}
              <Button variant="secondary" icon="create-outline" onPress={startEditing} style={{ flex: 1 }}>
                Change
              </Button>
            </View>
          </Card>
        ) : null}

        {showForm ? (
          <>
            <Text style={styles.groupTitle}>{account ? "New payout details" : "Bank account"}</Text>
            {account ? <Notice tone="warning" icon="information-circle-outline" text="New details are verified again before online payments resume." /> : null}
            <Field label="Account holder name" icon="person-outline" value={form.accountHolder} onChangeText={(accountHolder) => set({ accountHolder })} placeholder="As printed on your passbook" autoCapitalize="words" maxLength={100} />
            <Field label="Account number" icon="card-outline" value={form.accountNumber} onChangeText={(accountNumber) => set({ accountNumber: accountNumber.replace(/[^\d ]/g, "") })} placeholder="9–18 digits" keyboardType="number-pad" secure maxLength={22} />
            <Field label="Confirm account number" icon="card-outline" value={form.confirmAccountNumber} onChangeText={(confirmAccountNumber) => set({ confirmAccountNumber: confirmAccountNumber.replace(/[^\d ]/g, "") })} placeholder="Type it again" keyboardType="number-pad" maxLength={22} />
            <Field label="IFSC" icon="business-outline" value={form.ifsc} onChangeText={(ifsc) => set({ ifsc: ifsc.toUpperCase().replace(/[^A-Z0-9]/g, "") })} placeholder="e.g. SBIN0001234" autoCapitalize="characters" maxLength={11} hint="Printed on your cheque book or passbook." />
            <Field label="PAN" icon="id-card-outline" value={form.pan} onChangeText={(pan) => set({ pan: pan.toUpperCase().replace(/[^A-Z0-9]/g, "") })} placeholder="ABCPE1234F" autoCapitalize="characters" maxLength={10} hint="Your personal PAN, required for payouts. Only the last digits are kept in AgroTrack." />

            <Text style={styles.groupTitle}>Address</Text>
            <Field label="House, street, village" icon="home-outline" value={form.street} onChangeText={(street) => set({ street })} placeholder="e.g. 12 Station Road, Ward 4" autoCapitalize="words" maxLength={100} />
            <Field label="Town or city" icon="business-outline" value={form.city} onChangeText={(city) => set({ city })} placeholder="e.g. Deganga" autoCapitalize="words" maxLength={60} />
            <Text style={styles.label}>State</Text>
            <Pressable onPress={() => setChoosingState(true)} accessibilityRole="button" accessibilityLabel={form.state ? `State: ${titleCase(form.state)}. Change` : "Choose your state"} style={styles.picker}>
              <Icon name="map-outline" size={18} color={colors.subtle} />
              <Text style={[styles.pickerText, !form.state && { color: colors.placeholder }]}>{form.state ? titleCase(form.state) : "Choose your state"}</Text>
              <Icon name="chevron-down" size={18} color={colors.subtle} />
            </Pressable>
            <Field label="PIN code" icon="mail-outline" value={form.postalCode} onChangeText={(postalCode) => set({ postalCode: postalCode.replace(/\D/g, "") })} placeholder="6 digits" keyboardType="number-pad" maxLength={6} />

            <Pressable
              onPress={() => set({ consent: !form.consent })}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: form.consent }}
              style={styles.consent}
            >
              <Icon name={form.consent ? "checkbox" : "square-outline"} size={22} color={form.consent ? colors.primary : colors.subtle} />
              <Text style={[type.meta, { flex: 1, color: colors.textSecondary }]}>
                These details are mine and correct. I agree to receive payouts through {provider} and that AgroTrack keeps its platform fee from each online payment.
              </Text>
            </Pressable>
            <InlineError message={error} />
            <View style={styles.secure}>
              <Icon name="lock-closed" size={14} color={colors.success} />
              <Text style={[type.meta, { flex: 1 }]}>Sent securely to {provider}. AgroTrack never shows or stores your full account number or PAN.</Text>
            </View>
          </>
        ) : null}
      </Screen>
      <StickyFooter>
        {onboarding ? (
          <Button variant="secondary" onPress={p.onSkip} disabled={saving} style={{ flex: 1 }}>
            {account ? "Continue" : "Skip for now"}
          </Button>
        ) : editing ? (
          <Button variant="secondary" onPress={() => { setEditing(false); setError(""); }} disabled={saving} style={{ flex: 1 }}>
            Cancel
          </Button>
        ) : null}
        {showForm ? (
          <Button loading={saving} onPress={save} icon="shield-checkmark-outline" style={{ flex: 1.6 }}>
            {saving ? "Verifying…" : "Save & verify"}
          </Button>
        ) : !onboarding ? (
          <Button variant="secondary" onPress={p.back} style={{ flex: 1 }}>
            Done
          </Button>
        ) : null}
      </StickyFooter>
      <Sheet visible={choosingState} title="Choose your state" onClose={() => setChoosingState(false)}>
        <ScrollView style={styles.stateList} keyboardShouldPersistTaps="handled">
          {states.map((state) => {
            const active = state === form.state;
            return (
              <Pressable
                key={state}
                onPress={() => { set({ state }); setChoosingState(false); }}
                accessibilityRole="radio"
                accessibilityState={{ checked: active }}
                style={({ pressed }) => [styles.stateRow, active && styles.stateRowActive, pressed && { opacity: 0.7 }]}
              >
                <Text style={[styles.stateText, active && { color: colors.primary, fontWeight: "700" }]}>{titleCase(state)}</Text>
                {active ? <Icon name="checkmark" size={18} color={colors.primary} /> : null}
              </Pressable>
            );
          })}
        </ScrollView>
      </Sheet>
    </>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: "flex-start", marginBottom: space.lg },
  heroIcon: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center", marginBottom: space.md },
  groupTitle: { ...type.overline, marginTop: space.lg, marginBottom: space.sm, marginLeft: space.xs },
  accountCard: { marginTop: space.md },
  accountTop: { flexDirection: "row", alignItems: "center", gap: space.md },
  accountIcon: { width: 44, height: 44, borderRadius: radius.md, backgroundColor: colors.primarySoft, alignItems: "center", justifyContent: "center" },
  remarks: { ...type.meta, color: colors.danger, marginTop: space.xs },
  actions: { flexDirection: "row", gap: space.md, marginTop: space.lg },
  label: { ...type.meta, fontWeight: "600", color: colors.textSecondary, marginBottom: space.xs },
  picker: { flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: 52, paddingHorizontal: space.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, marginBottom: space.md },
  pickerText: { flex: 1, fontSize: 15, color: colors.text },
  stateList: { maxHeight: 420 },
  stateRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: 48, paddingHorizontal: space.md, borderRadius: radius.sm },
  stateRowActive: { backgroundColor: colors.primarySoft },
  stateText: { fontSize: 15, color: colors.text },
  consent: { flexDirection: "row", gap: space.sm, alignItems: "flex-start", marginTop: space.md, paddingVertical: space.xs },
  secure: { flexDirection: "row", gap: space.xs, alignItems: "center", marginTop: space.md },
});
