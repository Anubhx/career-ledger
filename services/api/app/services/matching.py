import json
import re
from typing import Literal

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.career import AuditEvent, CareerFact
from app.models.job import Job, JobStatus
from app.models.match import JobMatch
from app.schemas.match import (
    EligibilityGateResult,
    EligibilityGatesConfig,
    FitComponentScore,
    JobMatchOut,
    MatchedEvidenceItem,
    MatchExplanation,
    MatchScoreIn,
    MatchWeights,
)
from app.schemas.resume import ParsedJobDescription
from app.services.jd_parser import parse_job_description
from app.services.profiles import get_resolved_facts


def _tokens(text: str) -> set[str]:
    return set(re.findall(r"[a-z0-9+#.]{2,}", text.lower()))


def evaluate_eligibility_gates(
    job: Job,
    parsed_jd: ParsedJobDescription,
    verified_facts: list[CareerFact],
    gates_cfg: EligibilityGatesConfig,
) -> tuple[list[EligibilityGateResult], list[str]]:
    """Evaluate hard disqualifiers separately from fit weights."""
    gates: list[EligibilityGateResult] = []
    assumptions: list[str] = []

    fact_text = " ".join(f.value.lower() for f in verified_facts)

    # 1. Location gate
    job_loc = (parsed_jd.location or job.location or "").strip()
    if gates_cfg.allowed_locations:
        allowed_lower = [loc.lower() for loc in gates_cfg.allowed_locations]
        if not job_loc:
            gates.append(
                EligibilityGateResult(
                    gate="location",
                    passed=True,
                    reason="Job location not specified; passed pending confirmation.",
                )
            )
            assumptions.append("Job location was not stated in the posting; assumed compatible.")
        elif "remote" in job_loc.lower() or any(loc in job_loc.lower() for loc in allowed_lower):
            gates.append(
                EligibilityGateResult(
                    gate="location",
                    passed=True,
                    reason=f"Job location '{job_loc}' matches allowed locations.",
                )
            )
        else:
            gates.append(
                EligibilityGateResult(
                    gate="location",
                    passed=False,
                    reason=(
                        f"Job location '{job_loc}' is outside allowed locations "
                        f"{gates_cfg.allowed_locations}."
                    ),
                )
            )
    else:
        gates.append(
            EligibilityGateResult(
                gate="location",
                passed=True,
                reason="No location restriction configured.",
            )
        )

    # 2. Work authorization gate
    desc_lower = job.description.lower()
    mentions_auth = any(
        kw in desc_lower
        for kw in (
            "work authorization",
            "authorized to work",
            "visa sponsorship",
            "security clearance",
            "citizenship",
        )
    )
    if gates_cfg.work_authorized is False and mentions_auth:
        gates.append(
            EligibilityGateResult(
                gate="work_authorization",
                passed=False,
                reason="Posting requires work authorization and user marked ineligible.",
            )
        )
    elif gates_cfg.work_authorized is None and mentions_auth:
        gates.append(
            EligibilityGateResult(
                gate="work_authorization",
                passed=True,
                reason="Posting mentions work authorization; user confirmation required.",
            )
        )
        assumptions.append(
            "Work authorization is not pre-filled; assumed eligible pending human check."
        )
    else:
        gates.append(
            EligibilityGateResult(
                gate="work_authorization",
                passed=True,
                reason="Work authorization gate passed.",
            )
        )

    # 3. Mandatory qualifications gate
    has_edu_or_cert = any(f.category in {"education", "certification"} for f in verified_facts)
    if gates_cfg.require_mandatory_degree and not has_edu_or_cert:
        gates.append(
            EligibilityGateResult(
                gate="mandatory_qualifications",
                passed=False,
                reason=(
                    "Mandatory degree/certification required, but none verified in Career Library."
                ),
            )
        )
    else:
        gates.append(
            EligibilityGateResult(
                gate="mandatory_qualifications",
                passed=True,
                reason="Mandatory qualification check passed.",
            )
        )

    # 4. Seniority range gate
    if gates_cfg.allowed_seniorities and parsed_jd.seniority:
        allowed_sen = {s.lower() for s in gates_cfg.allowed_seniorities}
        if parsed_jd.seniority.lower() in allowed_sen:
            gates.append(
                EligibilityGateResult(
                    gate="seniority_range",
                    passed=True,
                    reason=f"Seniority '{parsed_jd.seniority}' is within target range.",
                )
            )
        else:
            gates.append(
                EligibilityGateResult(
                    gate="seniority_range",
                    passed=False,
                    reason=(
                        f"Seniority '{parsed_jd.seniority}' is outside target range "
                        f"{gates_cfg.allowed_seniorities}."
                    ),
                )
            )
    else:
        gates.append(
            EligibilityGateResult(
                gate="seniority_range",
                passed=True,
                reason="Seniority range check passed.",
            )
        )
        if not parsed_jd.seniority:
            assumptions.append("Seniority level was not explicitly stated in the JD.")

    # 5. Non-negotiable skills gate
    missing_non_neg = [
        skill
        for skill in gates_cfg.non_negotiable_skills
        if skill.strip() and skill.strip().lower() not in fact_text
    ]
    if missing_non_neg:
        gates.append(
            EligibilityGateResult(
                gate="non_negotiable_skills",
                passed=False,
                reason=f"Missing non-negotiable skills in verified facts: {missing_non_neg}.",
            )
        )
    else:
        gates.append(
            EligibilityGateResult(
                gate="non_negotiable_skills",
                passed=True,
                reason="All non-negotiable skills are present in verified facts.",
            )
        )

    return gates, assumptions


