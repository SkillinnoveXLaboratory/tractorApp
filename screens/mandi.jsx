// Mandi bhav (APMC rates). Our server fetches them once a day from the free Mandi Price API (Agmarknet data);
// these screens only read our copy. Prices are ₹ per quintal, each with the date the mandi reported it.
import React, { useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { apiRequest } from "../lib/api";
import { useResource, useStored } from "../lib/hooks";
import { colors, formatDate, money, radius, space, type } from "../lib/theme";
import { Badge, Card, DataState, EmptyState, Header, Icon, Screen } from "../components/ui";

const STATE_KEY = "tractor_mandi_state";

// "Today", "Yesterday" or the date (arrival dates are plain YYYY-MM-DD days).
function dayLabel(day) {
  if (!day) return "";
  const local = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const now = new Date();
  if (day === local(now)) return "Today";
  if (day === local(new Date(now.getTime() - 86400000))) return "Yesterday";
  return formatDate(`${day}T12:00:00`, { day: "numeric", month: "short" });
}
const perQuintal = (n) => (Number.isFinite(Number(n)) ? `${money(n)}/qtl` : "—");
const query = (params) => {
  const parts = Object.entries(params).filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(v)}`);
  return parts.length ? `?${parts.join("&")}` : "";
};

function StatePicker({ visible, states, current, onPick, onClose }) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={() => {}}>
          <Text style={type.heading}>Choose a state</Text>
          <Text style={[type.meta, { marginBottom: space.sm }]}>Mandi rates are available for these states.</Text>
          {states.map((s) => (
            <Pressable key={s} style={styles.sheetRow} onPress={() => onPick(s)} accessibilityRole="button">
              <Text style={[type.cardTitle, { flex: 1 }]}>{s}</Text>
              {s === current ? <Icon name="checkmark-circle" size={20} color={colors.primary} /> : null}
            </Pressable>
          ))}
          <Pressable style={styles.sheetRow} onPress={() => onPick(null)} accessibilityRole="button">
            <Text style={[type.body, { flex: 1 }]}>Use my saved location</Text>
            {!current ? <Icon name="checkmark-circle" size={20} color={colors.primary} /> : null}
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

// Dashboard card (farmer + shopkeeper home): today's rates for the main crops near the user.
export function MandiCard({ token, go, style }) {
  const [chosen, setChosen] = useStored(STATE_KEY, null);
  const [picking, setPicking] = useState(false);
  const res = useResource(`${token}:${chosen || ""}`, () => apiRequest(`/mandi/summary${query({ state: chosen })}`, { token }));
  const d = res.data;
  const crops = d?.crops || [];
  const place = d?.state ? [d.district, d.state].filter(Boolean).join(", ") : "";
  return (
    <View style={[styles.card, style]}>
      <View style={styles.cardTop}>
        <View style={{ flex: 1 }}>
          <Text style={styles.eyebrow}>MANDI BHAV</Text>
          <Text style={type.section}>Today&apos;s crop rates</Text>
          <Pressable onPress={() => setPicking(true)} hitSlop={8} style={styles.placeRow} accessibilityRole="button" accessibilityLabel="Change state">
            <Icon name="location" size={13} color={colors.success} />
            <Text style={[type.meta, { flexShrink: 1 }]} numberOfLines={1}>{place || "Choose your state"}</Text>
            <Icon name="chevron-down" size={13} color={colors.success} />
          </Pressable>
        </View>
        <View style={styles.cardIcon}>
          <Icon name="trending-up" size={26} color={colors.white} />
        </View>
      </View>
      {res.loading && !d ? (
        <Text style={[type.meta, styles.pad]}>Loading rates…</Text>
      ) : res.error && !d ? (
        <Pressable onPress={res.reload} style={styles.pad} accessibilityRole="button">
          <Text style={type.meta}>Couldn&apos;t load mandi rates. Tap to try again.</Text>
        </Pressable>
      ) : d && !d.supported ? (
        <Pressable onPress={() => setPicking(true)} style={styles.pad} accessibilityRole="button">
          <Text style={type.body}>
            Rates are available for {d.states.join(", ")}. {chosen ? "" : "Your saved location isn't in these states yet — "}Tap to choose a state.
          </Text>
        </Pressable>
      ) : !crops.length ? (
        <Text style={[type.meta, styles.pad]}>No rates for {d?.state} yet. They are updated every morning.</Text>
      ) : (
        <View style={styles.list}>
          {crops.slice(0, 6).map((c) => (
            <Pressable key={c.crop} style={styles.row} onPress={() => go("mandi", { state: d.state, crop: c.crop })} accessibilityRole="button">
              <View style={{ flex: 1 }}>
                <Text style={styles.cropName} numberOfLines={1}>{c.label}</Text>
                <Text style={type.meta} numberOfLines={1}>
                  {c.local ? c.district : `${c.markets} mandi${c.markets === 1 ? "" : "s"} in ${d.state}`} · {dayLabel(c.date)}
                </Text>
              </View>
              <Text style={styles.price}>{perQuintal(c.modal)}</Text>
            </Pressable>
          ))}
        </View>
      )}
      <Pressable style={styles.action} onPress={() => go("mandi", d?.state ? { state: d.state } : undefined)} accessibilityRole="button">
        <Icon name="list-outline" size={18} color={colors.success} />
        <Text style={styles.actionText}>See all mandi rates</Text>
        <Icon name="chevron-forward" size={18} color={colors.success} />
      </Pressable>
      <StatePicker
        visible={picking}
        states={d?.states || []}
        current={chosen}
        onClose={() => setPicking(false)}
        onPick={(s) => {
          setPicking(false);
          setChosen(s);
        }}
      />
    </View>
  );
}

// Full list: every mandi's latest rate for a state, filter by crop and district, search by mandi.
export function MandiRates(p) {
  const [chosen, setChosen] = useStored(STATE_KEY, null);
  // Opened from the dashboard card with that card's state; picking a state here saves it for both.
  const [override, setOverride] = useState(p.item?.state || null);
  const state = override || chosen;
  const [crop, setCrop] = useState(p.item?.crop || "");
  const [district, setDistrict] = useState("");
  const [search, setSearch] = useState("");
  const [picking, setPicking] = useState(false);
  const res = useResource(`${p.token}:${state || ""}:${crop}:${district}`, () =>
    apiRequest(`/mandi/rates${query({ state, crop, district })}`, { token: p.token }),
  );
  const d = res.data;
  const rates = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = d?.rates || [];
    return q ? list.filter((r) => `${r.market} ${r.district} ${r.commodity} ${r.variety}`.toLowerCase().includes(q)) : list;
  }, [d, search]);
  const pickState = (s) => {
    setPicking(false);
    setOverride(null);
    setChosen(s);
    setDistrict("");
  };
  const subtitle = d?.updatedAt ? `Updated ${formatDate(d.updatedAt, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}` : "Updated every morning";
  return (
    <>
      <Header
        title="Mandi rates"
        subtitle={subtitle}
        onBack={p.back}
        right={
          <Pressable onPress={() => setPicking(true)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Change state">
            <Icon name="location-outline" size={22} color={colors.primary} />
          </Pressable>
        }
      />
      <Screen onRefresh={res.reload} refreshing={res.loading && !!d}>
        <Pressable style={styles.stateBar} onPress={() => setPicking(true)} accessibilityRole="button">
          <Icon name="map-outline" size={18} color={colors.success} />
          <Text style={[type.cardTitle, { flex: 1 }]}>{d?.state || "Choose a state"}</Text>
          <Text style={styles.link}>Change</Text>
        </Pressable>
        {d && !d.supported ? (
          <EmptyState
            icon="map-outline"
            title="Choose a state"
            text={`Mandi rates are available for ${d.states.join(", ")}.`}
            actionLabel="Choose state"
            onAction={() => setPicking(true)}
          />
        ) : null}
        {d?.supported ? (
          <>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              {[{ key: "", label: "All crops" }, ...d.crops].map((c) => (
                <FilterChip key={c.key || "all"} label={c.label} active={crop === c.key} onPress={() => setCrop(c.key)} />
              ))}
            </ScrollView>
            {d.districts.length > 1 ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
                {["", ...d.districts].map((x) => (
                  <FilterChip key={x || "all"} label={x || "All districts"} active={district === x} onPress={() => setDistrict(x)} small />
                ))}
              </ScrollView>
            ) : null}
            <View style={styles.searchBox}>
              <Icon name="search" size={18} color={colors.subtle} />
              <TextInput
                value={search}
                onChangeText={setSearch}
                placeholder="Search mandi or crop"
                placeholderTextColor={colors.placeholder}
                style={styles.searchInput}
                returnKeyType="search"
              />
            </View>
          </>
        ) : null}
        <DataState resource={res} loadingLabel="Loading mandi rates…" />
        {d?.supported && !rates.length ? (
          <EmptyState compact icon="leaf-outline" title="No rates found" text="Try another crop, district or search. Rates are updated every morning." />
        ) : null}
        {rates.map((r, i) => (
          <Card key={`${r.district}|${r.market}|${r.commodity}|${r.variety}|${r.grade}|${i}`} style={styles.rate}>
            <View style={styles.rateTop}>
              <View style={{ flex: 1 }}>
                <Text style={type.cardTitle} numberOfLines={1}>{r.commodity}</Text>
                <Text style={type.meta} numberOfLines={1}>
                  {r.market}, {r.district}
                  {r.variety && r.variety !== "Other" ? ` · ${r.variety}` : ""}
                </Text>
              </View>
              <View style={{ alignItems: "flex-end" }}>
                <Text style={styles.price}>{perQuintal(r.modal)}</Text>
                <Badge label={dayLabel(r.date)} tone={dayLabel(r.date) === "Today" ? "success" : "neutral"} />
              </View>
            </View>
            <Text style={[type.meta, { marginTop: space.xs }]}>
              Min {perQuintal(r.min)} · Max {perQuintal(r.max)}
            </Text>
          </Card>
        ))}
        {d?.total > rates.length && !search ? <Text style={[type.meta, styles.center]}>Showing the first {rates.length} of {d.total}. Pick a crop or district to narrow down.</Text> : null}
        {d ? (
          <Text style={[type.meta, styles.source]}>
            Prices are per quintal (100 kg), modal = most common price that day. Source: {d.source}. Rates can change during the day; confirm at the mandi before selling.
          </Text>
        ) : null}
      </Screen>
      <StatePicker visible={picking} states={d?.states || []} current={chosen} onClose={() => setPicking(false)} onPick={pickState} />
    </>
  );
}

function FilterChip({ label, active, onPress, small }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={[styles.chip, small && styles.chipSmall, active && styles.chipActive]}
    >
      <Text style={[styles.chipText, active && styles.chipTextActive]} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.successSoft, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.successBorder, padding: space.lg },
  cardTop: { flexDirection: "row", alignItems: "center", gap: space.md },
  eyebrow: { color: colors.success, fontSize: 11, fontWeight: "800", letterSpacing: 0.8 },
  placeRow: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 },
  cardIcon: { width: 52, height: 52, borderRadius: radius.lg, backgroundColor: colors.success, alignItems: "center", justifyContent: "center" },
  pad: { marginTop: space.md },
  list: { marginTop: space.sm },
  row: { flexDirection: "row", alignItems: "center", gap: space.md, minHeight: 48, paddingVertical: space.sm, borderTopWidth: 1, borderTopColor: colors.successBorder },
  cropName: { fontSize: 14, fontWeight: "700", color: colors.text },
  price: { fontSize: 15, fontWeight: "800", color: colors.text },
  action: { minHeight: 44, flexDirection: "row", alignItems: "center", gap: space.sm, marginTop: space.sm, paddingTop: space.md, borderTopWidth: 1, borderTopColor: colors.successBorder },
  actionText: { flex: 1, color: colors.success, fontSize: 14, fontWeight: "700" },
  backdrop: { flex: 1, backgroundColor: colors.overlay, justifyContent: "flex-end" },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: space.xl, paddingBottom: space.xxl * 2 },
  sheetRow: { flexDirection: "row", alignItems: "center", minHeight: 48, borderTopWidth: 1, borderTopColor: colors.divider },
  stateBar: { flexDirection: "row", alignItems: "center", gap: space.sm, backgroundColor: colors.successSoft, borderColor: colors.successBorder, borderWidth: 1, borderRadius: radius.md, padding: space.md },
  link: { color: colors.primary, fontWeight: "700", fontSize: 13 },
  chips: { gap: space.sm, paddingVertical: space.sm },
  chip: { paddingHorizontal: space.md, minHeight: 36, justifyContent: "center", borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  chipSmall: { minHeight: 32 },
  chipActive: { backgroundColor: colors.success, borderColor: colors.success },
  chipText: { fontSize: 13, fontWeight: "600", color: colors.textSecondary },
  chipTextActive: { color: colors.white },
  searchBox: { flexDirection: "row", alignItems: "center", gap: space.sm, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, borderRadius: radius.md, paddingHorizontal: space.md, minHeight: 44, marginBottom: space.md },
  searchInput: { flex: 1, fontSize: 14, color: colors.text, paddingVertical: space.sm },
  rate: { marginBottom: space.sm },
  rateTop: { flexDirection: "row", gap: space.md },
  center: { textAlign: "center", marginVertical: space.md },
  source: { marginTop: space.lg, textAlign: "center" },
});
