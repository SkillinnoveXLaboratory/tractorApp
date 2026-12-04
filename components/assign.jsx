import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { apiRequest } from "../lib/api";
import { useResource } from "../lib/hooks";
import { colors, money, space, type } from "../lib/theme";
import { Button, Card, DataState, Field, Icon, InlineError, ListRow, LoadingState, SectionHeader } from "./ui";

// Assigning a job to a team member with the pay for that job (vendor → driver per booking, shop → delivery partner per order).
export const WORKER_KIND = {
  vendor: { role: "driver", one: "driver", many: "Drivers", job: "job" },
  shopkeeper: { role: "delivery", one: "delivery partner", many: "Delivery partners", job: "delivery" },
};

export function PayField({ value, onChange, hint, label = "Pay for this job" }) {
  return <Field label={label} icon="cash-outline" prefix="₹" value={value} onChangeText={(t) => onChange(t.replace(/[^\d.]/g, ""))} keyboardType="decimal-pad" maxLength={9} hint={hint} />;
}
export const payError = (value) => {
  const n = Number(value);
  return value === "" || !Number.isFinite(n) || n < 0 || n > 100000 || Math.abs(n * 100 - Math.round(n * 100)) > 1e-6 ? "Enter the pay (₹0 to ₹1,00,000)." : "";
};


// ---------- Assigning with pay (used in booking and order details) ----------

// Picks a team member and the pay for this job. `current` is the assigned worker (object or id).
export function AssignWorker({ token, kind, current, currentPay, onAssign, onUnassign, busy, go }) {
  const team = useResource(`${token}:team`, () => apiRequest("/team", { token }));
  const [changing, setChanging] = useState(!current),
    [pay, setPay] = useState(currentPay != null ? String(currentPay) : ""),
    [error, setError] = useState("");
  const currentId = String(current?._id || current || "");
  const picking = changing || !current;
  const list = (team.data?.team || []).filter((w) => w.status === "active" || w._id === currentId);
  const payValue = pay === "" && team.data ? String(team.data.defaultPay ?? "") : pay;
  const submit = (id) => {
    const problem = payError(payValue);
    if (problem) return setError(problem);
    setError("");
    Promise.resolve(onAssign(id, Number(payValue))).then((ok) => ok && setChanging(false));
  };
  const assigned = list.find((w) => w._id === currentId);
  return (
    <>
      <SectionHeader title={current ? `Assigned ${kind.one}` : `Assign a ${kind.one}`} actionLabel={picking ? undefined : "Change"} onAction={picking ? undefined : () => setChanging(true)} style={{ marginTop: space.md }} />
      <Card style={{ padding: 0, overflow: "hidden" }}>
        {team.loading && !team.data ? <LoadingState label="Loading your team…" /> : null}
        {team.error && !team.data ? <View style={{ padding: space.lg }}><DataState resource={team} /></View> : null}
        {!picking ? (
          <ListRow icon="person-outline" title={assigned?.fullName || current.fullName || "Assigned"} subtitle={`Pay for this ${kind.job}: ${money(currentPay)}`} right={<Icon name="checkmark-circle" size={22} color={colors.success} />} last={!onUnassign} />
        ) : null}
        {!picking && onUnassign ? <ListRow icon="close-circle-outline" title="Remove partner (deliver it yourself)" danger last onPress={busy ? undefined : onUnassign} /> : null}
        {picking && team.data ? (
          <View style={{ padding: space.lg, paddingBottom: 0 }}>
            <PayField value={payValue} onChange={(t) => { setPay(t); setError(""); }} label={`Pay for this ${kind.job}`} hint={`Added to their balance when the ${kind.job} is done. Suggested ${money(team.data.defaultPay)}.`} />
            <InlineError message={error} />
          </View>
        ) : null}
        {picking && team.data && !list.length ? (
          <View style={{ padding: space.lg }}>
            <Text style={type.body}>You haven’t added any {kind.many.toLowerCase()} yet.</Text>
            <Button variant="soft" size="sm" icon="person-add-outline" onPress={() => go(kind.role === "driver" ? "drivers" : "team")} style={{ marginTop: space.md, alignSelf: "flex-start" }}>
              Add a {kind.one}
            </Button>
          </View>
        ) : null}
        {picking
          ? list.map((w, index) => {
              const selected = w._id === currentId;
              const isBusy = busy === `assign:${w._id}`;
              return (
                <ListRow
                  key={w._id}
                  icon="person-outline"
                  title={w.fullName}
                  subtitle={selected ? `Assigned now · tap to update pay` : w.mobile}
                  last={index === list.length - 1 && !current}
                  onPress={busy ? undefined : () => submit(w._id)}
                  right={isBusy ? <Text style={type.meta}>Saving…</Text> : <Text style={styles.assignText}>{selected ? "Update" : "Assign"}</Text>}
                />
              );
            })
          : null}
        {changing && current ? (
          <Pressable style={styles.cancelRow} onPress={() => setChanging(false)} accessibilityRole="button">
            <Text style={styles.cancelText}>Keep as it is</Text>
          </Pressable>
        ) : null}
      </Card>
    </>
  );
}


const styles = StyleSheet.create({
  assignText: { color: colors.primary, fontWeight: "800", fontSize: 14 },
  cancelRow: { padding: space.lg, alignItems: "center", borderTopWidth: 1, borderTopColor: colors.divider },
  cancelText: { color: colors.textSecondary, fontWeight: "700" },
});