def compute_jd_confidence(
    job: Job,
    parsed_jd: ParsedJobDescription,
) -> tuple[float, Literal["High", "Medium", "Low"], list[str]]:
    """Score confidence based on completeness of the parsed job description."""
    score = 0.0
    notes: list[str] = []

    if parsed_jd.title or job.title.strip():
        score += 20.0
    else:
        notes.append("Missing clear job title.")

    if parsed_jd.location or job.location.strip():
        score += 15.0
    else:
        notes.append("Location/work mode not stated.")

    if parsed_jd.responsibilities:
        score += 25.0
    else:
        notes.append("No explicit responsibilities section extracted.")

    if parsed_jd.required_skills:
        score += 25.0
    else:
        notes.append("No required skills extracted.")

    if len(job.description.strip()) >= 200:
        score += 15.0
    else:
        notes.append("Job description text is short (< 200 chars).")

    label: Literal["High", "Medium", "Low"]
    if score >= 75.0:
        label = "High"
    elif score >= 45.0:
        label = "Medium"
    else:
        label = "Low"

    return round(score, 1), label, notes


def compute_weighted_fit(
    job: Job,
    parsed_jd: ParsedJobDescription,
    verified_facts: list[CareerFact],
    theme_list: list[str],
    weights: MatchWeights,
    compensation_met: bool | None,
) -> tuple[
    float,
    list[FitComponentScore],
    list[MatchedEvidenceItem],
    list[str],
    list[str],
]:
    """Compute explainable 6-factor weighted fit score with fact-level evidence."""
    matched_evidence: list[MatchedEvidenceItem] = []
    missing_requirements: list[str] = []
    assumptions: list[str] = []
    seen_evidence: set[tuple[int, str]] = set()

    fact_tokens_map = {f.id: _tokens(f.value) for f in verified_facts}
    all_fact_text = " ".join(f.value.lower() for f in verified_facts)

    # 1. Skills overlap (default 30%)
    req_skills = parsed_jd.required_skills
    matched_skills = 0
    for skill in req_skills:
        s_low = skill.lower().strip()
        s_toks = _tokens(skill)
        matched_fact = next(
            (
                f
                for f in verified_facts
                if s_low in f.value.lower() or (s_toks and s_toks.issubset(fact_tokens_map[f.id]))
            ),
            None,
        )
        if matched_fact is not None:
            matched_skills += 1
            key = (matched_fact.id, skill)
            if key not in seen_evidence:
                seen_evidence.add(key)
                matched_evidence.append(
                    MatchedEvidenceItem(
                        fact_id=matched_fact.id,
                        canonical_key=matched_fact.canonical_key,
                        value=matched_fact.value,
                        source_path=matched_fact.source_path,
                        matched_term=skill,
                    )
                )
        else:
            missing_requirements.append(skill)

    if req_skills:
        skills_raw = round((matched_skills / len(req_skills)) * 100.0, 1)
        skills_summary = f"Matched {matched_skills} of {len(req_skills)} extracted requirements."
    else:
        skills_raw = 50.0
        skills_summary = "No explicit requirements extracted; neutral 50% assigned."
        assumptions.append(
            "No required skills were extracted from the JD; skills score defaulted to 50%."
        )

    # 2. Responsibilities overlap (default 25%)
    resp_items = parsed_jd.responsibilities
    if resp_items:
        resp_hits = 0
        for resp in resp_items:
            r_toks = {t for t in _tokens(resp) if len(t) >= 4}
            best = next(
                (f for f in verified_facts if len(r_toks & fact_tokens_map[f.id]) >= 2),
                None,
            )
            if best is not None:
                resp_hits += 1
                key = (best.id, resp[:48])
                if key not in seen_evidence:
                    seen_evidence.add(key)
                    matched_evidence.append(
                        MatchedEvidenceItem(
                            fact_id=best.id,
                            canonical_key=best.canonical_key,
                            value=best.value,
                            source_path=best.source_path,
                            matched_term=resp[:60],
                        )
                    )
        resp_raw = round((resp_hits / len(resp_items)) * 100.0, 1)
        resp_summary = (
            f"Verified facts support {resp_hits} of {len(resp_items)} listed responsibilities."
        )
    else:
        resp_raw = 50.0
        resp_summary = "No responsibilities list extracted; neutral 50% assigned."
        assumptions.append(
            "Responsibilities section was absent; responsibilities score defaulted to 50%."
        )

    # 3. Experience fit (default 20%)
    exp_facts = [f for f in verified_facts if f.category == "experience"]
    if exp_facts:
        exp_raw = min(100.0, 40.0 + len(exp_facts) * 10.0)
        exp_summary = f"{len(exp_facts)} verified experience facts support role depth."
    else:
        exp_raw = 20.0
        exp_summary = "No verified experience facts in Career Library yet."

    # 4. Location / work mode (default 10%)
    job_loc = (parsed_jd.location or job.location or "").lower()
    if "remote" in job_loc or any(
        f.category == "identity" and "location" in f.canonical_key and f.value.lower() in job_loc
        for f in verified_facts
    ):
        loc_raw = 100.0
        loc_summary = "Job work mode/location aligns with verified profile."
    elif job_loc:
        loc_raw = 50.0
        loc_summary = f"Location '{parsed_jd.location or job.location}' needs manual confirmation."
    else:
        loc_raw = 50.0
        loc_summary = "Location not stated in posting; neutral 50% assigned."

    # 5. Domain / project relevance (default 10%)
    domain_facts = [f for f in verified_facts if f.category in {"project", "summary", "experience"}]
    theme_hits = sum(1 for t in theme_list if t.lower() in all_fact_text)
    if theme_list and domain_facts:
        dom_raw = round(min(100.0, (theme_hits / len(theme_list)) * 100.0), 1)
        dom_summary = (
            f"{theme_hits} of {len(theme_list)} role profile emphasis themes "
            "appear in verified facts."
        )
    else:
        dom_raw = 50.0
        dom_summary = "Baseline domain relevance (50%)."

    # 6. Compensation preference (default 5%)
    if compensation_met is True:
        comp_raw = 100.0
        comp_summary = "User confirmed compensation meets target."
    elif compensation_met is False:
        comp_raw = 0.0
        comp_summary = "User marked compensation below target."
    else:
        comp_raw = 50.0
        comp_summary = "Compensation not evaluated; neutral 50% assigned."
        assumptions.append("Compensation preference was not provided; neutral 50% assigned.")

    components = [
        FitComponentScore(
            dimension="skills",
            weight=weights.skills,
            raw_score=skills_raw,
            weighted_contribution=round(skills_raw * weights.skills, 2),
            summary=skills_summary,
        ),
        FitComponentScore(
            dimension="responsibilities",
            weight=weights.responsibilities,
            raw_score=resp_raw,
            weighted_contribution=round(resp_raw * weights.responsibilities, 2),
            summary=resp_summary,
        ),
        FitComponentScore(
            dimension="experience_fit",
            weight=weights.experience_fit,
            raw_score=exp_raw,
            weighted_contribution=round(exp_raw * weights.experience_fit, 2),
            summary=exp_summary,
        ),
        FitComponentScore(
            dimension="location_mode",
            weight=weights.location_mode,
            raw_score=loc_raw,
            weighted_contribution=round(loc_raw * weights.location_mode, 2),
            summary=loc_summary,
        ),
        FitComponentScore(
            dimension="domain_relevance",
            weight=weights.domain_relevance,
            raw_score=dom_raw,
            weighted_contribution=round(dom_raw * weights.domain_relevance, 2),
            summary=dom_summary,
        ),
        FitComponentScore(
            dimension="compensation",
            weight=weights.compensation,
            raw_score=comp_raw,
            weighted_contribution=round(comp_raw * weights.compensation, 2),
            summary=comp_summary,
        ),
    ]

    total_score = round(sum(c.weighted_contribution for c in components), 1)
    return total_score, components, matched_evidence, missing_requirements, assumptions


