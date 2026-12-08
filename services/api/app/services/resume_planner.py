import re
from collections import defaultdict

from sqlalchemy.orm import Session

from app.models.career import CareerFact
from app.schemas.resume import (
    EducationSection,
    ExperienceSection,
    ParsedJobDescription,
    ProjectSection,
    ResumeClaimItem,
    ResumeHeader,
    StructuredResumePlan,
)
from app.services.profiles import get_resolved_facts


def _score_fact(
    fact: CareerFact,
    jd_tokens: set[str],
    theme_tokens: set[str],
    order_rank: dict[int, int],
) -> tuple[int, int]:
    text_tokens = set(re.findall(r"[a-z0-9+#.]{2,}", fact.value.lower()))
    jd_overlap = len(text_tokens & jd_tokens)
    theme_overlap = len(text_tokens & theme_tokens)
    rank_bonus = 100 - order_rank[fact.id] if fact.id in order_rank else 0
    return (rank_bonus + jd_overlap * 3 + theme_overlap * 2, -fact.id)


def build_resume_plan(
    db: Session,
    variant_id: int,
    parsed_jd: ParsedJobDescription,
    max_projects: int | None = 3,
    max_skills: int | None = 18,
) -> tuple[StructuredResumePlan, dict[int, CareerFact]]:
    """Build a StructuredResumePlan strictly from user_verified facts allowed by the variant."""
    resolved = get_resolved_facts(db, variant_id)
    variant = resolved.variant
    facts_out = resolved.facts

    fact_ids = [f.id for f in facts_out]
    orm_facts = db.query(CareerFact).filter(CareerFact.id.in_(fact_ids)).all() if fact_ids else []
    facts_by_id: dict[int, CareerFact] = {f.id: f for f in orm_facts}

    jd_text = " ".join(
        [
            parsed_jd.title or "",
            *parsed_jd.responsibilities,
            *parsed_jd.required_skills,
            *parsed_jd.preferred_skills,
        ]
    ).lower()
    jd_tokens = set(re.findall(r"[a-z0-9+#.]{2,}", jd_text))
    theme_tokens = set(re.findall(r"[a-z0-9+#.]{2,}", " ".join(variant.emphasis.themes).lower()))
    order_rank = {fid: idx for idx, fid in enumerate(variant.emphasis.ordered_fact_ids)}

    # 1. Header (identity facts)
    identity_map: dict[str, CareerFact] = {}
    for f in facts_out:
        if f.category == "identity":
            identity_map[f.canonical_key] = facts_by_id[f.id]

    name_fact = identity_map.get("identity.name")
    header_ids = [f.id for f in identity_map.values()]
    header = ResumeHeader(
        name=name_fact.value if name_fact else "Candidate",
        email=identity_map["identity.email"].value if "identity.email" in identity_map else None,
        phone=identity_map["identity.phone"].value if "identity.phone" in identity_map else None,
        location=identity_map["identity.location"].value
        if "identity.location" in identity_map
        else (identity_map["identity.city"].value if "identity.city" in identity_map else None),
        website=identity_map["identity.website"].value
        if "identity.website" in identity_map
        else None,
        linkedin=identity_map["identity.linkedin"].value
        if "identity.linkedin" in identity_map
        else None,
        github=identity_map["identity.github"].value if "identity.github" in identity_map else None,
        source_fact_ids=header_ids,
    )

    # 2. Summary
    summary_facts = [facts_by_id[f.id] for f in facts_out if f.category == "summary"]
    summary_item: ResumeClaimItem | None = None
    if summary_facts:
        best_summary = max(
            summary_facts,
            key=lambda f: _score_fact(f, jd_tokens, theme_tokens, order_rank),
        )
        summary_item = ResumeClaimItem(
            text=best_summary.value,
            source_fact_ids=[best_summary.id],
            source_paths=[best_summary.source_path],
        )

    # 3. Skills (ranked by JD + variant emphasis)
    skill_facts = [facts_by_id[f.id] for f in facts_out if f.category == "skill"]
    skill_facts.sort(
        key=lambda f: _score_fact(f, jd_tokens, theme_tokens, order_rank),
        reverse=True,
    )
    selected_skills = skill_facts[:max_skills] if max_skills is not None else skill_facts
    skills = []
    for sf in selected_skills:
        m_grp = re.match(r"^skill\.([a-z0-9_]+)\[\d+\]\.", sf.canonical_key, re.I)
        grp_label = m_grp.group(1) if m_grp else None
        skills.append(
            ResumeClaimItem(
                text=sf.value,
                group=grp_label,
                source_fact_ids=[sf.id],
                source_paths=[sf.source_path],
            )
        )

    # 4. Experience grouped by index (experience[0], experience[1], ...)
    exp_groups: dict[str, list[CareerFact]] = defaultdict(list)
    for f in facts_out:
        if f.category == "experience":
            m = re.match(r"^(experience\[\d+\])\.", f.canonical_key)
            grp = m.group(1) if m else f"experience[{f.id}]"
            exp_groups[grp].append(facts_by_id[f.id])

    experience_sections: list[ExperienceSection] = []
    for grp_key in sorted(exp_groups.keys()):
        grp_facts = exp_groups[grp_key]
        by_suffix: dict[str, CareerFact] = {}
        bullets: list[ResumeClaimItem] = []
        for gf in grp_facts:
            suffix = gf.canonical_key.split(".", 1)[-1]
            if suffix.startswith("highlight") or suffix == "summary":
                bullets.append(
                    ResumeClaimItem(
                        text=gf.value,
                        source_fact_ids=[gf.id],
                        source_paths=[gf.source_path],
                    )
                )
            else:
                by_suffix[suffix] = gf

        company = by_suffix["company"].value if "company" in by_suffix else ""
        role = by_suffix["role"].value if "role" in by_suffix else ""
        if not company and not role:
            continue
        experience_sections.append(
            ExperienceSection(
                company=company,
                role=role,
                start_date=by_suffix["start_date"].value if "start_date" in by_suffix else None,
                end_date=by_suffix["end_date"].value if "end_date" in by_suffix else None,
                location=by_suffix["location"].value if "location" in by_suffix else None,
                bullets=bullets[:3],
                source_fact_ids=[gf.id for gf in grp_facts],
                source_paths=[gf.source_path for gf in grp_facts],
            )
        )

    # 5. Projects grouped by index, ranked by JD + emphasis, capped at top 3
    proj_groups: dict[str, list[CareerFact]] = defaultdict(list)
    for f in facts_out:
        if f.category == "project":
            m = re.match(r"^(project\[\d+\])\.", f.canonical_key)
            grp = m.group(1) if m else f"project[{f.id}]"
            proj_groups[grp].append(facts_by_id[f.id])

    scored_projects: list[tuple[int, ProjectSection]] = []
    for grp_key in sorted(proj_groups.keys()):
        grp_facts = proj_groups[grp_key]
        by_suffix = {}
        bullets = []
        keywords: list[str] = []
        for gf in grp_facts:
            suffix = gf.canonical_key.split(".", 1)[-1]
            if suffix.startswith("highlight"):
                bullets.append(
                    ResumeClaimItem(
                        text=gf.value,
                        source_fact_ids=[gf.id],
                        source_paths=[gf.source_path],
                    )
                )
            elif suffix.startswith("keyword"):
                keywords.append(gf.value)
            else:
                by_suffix[suffix] = gf
        proj_name = by_suffix["name"].value if "name" in by_suffix else ""
        if not proj_name:
            continue
        grp_score = sum(_score_fact(gf, jd_tokens, theme_tokens, order_rank)[0] for gf in grp_facts)
        scored_projects.append(
            (
                grp_score,
                ProjectSection(
                    name=proj_name,
                    description=by_suffix["description"].value
                    if "description" in by_suffix
                    else None,
                    url=by_suffix["url"].value if "url" in by_suffix else None,
                    keywords=keywords[:6],
                    bullets=bullets[:2],
                    source_fact_ids=[gf.id for gf in grp_facts],
                    source_paths=[gf.source_path for gf in grp_facts],
                ),
            )
        )
    scored_projects.sort(key=lambda pair: pair[0], reverse=True)
    selected_projects = (
        scored_projects[:max_projects] if max_projects is not None else scored_projects
    )
    project_sections = [proj for _, proj in selected_projects]

    # 6. Education grouped by index (keep primary degree first, max 1 if >1 for 1-page fit)
    edu_groups: dict[str, list[CareerFact]] = defaultdict(list)
    for f in facts_out:
        if f.category == "education":
            m = re.match(r"^(education\[\d+\])\.", f.canonical_key)
            grp = m.group(1) if m else f"education[{f.id}]"
            edu_groups[grp].append(facts_by_id[f.id])

    education_sections: list[EducationSection] = []
    for grp_key in sorted(edu_groups.keys()):
        grp_facts = edu_groups[grp_key]
        by_suffix = {gf.canonical_key.split(".", 1)[-1]: gf for gf in grp_facts}
        inst = by_suffix["institution"].value if "institution" in by_suffix else ""
        if not inst:
            continue
        education_sections.append(
            EducationSection(
                institution=inst,
                degree=by_suffix["degree"].value if "degree" in by_suffix else None,
                field=by_suffix["field"].value if "field" in by_suffix else None,
                start_date=by_suffix["start_date"].value if "start_date" in by_suffix else None,
                end_date=by_suffix["end_date"].value if "end_date" in by_suffix else None,
                source_fact_ids=[gf.id for gf in grp_facts],
                source_paths=[gf.source_path for gf in grp_facts],
            )
        )
    education_sections = education_sections[:1]

    # 7. Certifications grouped by index (1 line per certification, max 2)
    cert_groups: dict[str, list[CareerFact]] = defaultdict(list)
    for f in facts_out:
        if f.category == "certification":
            m = re.match(r"^(certification\[\d+\])\.", f.canonical_key)
            grp = m.group(1) if m else f"certification[{f.id}]"
            cert_groups[grp].append(facts_by_id[f.id])

    certifications: list[ResumeClaimItem] = []
    for grp_key in sorted(cert_groups.keys())[:2]:
        grp_facts = cert_groups[grp_key]
        by_suffix = {gf.canonical_key.split(".", 1)[-1]: gf for gf in grp_facts}
        c_name = by_suffix["name"].value if "name" in by_suffix else grp_facts[0].value
        c_issuer = by_suffix["issuer"].value if "issuer" in by_suffix else ""
        c_date = by_suffix["date"].value if "date" in by_suffix else ""
        label = c_name
        if c_issuer:
            label += f" ({c_issuer})"
        if c_date:
            label += f" — {c_date}"
        certifications.append(
            ResumeClaimItem(
                text=label,
                source_fact_ids=[gf.id for gf in grp_facts],
                source_paths=[gf.source_path for gf in grp_facts],
            )
        )

    plan = StructuredResumePlan(
        header=header,
        summary=summary_item,
        skills=skills,
        experience=experience_sections,
        projects=project_sections,
        education=education_sections,
        certifications=certifications,
    )
    return plan, facts_by_id
