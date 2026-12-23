"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { AppShell } from "@/components/AppShell";
import { Offline, Page, PageHeader } from "@/components/ui/Page";
import { Segmented } from "@/components/ui/Segmented";
import { Button, Notice, Skeleton, field } from "@/components/ui/controls";
import {
  type CareerFact,
  type ProfileVariant,
  createProfile,
  deleteProfile,
  fetchFacts,
  fetchProfiles,
  updateProfile,
} from "@/lib/api";
import { factKind, sentence } from "@/lib/jobLabels";
import { cn } from "@/lib/utils";

type Mode = "emphasize" | "include" | "exclude";
const MODES: { value: Mode; label: string }[] = [
  { value: "emphasize", label: "Emphasize" },
  { value: "include", label: "Include" },
  { value: "exclude", label: "Exclude" },
];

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
        .replace("software_engineering", "Software engineering")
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
        setNotice(`Created ${created.name}.`);
      } else if (typeof selectedId === "number") {
        const updated = await updateProfile(selectedId, payload);
        await reloadAll(updated.id);
        setNotice(
          `Saved ${updated.name}, version ${updated.version}.`
        );
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "The profile could not be saved."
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
      setNotice("Profile deleted.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "The profile could not be deleted."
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

  function modeOf(ids: number[]): Mode | null {
    const emphasized = ids.filter((id) => orderedFactIds.includes(id)).length;
    const excluded = ids.filter((id) => excludedFactIds.includes(id)).length;
    if (ids.length > 0 && emphasized === ids.length) return "emphasize";
    if (ids.length > 0 && excluded === ids.length) return "exclude";
    return emphasized === 0 && excluded === 0 ? "include" : null;
  }

  const form = JSON.stringify([name.trim(), splitCsv(targetTitlesText), splitCsv(themesText), orderedFactIds, excludedFactIds, excludedCategories]);
  const saved = activeVariant
    ? JSON.stringify([
        activeVariant.name,
        activeVariant.target_titles,
        activeVariant.emphasis.themes,
        activeVariant.emphasis.ordered_fact_ids,
        activeVariant.exclusions.excluded_fact_ids,
        activeVariant.exclusions.excluded_categories,
      ])
    : null;
  const unsaved = selectedId === "new" || (saved !== null && form !== saved);

  return (
    <AppShell activeNav="profiles" footerLabel="Profiles only reorder or leave out facts you have verified">
      <Page>
        <PageHeader
          title="Role Profiles"
          summary={
            loading ? (
              "Loading your profiles"
            ) : error && variants.length === 0 && verifiedFacts.length === 0 ? (
              "Not loaded"
            ) : unsaved ? (
              <span className="font-medium text-review">
                {selectedId === "new" ? "This profile is not created yet" : `Changes to ${activeVariant?.name} are not saved`}
              </span>
            ) : (
              "Choose what each kind of role should put first, and what to leave out."
            )
          }
          actions={
            loading ? null : (
              <>
                <Button onClick={startNewVariant}>
                  <Plus aria-hidden="true" className="size-4" />
                  New profile
                </Button>
                <Button type="submit" form="profile-form" variant="primary" busy={saving} disabled={!name.trim() || !unsaved}>
                  {selectedId === "new" ? "Create profile" : "Save changes"}
                </Button>
              </>
            )
          }
        />

        {loading ? (
          <div className="pane px-4 sm:px-6">
            <Skeleton label="Loading role profiles" rows={5} />
          </div>
        ) : error && variants.length === 0 && verifiedFacts.length === 0 ? (
          <Offline what="profiles" onRetry={() => window.location.reload()} />
        ) : (
          <>
            {error ? <Notice tone="bad" title={error} /> : null}
            {notice ? <Notice tone="good" title={notice} /> : null}
            <div className="grid flex-1 items-start gap-3 lg:grid-cols-[230px_minmax(0,1fr)]">
              <nav aria-label="Profiles" className="pane p-2 lg:sticky lg:top-3">
                <ul className="flex flex-wrap gap-1 lg:block">
                  {variants.map((variant) => {
                    const active = variant.id === selectedId;
                    return (
                      <li key={variant.id}>
                        <button
                          type="button"
                          aria-current={active ? "true" : undefined}
                          onClick={() => selectVariant(variant)}
                          className={cn("row w-full px-3 py-2 text-left text-ui", active && "bg-ledger-soft font-medium")}
                        >
                          {variant.name}
                          <span className="ml-2 font-mono text-caption text-slate">v{variant.version}</span>
                        </button>
                      </li>
                    );
                  })}
                  {selectedId === "new" ? <li className="row bg-ledger-soft px-3 py-2 text-ui font-medium">New profile</li> : null}
                </ul>
              </nav>

              <form id="profile-form" onSubmit={handleSave} className="min-w-0 space-y-3">
                <section aria-label="Basics" className="pane space-y-4 p-4 text-ui sm:p-5">
                  <div className="grid gap-4 md:grid-cols-2">
                    <div>
                      <label htmlFor="variant-name" className="mb-1 block font-medium">
                        Profile name
                      </label>
                      <input id="variant-name" required value={name} onChange={(e) => setName(e.target.value)} className={field} />
                    </div>
                    <div>
                      <label htmlFor="variant-titles" className="mb-1 block font-medium">
                        Job titles, separated by commas
                      </label>
                      <input id="variant-titles" value={targetTitlesText} onChange={(e) => setTargetTitlesText(e.target.value)} className={field} />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="variant-themes" className="mb-1 block font-medium">
                      Themes to stress, separated by commas
                    </label>
                    <input id="variant-themes" value={themesText} onChange={(e) => setThemesText(e.target.value)} className={field} />
                  </div>
                  <fieldset>
                    <legend className="mb-1.5 font-medium">Leave out whole categories</legend>
                    <div className="flex flex-wrap gap-x-4">
                      {CATEGORIES.map((cat) => (
                        <label key={cat} className="flex min-h-11 items-center gap-2 lg:min-h-7">
                          <input type="checkbox" checked={excludedCategories.includes(cat)} onChange={() => toggleExcludeCategory(cat)} className="size-4 accent-(--ledger)" />
                          {sentence(cat)}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                </section>

                {roleGroups.length > 0 ? (
                  <section aria-labelledby="groups-heading" className="pane p-4 text-ui sm:p-5">
                    <h2 id="groups-heading" className="font-display text-body font-semibold">
                      Skill and project groups
                    </h2>
                    <ul className="divide-y divide-line">
                      {roleGroups.map((group) => {
                        const mode = modeOf(group.factIds);
                        return (
                          <li key={group.key} className="flex flex-wrap items-center justify-between gap-2 py-2">
                            <span className="min-w-0 flex-1 basis-48">
                              {group.label}
                              <span className="text-caption text-slate">
                                {" "}
                                {group.factIds.length} facts{mode === null ? ", mixed" : ""}
                              </span>
                            </span>
                            <Segmented name={`group-${group.key}`} label={group.label} value={mode} options={MODES} onChange={(next) => applyGroupAction(group.factIds, next)} />
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                ) : null}

                <section aria-labelledby="facts-heading" className="pane p-4 text-ui sm:p-5">
                  <h2 id="facts-heading" className="font-display text-body font-semibold">
                    Your verified facts
                  </h2>
                  <p className="text-caption text-slate">
                    Emphasized facts come first, in the order shown.
                    {orderedFactIds.length > 0 ? ` ${orderedFactIds.length} emphasized.` : ""}
                    {excludedFactIds.length > 0 ? ` ${excludedFactIds.length} left out.` : ""}
                  </p>
                  {orderedVerified.length === 0 ? (
                    <p className="py-4">
                      No verified facts yet.{" "}
                      <Link href="/career" className="font-medium text-ledger underline underline-offset-3">
                        Verify facts in Career
                      </Link>{" "}
                      first.
                    </p>
                  ) : (
                    <ul className="mt-2 divide-y divide-line">
                      {orderedVerified.map((fact) => {
                        const position = orderedFactIds.indexOf(fact.id);
                        const ids = getGroupFactIds(fact.id);
                        return (
                          <li key={fact.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                            <div className="min-w-0 flex-1 basis-64">
                              <p className="break-words">
                                {position >= 0 ? <span className="mr-2 font-medium text-ledger">{position + 1}.</span> : null}
                                {fact.value}
                              </p>
                              <p className="text-caption text-slate">
                                {factKind(fact.canonical_key)}
                                {ids.length > 1 ? `. Applies to all ${ids.length} facts in this entry` : ""}
                                {excludedCategories.includes(fact.category) ? ". Left out with its category" : ""}
                              </p>
                            </div>
                            {position >= 0 ? (
                              <div className="flex gap-1">
                                <Button aria-label={`Move up: ${fact.value}`} disabled={position === 0} onClick={() => moveEmphasized(fact.id, -1)}>
                                  Up
                                </Button>
                                <Button aria-label={`Move down: ${fact.value}`} disabled={position === orderedFactIds.length - 1} onClick={() => moveEmphasized(fact.id, 1)}>
                                  Down
                                </Button>
                              </div>
                            ) : null}
                            <Segmented name={`fact-${fact.id}`} label={fact.value} value={modeOf([fact.id])} options={MODES} onChange={(next) => applyGroupAction(ids, next)} />
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>

                {typeof selectedId === "number" ? (
                  <section aria-label="Delete profile" className="pane flex flex-wrap items-center gap-3 p-4 text-ui sm:p-5">
                    {confirmDelete ? (
                      <>
                        <p className="text-stale">Delete {activeVariant?.name}? This cannot be undone.</p>
                        <Button className="text-stale" busy={saving} onClick={() => void handleDelete()}>
                          Delete it
                        </Button>
                        <Button onClick={() => setConfirmDelete(false)}>Keep it</Button>
                      </>
                    ) : (
                      <Button variant="quiet" className="text-stale" onClick={() => setConfirmDelete(true)}>
                        Delete this profile
                      </Button>
                    )}
                  </section>
                ) : null}
              </form>
            </div>
          </>
        )}
      </Page>
    </AppShell>
  );
}