def _to_out(row: JobMatch) -> JobMatchOut:
    explanation = MatchExplanation.model_validate(json.loads(row.explanation_json))
    label: Literal["High", "Medium", "Low"] = (
        "High"
        if row.confidence_label == "High"
        else ("Medium" if row.confidence_label == "Medium" else "Low")
    )
    return JobMatchOut(
        id=row.id,
        job_id=row.job_id,
        profile_id=row.profile_id,
        eligible=row.eligible,
        score=row.score,
        confidence=row.confidence,
        confidence_label=label,
        explanation=explanation,
        scored_at=row.scored_at,
    )


def score_job_against_profile(db: Session, payload: MatchScoreIn) -> JobMatchOut:
    job = db.get(Job, payload.job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="Job not found.")

    resolved = get_resolved_facts(db, payload.profile_id)
    fact_ids = [f.id for f in resolved.facts]
    verified_facts = (
        list(db.scalars(select(CareerFact).where(CareerFact.id.in_(fact_ids))).all())
        if fact_ids
        else []
    )

    parsed_jd = parse_job_description(
        f"Title: {job.title}\nLocation: {job.location}\n{job.description}"
    )

    gates, gate_assumptions = evaluate_eligibility_gates(
        job=job,
        parsed_jd=parsed_jd,
        verified_facts=verified_facts,
        gates_cfg=payload.gates,
    )
    eligible = all(g.passed for g in gates)

    conf_score, conf_label, comp_notes = compute_jd_confidence(job, parsed_jd)
    fit_score, components, evidence, missing, fit_assumptions = compute_weighted_fit(
        job=job,
        parsed_jd=parsed_jd,
        verified_facts=verified_facts,
        theme_list=resolved.variant.emphasis.themes,
        weights=payload.weights,
        compensation_met=payload.compensation_met,
    )

    explanation = MatchExplanation(
        gates=gates,
        components=components,
        weights=payload.weights,
        matched_evidence=evidence,
        missing_requirements=missing,
        assumptions=[*gate_assumptions, *fit_assumptions],
        completeness_notes=comp_notes,
    )

    match_row = JobMatch(
        job_id=job.id,
        profile_id=payload.profile_id,
        eligible=eligible,
        score=fit_score,
        confidence=conf_score,
        confidence_label=conf_label,
        explanation_json=explanation.model_dump_json(),
    )
    db.add(match_row)

    if job.status in {JobStatus.DISCOVERED.value, JobStatus.PARSED.value}:
        job.status = JobStatus.SCORED.value

    db.flush()
    db.add(
        AuditEvent(
            actor="system",
            action="job_scored",
            entity_type="job_match",
            entity_id=str(match_row.id),
            metadata_json=json.dumps(
                {
                    "job_id": job.id,
                    "profile_id": payload.profile_id,
                    "eligible": eligible,
                    "score": fit_score,
                    "confidence": conf_score,
                }
            ),
        )
    )
    db.commit()
    db.refresh(match_row)
    return _to_out(match_row)


def list_matches(
    db: Session,
    job_id: int | None = None,
    profile_id: int | None = None,
) -> list[JobMatchOut]:
    stmt = select(JobMatch).order_by(JobMatch.scored_at.desc(), JobMatch.id.desc())
    if job_id is not None:
        stmt = stmt.where(JobMatch.job_id == job_id)
    if profile_id is not None:
        stmt = stmt.where(JobMatch.profile_id == profile_id)
    rows = db.scalars(stmt).all()
    return [_to_out(r) for r in rows]
