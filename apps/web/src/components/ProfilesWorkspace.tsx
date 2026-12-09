"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { AppShell } from "@/components/AppShell";
import { HeroKpiRow } from "@/components/HeroKpiRow";
import { VerifiedStatusChip } from "@/components/StatusChip";
import {
  type CareerFact,
  type ProfileVariant,
  createProfile,
  deleteProfile,
  fetchFacts,
  fetchProfiles,
  updateProfile,
} from "@/lib/api";

const CATEGORIES = [
  "identity",
  "summary",
  "experience",
  "education",
  "skill",
  "project",
  "certification",
  "award",
  "publication",
];

function splitCsv(raw: string): string[] {
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

export function ProfilesWorkspace() {
  const [variants, setVariants] = useState<ProfileVariant[]>([]);
  const [verifiedFacts, setVerifiedFacts] = useState<CareerFact[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<number | "new" | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Form state for active variant
  const [name, setName] = useState("");
  const [targetTitlesText, setTargetTitlesText] = useState("");
  const [themesText, setThemesText] = useState("");
  const [orderedFactIds, setOrderedFactIds] = useState<number[]>([]);
  const [excludedFactIds, setExcludedFactIds] = useState<number[]>([]);
  const [excludedCategories, setExcludedCategories] = useState<string[]>([]);

  const populateForm = useCallback((variant: ProfileVariant) => {
    setName(variant.name);
    setTargetTitlesText(variant.target_titles.join(", "));
    setThemesText(variant.emphasis.themes.join(", "));
    setOrderedFactIds(variant.emphasis.ordered_fact_ids);
    setExcludedFactIds(variant.exclusions.excluded_fact_ids);
    setExcludedCategories(variant.exclusions.excluded_categories);
    setConfirmDelete(false);
  }, []);

  const reloadAll = useCallback(
    async (preferId?: number) => {
      const [profilesList, factsRes] = await Promise.all([
        fetchProfiles(),
        fetchFacts({ verified_status: "user_verified" }),
      ]);
      setVariants(profilesList);
      setVerifiedFacts(factsRes.items);

      const targetId =
        preferId ??
        (typeof selectedId === "number" ? selectedId : profilesList[0]?.id ?? null);
      const found = profilesList.find((v) => v.id === targetId) ?? profilesList[0];
      if (found) {
        setSelectedId(found.id);
        populateForm(found);
      }
    },
    [selectedId, populateForm]
  );

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetchProfiles(),
      fetchFacts({ verified_status: "user_verified" }),
    ])
      .then(([profilesList, factsRes]) => {
        if (cancelled) return;
        setVariants(profilesList);
        setVerifiedFacts(factsRes.items);
        if (profilesList[0]) {
          setSelectedId(profilesList[0].id);
          populateForm(profilesList[0]);
        }
        setError(null);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            err instanceof Error ? err.message : "Failed to load role profiles."
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [populateForm]);

  function startNewVariant() {
    setSelectedId("new");
    setName("");
    setTargetTitlesText("");
    setThemesText("");
    setOrderedFactIds([]);
    setExcludedFactIds([]);
    setExcludedCategories([]);
    setConfirmDelete(false);
    setNotice(null);
    setError(null);
  }

  function selectVariant(variant: ProfileVariant) {
    setSelectedId(variant.id);
    populateForm(variant);
    setNotice(null);
    setError(null);
  }

  function getGroupFactIds(factId: number): number[] {
    const target = verifiedFacts.find((f) => f.id === factId);
    if (!target) return [factId];
    const m = target.canonical_key.match(
      /^((?:project|experience|education)\[\d+\]\.)(?:name|company|institution)$/
    );
    if (!m) return [factId];
    const prefix = m[1];
    return verifiedFacts
      .filter((f) => f.canonical_key.startsWith(prefix))
      .map((f) => f.id);
  }

  function toggleEmphasize(factId: number) {
    const groupIds = getGroupFactIds(factId);
    const groupSet = new Set(groupIds);
    const isCurrentlyEmphasized = orderedFactIds.includes(factId);
    setExcludedFactIds((prev) => prev.filter((id) => !groupSet.has(id)));
    setOrderedFactIds((prev) =>
      isCurrentlyEmphasized
        ? prev.filter((id) => !groupSet.has(id))
        : [...prev, ...groupIds.filter((id) => !prev.includes(id))]
    );
  }

  function moveEmphasized(factId: number, direction: -1 | 1) {
    setOrderedFactIds((prev) => {
      const idx = prev.indexOf(factId);
      if (idx === -1) return prev;
      const nextIdx = idx + direction;
      if (nextIdx < 0 || nextIdx >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, item);
      return copy;
    });
  }

  function toggleExcludeFact(factId: number) {
    const groupIds = getGroupFactIds(factId);
    const groupSet = new Set(groupIds);
    const isCurrentlyExcluded = excludedFactIds.includes(factId);
    setOrderedFactIds((prev) => prev.filter((id) => !groupSet.has(id)));
    setExcludedFactIds((prev) =>
      isCurrentlyExcluded
        ? prev.filter((id) => !groupSet.has(id))
        : [...prev, ...groupIds.filter((id) => !prev.includes(id))]
    );
  }

  function toggleExcludeCategory(cat: string) {
    setExcludedCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  }

  // Compute role-based skill & project groups dynamically from verifiedFacts
  const roleGroups = (() => {
    const groups: { key: string; label: string; factIds: number[] }[] = [];

    const skillBuckets = new Map<string, number[]>();
    for (const f of verifiedFacts) {
      if (f.category === "skill") {
        const m = f.canonical_key.match(/^skill\.([a-z0-9_]+)\[\d+\]\./i);
        if (m) {
          const g = m[1];
          const list = skillBuckets.get(g) ?? [];
          list.push(f.id);
          skillBuckets.set(g, list);
        }
      }
    }
    const formatGroup = (raw: string) =>
      raw
        .replace("product_uiux", "Product & UI/UX")
        .replace("software_engineering", "Software Eng.")
        .replace("agentic_ai", "Agentic AI")
        .replace(/_/g, " ");

    for (const [g, ids] of skillBuckets.entries()) {
      groups.push({
        key: `skill:${g}`,
        label: `Skills: ${formatGroup(g)}`,
        factIds: ids,
      });
    }

    const projectPrefixToRole = new Map<string, string>();
    for (const f of verifiedFacts) {
      if (f.category === "project") {
        const m = f.canonical_key.match(/^(project\[\d+\]\.)category$/);
        if (m) {
          projectPrefixToRole.set(m[1], f.value);
        }
      }
    }
    const projectBuckets = new Map<string, number[]>();
    for (const f of verifiedFacts) {
      if (f.category === "project") {
        const m = f.canonical_key.match(/^(project\[\d+\]\.)/);
        if (m) {
          const roleCat = projectPrefixToRole.get(m[1]);
          if (roleCat) {
            const list = projectBuckets.get(roleCat) ?? [];
            list.push(f.id);
            projectBuckets.set(roleCat, list);
          }
        }
      }
    }
    for (const [roleCat, ids] of projectBuckets.entries()) {
      groups.push({
        key: `project:${roleCat}`,
        label: `Projects: ${formatGroup(roleCat)}`,
        factIds: ids,
      });
    }

    return groups;
  })();

  function applyGroupAction(
    factIds: number[],
    mode: "emphasize" | "include" | "exclude"
  ) {
    const idSet = new Set(factIds);
    if (mode === "emphasize") {
      setExcludedFactIds((prev) => prev.filter((id) => !idSet.has(id)));
      setOrderedFactIds((prev) => [
        ...prev,
        ...factIds.filter((id) => !prev.includes(id)),
      ]);
    } else if (mode === "include") {
      setExcludedFactIds((prev) => prev.filter((id) => !idSet.has(id)));
      setOrderedFactIds((prev) => prev.filter((id) => !idSet.has(id)));
    } else {
      setOrderedFactIds((prev) => prev.filter((id) => !idSet.has(id)));
      setExcludedFactIds((prev) => [
        ...prev,
        ...factIds.filter((id) => !prev.includes(id)),
      ]);
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setNotice(null);
    const payload = {
      name: name.trim(),
      target_titles: splitCsv(targetTitlesText),
      emphasis: {
        themes: splitCsv(themesText),
        ordered_fact_ids: orderedFactIds,
      },
      exclusions: {
        excluded_fact_ids: excludedFactIds,
        excluded_categories: excludedCategories,
      },
    };
    try {
      if (selectedId === "new") {
        const created = await createProfile(payload);
        await reloadAll(created.id);
        setNotice(`Created profile variant "${created.name}" (v1).`);
      } else if (typeof selectedId === "number") {
        const updated = await updateProfile(selectedId, payload);
        await reloadAll(updated.id);
        setNotice(
          `Saved "${updated.name}" (v${updated.version}).`
        );
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save profile variant."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (typeof selectedId !== "number") return;
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      await deleteProfile(selectedId);
      const remaining = await fetchProfiles();
      setVariants(remaining);
      if (remaining[0]) {
        setSelectedId(remaining[0].id);
        populateForm(remaining[0]);
      } else {
        startNewVariant();
      }
      setNotice("Deleted profile variant.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to delete profile variant."
      );
    } finally {
      setSaving(false);
      setConfirmDelete(false);
    }
  }

  const activeVariant =
    typeof selectedId === "number"
      ? variants.find((v) => v.id === selectedId) ?? null
      : null;

  // Display emphasized facts first in exact order, then remaining verified facts
  const verifiedById = new Map(verifiedFacts.map((f) => [f.id, f]));
  const orderedVerified: CareerFact[] = [];
  const seen = new Set<number>();
  for (const id of orderedFactIds) {
    const f = verifiedById.get(id);
    if (f && !seen.has(id)) {
      orderedVerified.push(f);
      seen.add(id);
    }
  }
  for (const f of verifiedFacts) {
    if (!seen.has(f.id)) {
      orderedVerified.push(f);
    }
  }

  return (
    <AppShell
      activeNav="profiles"
      footerLabel="Human approval required for all external submissions"
    >
      {/* Three-zone workspace */}
      <main className="grid flex-1 grid-cols-1 sm:grid-cols-[185px_1fr] lg:grid-cols-[220px_1fr_300px]">
        {/* Left zone: Variant list */}
        <aside
          aria-label="Role variants"
          className="border-b sm:border-b-0 sm:border-r border-[var(--line)] bg-[var(--paper)] p-4 lg:p-5"
        >
          <div className="flex items-center justify-between gap-2 mb-4">
            <h2
              className="text-[15px] font-semibold text-[var(--ink)]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Role Variants
            </h2>
            <button
              type="button"
              onClick={startNewVariant}
              className="min-h-[44px] lg:min-h-0 rounded border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 lg:px-2.5 lg:py-1 text-[13px] lg:text-[12px] font-medium text-[var(--ink)] hover:border-[var(--ledger)]"
            >
              New variant
            </button>
          </div>

          {loading ? (
            <p className="text-[15px] sm:text-[13px] text-[var(--slate)]">
              Loading variants...
            </p>
          ) : (
            <ul className="space-y-1.5 text-[15px] sm:text-[13px]">
              {variants.map((variant) => {
                const active = variant.id === selectedId;
                return (
                  <li key={variant.id}>
                    <button
                      type="button"
                      onClick={() => selectVariant(variant)}
                      className={
                        active
                          ? "w-full min-h-[44px] lg:min-h-0 flex items-center justify-between rounded px-2.5 py-2 text-left font-medium bg-[var(--surface)] text-[var(--ink)] border border-[var(--ledger)]"
                          : "w-full min-h-[44px] lg:min-h-0 flex items-center justify-between rounded px-2.5 py-2 text-left text-[var(--ink)] border border-transparent hover:bg-[var(--surface)]"
                      }
                    >
                      <span className="truncate pr-2">{variant.name}</span>
                      <span
                        className="text-[11px] text-[var(--slate)] shrink-0"
                        style={{ fontFamily: "var(--font-mono)" }}
                      >
                        v{variant.version}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </aside>

        {/* Center zone: Variant editor & verified facts ordering table */}
        <section
          aria-labelledby="profiles-heading"
          className="border-b lg:border-b-0 lg:border-r border-[var(--line)] bg-[var(--surface)] p-5 min-w-0"
        >
          <form onSubmit={handleSave} className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] pb-3">
              <div>
                <h1
                  id="profiles-heading"
                  className="text-[24px] leading-[1.25] font-semibold text-[var(--ink)]"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  {selectedId === "new"
                    ? "New Role Profile"
                    : activeVariant?.name ?? "Role Profiles"}
                </h1>
                <p className="text-[13px] text-[var(--slate)] mt-0.5 max-w-[70ch]">
                  Configure target titles, emphasis themes, and fact ordering
                  using only verified entries from your Career Library.
                </p>
              </div>
              <button
                type="submit"
                disabled={saving || !name.trim()}
                className="min-h-[44px] lg:min-h-0 rounded bg-[var(--ledger)] px-3.5 py-2 text-[15px] sm:text-[13px] font-medium text-[var(--ledger-ink)] disabled:opacity-50"
              >
                {saving
                  ? "Saving..."
                  : selectedId === "new"
                    ? "Create variant"
                    : "Save variant"}
              </button>
            </div>

            <HeroKpiRow
              items={[
                { label: "Role variants", value: variants.length },
                { label: "Verified facts", value: verifiedFacts.length },
                { label: "Emphasized", value: orderedFactIds.length },
                { label: "Excluded", value: excludedFactIds.length },
              ]}
            />

            {error ? (
              <div
                role="alert"
                className="border border-[var(--stale)] bg-[var(--paper)] px-3 py-2 text-[13px] text-[var(--stale)]"
              >
                {error}
              </div>
            ) : null}

            {notice ? (
              <div
                role="status"
                className="border border-[var(--verified)] bg-[var(--paper)] px-3 py-2 text-[13px] text-[var(--verified)]"
              >
                {notice}
              </div>
            ) : null}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-[13px]">
              <div>
                <label
                  htmlFor="variant-name"
                  className="block font-medium text-[var(--ink)] mb-1"
                >
                  Variant name
                </label>
                <input
                  id="variant-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Product & UX"
                  className="w-full min-h-[44px] lg:min-h-0 rounded border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1.5 text-[15px] sm:text-[13px] text-[var(--ink)]"
                />
              </div>

              <div>
                <label
                  htmlFor="variant-titles"
                  className="block font-medium text-[var(--ink)] mb-1"
                >
                  Target titles (comma-separated)
                </label>
                <input
                  id="variant-titles"
                  type="text"
                  value={targetTitlesText}
                  onChange={(e) => setTargetTitlesText(e.target.value)}
                  placeholder="Product Designer, UI/UX Designer, UX Engineer"
                  className="w-full min-h-[44px] lg:min-h-0 rounded border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1.5 text-[15px] sm:text-[13px] text-[var(--ink)]"
                />
              </div>
            </div>

            <div className="text-[13px]">
              <label
                htmlFor="variant-themes"
                className="block font-medium text-[var(--ink)] mb-1"
              >
                Emphasis themes (comma-separated)
              </label>
              <input
                id="variant-themes"
                type="text"
                value={themesText}
                onChange={(e) => setThemesText(e.target.value)}
                placeholder="Research, product thinking, UX flows, design systems"
                className="w-full min-h-[44px] lg:min-h-0 rounded border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1.5 text-[15px] sm:text-[13px] text-[var(--ink)]"
              />
            </div>

            <div className="text-[13px]">
              <p className="font-medium text-[var(--ink)] mb-1.5">
                Excluded categories
              </p>
              <div className="flex flex-wrap gap-2">
                {CATEGORIES.map((cat) => {
                  const excluded = excludedCategories.includes(cat);
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => toggleExcludeCategory(cat)}
                      className={
                        excluded
                          ? "min-h-[44px] lg:min-h-0 rounded border border-[var(--stale)] bg-[var(--paper)] px-3 py-1.5 lg:px-2.5 lg:py-1 text-[13px] lg:text-[12px] font-medium text-[var(--stale)]"
                          : "min-h-[44px] lg:min-h-0 rounded border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 lg:px-2.5 lg:py-1 text-[13px] lg:text-[12px] text-[var(--slate)] hover:text-[var(--ink)]"
                      }
                    >
                      {cat}
                      {excluded ? " (excluded)" : ""}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Role-based skill & project group combinator */}
            {roleGroups.length > 0 ? (
              <div className="space-y-2 border-t border-[var(--line)] pt-3 text-[13px]">
                <p className="font-medium text-[var(--ink)]">
                  Role skill & project groups (combine any in this profile)
                </p>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                  {roleGroups.map((grp) => (
                    <div
                      key={grp.key}
                      className="flex flex-col lg:flex-row lg:items-center justify-between gap-2 border border-[var(--line)] bg-[var(--paper)] px-2.5 py-2 lg:py-1.5"
                    >
                      <span className="text-[13px] lg:text-[12px] font-medium text-[var(--ink)] truncate">
                        {grp.label} ({grp.factIds.length})
                      </span>
                      <div className="flex items-center gap-1.5 lg:gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            applyGroupAction(grp.factIds, "emphasize")
                          }
                          className="min-h-[44px] lg:min-h-0 rounded border border-[var(--ledger)] bg-[var(--surface)] px-2.5 lg:px-2 py-1 lg:py-0.5 text-[12px] lg:text-[11px] font-medium text-[var(--ledger)]"
                        >
                          Emphasize
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            applyGroupAction(grp.factIds, "include")
                          }
                          className="min-h-[44px] lg:min-h-0 rounded border border-[var(--line)] bg-[var(--surface)] px-2.5 lg:px-2 py-1 lg:py-0.5 text-[12px] lg:text-[11px] text-[var(--ink)]"
                        >
                          Include
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            applyGroupAction(grp.factIds, "exclude")
                          }
                          className="min-h-[44px] lg:min-h-0 rounded border border-[var(--stale)] bg-[var(--surface)] px-2.5 lg:px-2 py-1 lg:py-0.5 text-[12px] lg:text-[11px] text-[var(--stale)]"
                        >
                          Exclude
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {/* Verified facts ordering & exclusion table */}
            <div className="space-y-2 pt-2">
              <div className="flex items-center justify-between gap-2">
                <h2
                  className="text-[15px] font-semibold text-[var(--ink)]"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  Verified Career Facts Order
                </h2>
                <span className="text-[12px] text-[var(--slate)]">
                  {orderedFactIds.length} emphasized · {excludedFactIds.length}{" "}
                  excluded
                </span>
              </div>

              {/* Mobile & tablet stacked cards (<1024px) */}
              <div className="lg:hidden space-y-2.5">
                {orderedVerified.map((fact) => {
                  const empIdx = orderedFactIds.indexOf(fact.id);
                  const isEmphasized = empIdx !== -1;
                  const isExcluded =
                    excludedFactIds.includes(fact.id) ||
                    excludedCategories.includes(fact.category);
                  return (
                    <div
                      key={fact.id}
                      className="border border-[var(--line)] bg-[var(--surface)] p-3.5 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-[13px] font-medium text-[var(--slate)]">
                            {fact.category}
                          </div>
                          <div className="text-[15px] text-[var(--ink)] break-words mt-0.5">
                            {fact.value}
                          </div>
                        </div>
                        <div className="shrink-0">
                          <VerifiedStatusChip status={fact.verified_status} />
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {isEmphasized ? (
                          <>
                            <button
                              type="button"
                              onClick={() => moveEmphasized(fact.id, -1)}
                              disabled={empIdx === 0}
                              className="min-h-[44px] rounded border border-[var(--line)] bg-[var(--surface)] px-3 text-[13px] text-[var(--ink)] disabled:opacity-40"
                            >
                              Up
                            </button>
                            <button
                              type="button"
                              onClick={() => moveEmphasized(fact.id, 1)}
                              disabled={empIdx === orderedFactIds.length - 1}
                              className="min-h-[44px] rounded border border-[var(--line)] bg-[var(--surface)] px-3 text-[13px] text-[var(--ink)] disabled:opacity-40"
                            >
                              Down
                            </button>
                          </>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => toggleEmphasize(fact.id)}
                          className={
                            isEmphasized
                              ? "min-h-[44px] rounded border border-[var(--ledger)] bg-[var(--surface)] px-3 text-[13px] font-medium text-[var(--ledger)]"
                              : "min-h-[44px] rounded border border-[var(--line)] bg-[var(--surface)] px-3 text-[13px] text-[var(--ink)]"
                          }
                        >
                          {isEmphasized ? "Emphasized" : "Emphasize"}
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleExcludeFact(fact.id)}
                          className={
                            isExcluded
                              ? "min-h-[44px] rounded border border-[var(--stale)] bg-[var(--surface)] px-3 text-[13px] font-medium text-[var(--stale)]"
                              : "min-h-[44px] rounded border border-[var(--line)] bg-[var(--surface)] px-3 text-[13px] text-[var(--slate)]"
                          }
                        >
                          {excludedFactIds.includes(fact.id)
                            ? "Excluded"
                            : "Exclude"}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="hidden lg:block overflow-x-auto border border-[var(--line)]">
                <table className="w-full border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-[var(--line)] bg-[var(--paper)] text-[var(--ink)]">
                      <th scope="col" className="px-3 py-2 font-medium">
                        Category
                      </th>
                      <th scope="col" className="px-3 py-2 font-medium">
                        Verified claim
                      </th>
                      <th
                        scope="col"
                        className="hidden lg:table-cell px-3 py-2 font-medium"
                      >
                        Status
                      </th>
                      <th
                        scope="col"
                        className="px-3 py-2 font-medium text-right"
                      >
                        Variant controls
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {orderedVerified.length === 0 ? (
                      <tr className="bg-[var(--surface)]">
                        <td
                          colSpan={4}
                          className="px-4 py-6 text-[13px] text-[var(--slate)]"
                        >
                          <p className="font-medium text-[var(--ink)] mb-1">
                            No user-verified facts available
                          </p>
                          <p className="max-w-[65ch]">
                            Verify imported facts in{" "}
                            <Link
                              href="/"
                              className="font-medium text-[var(--ledger)] underline"
                            >
                              Career Library
                            </Link>{" "}
                            before ordering or emphasizing them in a role
                            variant.
                          </p>
                        </td>
                      </tr>
                    ) : (
                      orderedVerified.map((fact, idx) => {
                        const empIdx = orderedFactIds.indexOf(fact.id);
                        const isEmphasized = empIdx !== -1;
                        const isExcluded =
                          excludedFactIds.includes(fact.id) ||
                          excludedCategories.includes(fact.category);
                        const isZebra = idx % 2 === 1;

                        return (
                          <tr
                            key={fact.id}
                            className={
                              isZebra
                                ? "border-b border-[var(--line)] bg-[var(--paper)]"
                                : "border-b border-[var(--line)] bg-[var(--surface)]"
                            }
                          >
                            <td className="px-2.5 py-2 align-top max-w-[130px] break-words">
                              <div className="font-medium text-[var(--ink)]">
                                {fact.category}
                              </div>
                              <div
                                className="text-[11px] text-[var(--slate)]"
                                style={{ fontFamily: "var(--font-mono)" }}
                              >
                                {fact.canonical_key}
                              </div>
                            </td>
                            <td className="px-2.5 py-2 align-top text-[var(--ink)] max-w-[200px] break-words">
                              {fact.value}
                              {isEmphasized ? (
                                <span className="ml-2 text-[12px] font-medium text-[var(--ledger)]">
                                  (Priority #{empIdx + 1})
                                </span>
                              ) : null}
                              {isExcluded ? (
                                <span className="ml-2 text-[12px] font-medium text-[var(--stale)]">
                                  (Excluded)
                                </span>
                              ) : null}
                            </td>
                            <td className="hidden lg:table-cell px-3 py-2 align-top whitespace-nowrap">
                              <VerifiedStatusChip
                                status={fact.verified_status}
                              />
                            </td>
                            <td className="px-3 py-2 align-top text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                {isEmphasized ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        moveEmphasized(fact.id, -1)
                                      }
                                      disabled={empIdx === 0}
                                      className="rounded border border-[var(--line)] bg-[var(--surface)] px-2 py-0.5 text-[12px] text-[var(--ink)] disabled:opacity-40"
                                    >
                                      Up
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => moveEmphasized(fact.id, 1)}
                                      disabled={
                                        empIdx === orderedFactIds.length - 1
                                      }
                                      className="rounded border border-[var(--line)] bg-[var(--surface)] px-2 py-0.5 text-[12px] text-[var(--ink)] disabled:opacity-40"
                                    >
                                      Down
                                    </button>
                                  </>
                                ) : null}
                                <button
                                  type="button"
                                  onClick={() => toggleEmphasize(fact.id)}
                                  className={
                                    isEmphasized
                                      ? "rounded border border-[var(--ledger)] bg-[var(--surface)] px-2 py-0.5 text-[12px] font-medium text-[var(--ledger)]"
                                      : "rounded border border-[var(--line)] bg-[var(--surface)] px-2 py-0.5 text-[12px] text-[var(--ink)]"
                                  }
                                >
                                  {isEmphasized ? "Emphasized" : "Emphasize"}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => toggleExcludeFact(fact.id)}
                                  className={
                                    excludedFactIds.includes(fact.id)
                                      ? "rounded border border-[var(--stale)] bg-[var(--surface)] px-2 py-0.5 text-[12px] font-medium text-[var(--stale)]"
                                      : "rounded border border-[var(--line)] bg-[var(--surface)] px-2 py-0.5 text-[12px] text-[var(--slate)]"
                                  }
                                >
                                  {excludedFactIds.includes(fact.id)
                                    ? "Excluded"
                                    : "Exclude"}
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </form>
        </section>

        {/* Right zone: Guard rail, version metadata, delete */}
        <aside
          aria-label="Variant details"
          className="sm:col-span-2 lg:col-span-1 bg-[var(--surface)] border-t lg:border-t-0 lg:border-l border-[var(--line)] p-5 flex flex-col justify-between gap-6"
          style={{ boxShadow: "var(--shadow-sm)" }}
        >
          <div className="space-y-4 text-[13px]">
            <h2
              className="text-[15px] font-semibold text-[var(--ink)]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Variant Governance
            </h2>

            <dl className="space-y-2.5 border-b border-[var(--line)] pb-3">
              <div>
                <dt className="text-[var(--slate)]">Version</dt>
                <dd
                  className="mt-0.5 text-[12px] text-[var(--ink)]"
                  style={{ fontFamily: "var(--font-mono)" }}
                >
                  {activeVariant ? `v${activeVariant.version}` : "Draft"}
                </dd>
              </div>
              <div>
                <dt className="text-[var(--slate)]">Target titles</dt>
                <dd className="mt-0.5 text-[var(--ink)]">
                  {splitCsv(targetTitlesText).length} configured
                </dd>
              </div>
              <div>
                <dt className="text-[var(--slate)]">Guard rail</dt>
                <dd className="mt-0.5 text-[var(--verified)] font-medium">
                  Verified facts only
                </dd>
              </div>
            </dl>

            <div className="border border-[var(--line)] bg-[var(--surface)] p-3 text-[12px] text-[var(--slate)]">
              Variants can reorder or exclude existing{" "}
              <span
                className="text-[var(--ink)]"
                style={{ fontFamily: "var(--font-mono)" }}
              >
                user_verified
              </span>{" "}
              facts. The API rejects unknown fact IDs, unverified facts, and any
              custom claim fields.
            </div>
          </div>

          {typeof selectedId === "number" ? (
            <div className="border-t border-[var(--line)] pt-4 space-y-2">
              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="w-full rounded border border-[var(--stale)] bg-[var(--surface)] px-3 py-1.5 text-[12px] font-medium text-[var(--stale)]"
                >
                  Delete variant
                </button>
              ) : (
                <div className="space-y-2">
                  <p className="text-[12px] text-[var(--stale)]">
                    Confirm deleting &ldquo;{activeVariant?.name}&rdquo;?
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={handleDelete}
                      className="flex-1 rounded border border-[var(--stale)] bg-[var(--surface)] px-2.5 py-1 text-[12px] font-medium text-[var(--stale)]"
                    >
                      Confirm delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="flex-1 rounded border border-[var(--line)] bg-[var(--surface)] px-2.5 py-1 text-[12px] text-[var(--ink)]"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : null}
        </aside>
      </main>
    </AppShell>
  );
}
