import re

from app.models.career import CareerFact, VerifiedStatus
from app.schemas.resume import ClaimValidationReport, ResumeClaimItem, StructuredResumePlan

_NUMERIC_OR_DATE_RE = re.compile(r"\b\d+(?:[.,:/-]\d+)*%?\b")


_WORD_RE = re.compile(r"[a-z0-9][a-z0-9+#.]*")

# Words a rewrite may add without claiming anything new: glue, and plain "I made it" verbs.
_FREE_WORDS = (
    "a an and are as at be by for from in into is it its of on or that the their this to "
    "was were which while with within via using use used build built create developed"
)


def _stem(word: str) -> str:
    """Enough that "APIs" matches "API" and "scheduling" matches "schedule"."""
    word = word.rstrip(".")
    for suffix in ("ing", "ed", "es", "s"):
        if word.endswith(suffix) and len(word) - len(suffix) >= 3:
            word = word[: -len(suffix)]
            break
    word = word.removesuffix("e")
    if len(word) > 3 and word[-1] == word[-2]:
        word = word[:-1]
    return word


def unsupported_terms(text: str, source: str) -> list[str]:
    """Words in `text` that neither the source facts nor plain rewording account for."""
    known = {_stem(w) for w in _WORD_RE.findall(f"{source} {_FREE_WORDS}".lower())}
    return sorted({w.rstrip(".") for w in _WORD_RE.findall(text.lower()) if _stem(w) not in known})


class ClaimValidationError(ValueError):
    """Raised when a generated resume contains unverified or invented claims."""

    def __init__(self, report: ClaimValidationReport) -> None:
        self.report = report
        super().__init__("; ".join(report.errors))


def _extract_numeric_tokens(text: str) -> set[str]:
    return set(_NUMERIC_OR_DATE_RE.findall(text))


def _validate_claim_item(
    label: str,
    item: ResumeClaimItem,
    verified_facts: dict[int, CareerFact],
    errors: list[str],
    traced_ids: set[int],
) -> None:
    if not item.source_fact_ids:
        errors.append(f"{label}: missing source_fact_ids.")
        return

    source_texts: list[str] = []
    for fid in item.source_fact_ids:
        fact = verified_facts.get(fid)
        if fact is None:
            errors.append(f"{label}: references unknown career_fact id={fid}.")
            continue
        if fact.verified_status != VerifiedStatus.USER_VERIFIED.value:
            errors.append(
                f"{label}: fact id={fid} has status '{fact.verified_status}', "
                "must be 'user_verified'."
            )
            continue
        traced_ids.add(fid)
        source_texts.append(fact.value)

    if not source_texts:
        return

    combined_source = " ".join(source_texts)
    claim_nums = _extract_numeric_tokens(item.text)
    source_nums = _extract_numeric_tokens(combined_source)
    invented_nums = claim_nums - source_nums
    if invented_nums:
        errors.append(
            f"{label}: contains numeric/date tokens {sorted(invented_nums)} "
            f"not present in source facts {item.source_fact_ids}."
        )
    unknown = unsupported_terms(item.text, combined_source)
    if unknown:
        errors.append(
            f"{label}: contains words {unknown} not present in source facts {item.source_fact_ids}."
        )


def validate_resume_claims(
    plan: StructuredResumePlan,
    verified_facts: dict[int, CareerFact],
) -> ClaimValidationReport:
    """Deterministically verify every claim, employer, date, and metric against career_facts."""
    errors: list[str] = []
    traced_ids: set[int] = set()
    checked_claims = 0

    if not plan.header.source_fact_ids:
        errors.append("header: missing source_fact_ids.")
    else:
        for fid in plan.header.source_fact_ids:
            fact = verified_facts.get(fid)
            if fact is None or fact.verified_status != VerifiedStatus.USER_VERIFIED.value:
                errors.append(f"header: unverified or unknown fact id={fid}.")
            else:
                traced_ids.add(fid)

    if plan.summary is not None:
        checked_claims += 1
        _validate_claim_item("summary", plan.summary, verified_facts, errors, traced_ids)

    for idx, skill in enumerate(plan.skills):
        checked_claims += 1
        _validate_claim_item(f"skills[{idx}]", skill, verified_facts, errors, traced_ids)

    for idx, exp in enumerate(plan.experience):
        checked_claims += 1
        if not exp.source_fact_ids:
            errors.append(f"experience[{idx}]: missing source_fact_ids.")
        else:
            src_vals: list[str] = []
            for fid in exp.source_fact_ids:
                fact = verified_facts.get(fid)
                if fact is None or fact.verified_status != VerifiedStatus.USER_VERIFIED.value:
                    errors.append(f"experience[{idx}]: unverified or unknown fact id={fid}.")
                else:
                    traced_ids.add(fid)
                    src_vals.append(fact.value)
            joined = " ".join(src_vals)
            for field_name, field_val in (
                ("company", exp.company),
                ("role", exp.role),
                ("start_date", exp.start_date),
                ("end_date", exp.end_date),
            ):
                if field_val and field_val not in joined:
                    errors.append(
                        f"experience[{idx}].{field_name} ('{field_val}') "
                        "not supported by source facts."
                    )

        for b_idx, bullet in enumerate(exp.bullets):
            checked_claims += 1
            _validate_claim_item(
                f"experience[{idx}].bullets[{b_idx}]",
                bullet,
                verified_facts,
                errors,
                traced_ids,
            )

    for idx, proj in enumerate(plan.projects):
        checked_claims += 1
        if not proj.source_fact_ids:
            errors.append(f"projects[{idx}]: missing source_fact_ids.")
        else:
            for fid in proj.source_fact_ids:
                fact = verified_facts.get(fid)
                if fact is None or fact.verified_status != VerifiedStatus.USER_VERIFIED.value:
                    errors.append(f"projects[{idx}]: unverified or unknown fact id={fid}.")
                else:
                    traced_ids.add(fid)
        for b_idx, bullet in enumerate(proj.bullets):
            checked_claims += 1
            _validate_claim_item(
                f"projects[{idx}].bullets[{b_idx}]",
                bullet,
                verified_facts,
                errors,
                traced_ids,
            )

    for idx, edu in enumerate(plan.education):
        checked_claims += 1
        if not edu.source_fact_ids:
            errors.append(f"education[{idx}]: missing source_fact_ids.")
        else:
            src_vals = []
            for fid in edu.source_fact_ids:
                fact = verified_facts.get(fid)
                if fact is None or fact.verified_status != VerifiedStatus.USER_VERIFIED.value:
                    errors.append(f"education[{idx}]: unverified or unknown fact id={fid}.")
                else:
                    traced_ids.add(fid)
                    src_vals.append(fact.value)
            joined = " ".join(src_vals)
            for field_name, field_val in (
                ("institution", edu.institution),
                ("degree", edu.degree),
                ("start_date", edu.start_date),
                ("end_date", edu.end_date),
            ):
                if field_val and field_val not in joined:
                    errors.append(
                        f"education[{idx}].{field_name} ('{field_val}') "
                        "not supported by source facts."
                    )

    for idx, cert in enumerate(plan.certifications):
        checked_claims += 1
        _validate_claim_item(f"certifications[{idx}]", cert, verified_facts, errors, traced_ids)

    return ClaimValidationReport(
        passed=len(errors) == 0,
        errors=errors,
        checked_claims=checked_claims,
        traced_fact_ids=sorted(traced_ids),
    )
