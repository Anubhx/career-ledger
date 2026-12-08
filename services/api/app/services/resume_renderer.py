import hashlib
import re
import shutil
import subprocess
import tempfile
import unicodedata
from datetime import UTC, datetime
from pathlib import Path

from docx import Document
from docx.document import Document as DocxDocument
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor
from pypdf import PdfReader
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import HRFlowable, Paragraph, SimpleDocTemplate, Spacer

from app.core.config import REPO_ROOT
from app.schemas.resume import PdfTextCheckReport, StructuredResumePlan

RESUMES_DIR = REPO_ROOT / "data" / "resumes"
TEMPLATES_DIR = Path(__file__).resolve().parent.parent / "templates"


def _tex_esc(text: str) -> str:
    replacements = [
        ("\\", r"\textbackslash{}"),
        ("&", r"\&"),
        ("%", r"\%"),
        ("$", r"\$"),
        ("#", r"\#"),
        ("_", r"\_"),
        ("{", r"\{"),
        ("}", r"\}"),
        ("~", r"\textasciitilde{}"),
        ("^", r"\textasciicircum{}"),
    ]
    out = text
    for old, new in replacements:
        out = out.replace(old, new)
    return out


def _build_latex_source(plan: StructuredResumePlan) -> str:
    lines: list[str] = [
        r"\documentclass{resume}",
        r"\usepackage[left=0.38in,top=0.18in,right=0.38in,bottom=0.18in]{geometry}",
        r"\hyphenpenalty=10000",
        r"\exhyphenpenalty=10000",
        r"\sloppy",
        r"\def\namesize{\Large}",
        r"\def\nameskip{\smallskip}",
        r"\def\addressskip{\smallskip}",
        r"\def\sectionskip{\smallskip}",
        r"\def\sectionlineskip{\smallskip}",
        r"\hypersetup{colorlinks=true,urlcolor=[rgb]{0.05,0.25,0.65},linkcolor=[rgb]{0.05,0.25,0.65}}",
        f"\\name{{{_tex_esc(plan.header.name)}}}",
    ]

    line1 = [_tex_esc(p) for p in (plan.header.location, plan.header.phone, plan.header.email) if p]
    sep = r" \\ "
    if line1:
        lines.append(f"\\address{{{sep.join(line1)}}}")

    line2 = [
        f"\\href{{{_tex_esc(p)}}}{{{_tex_esc(p.removeprefix('https://').removeprefix('http://').rstrip('/'))}}}"
        for p in (plan.header.website, plan.header.linkedin, plan.header.github)
        if p
    ]
    if line2:
        lines.append(f"\\address{{{sep.join(line2)}}}")

    lines.extend([r"\begin{document}", r"\small"])

    if plan.summary:
        lines.extend(
            [
                r"\vspace{-0.6em}",
                r"\begin{rSection}{SUMMARY}",
                r"\vspace{-0.5em}",
                f"{{{_tex_esc(plan.summary.text)}}}",
                r"\end{rSection}",
            ]
        )

    if plan.skills:
        lines.extend(
            [
                r"\vspace{-0.8em}",
                r"\begin{rSection}{SKILLS}",
                r"\vspace{-0.5em}",
            ]
        )
        grouped: dict[str, list[str]] = {}
        for s in plan.skills:
            lbl = (s.group or "Core Skills").replace("_", " ").title()
            lbl = (
                lbl.replace("Product Uiux", "Product & UI/UX")
                .replace("Software Engineering", "Software Engineering")
                .replace("Agentic Ai", "Agentic AI & ML")
            )
            grouped.setdefault(lbl, []).append(_tex_esc(s.text))
        if len(grouped) > 1 or "Core Skills" not in grouped:
            skill_lines = [
                f"\\textbf{{{_tex_esc(lbl)}:}} {', '.join(items)}" for lbl, items in grouped.items()
            ]
            lines.append("\\\\\n".join(skill_lines))
        else:
            lines.append(", ".join(_tex_esc(s.text) for s in plan.skills))
        lines.append(r"\end{rSection}")

    if plan.experience:
        lines.extend(
            [
                r"\vspace{-0.8em}",
                r"\begin{rSection}{EXPERIENCE}",
                r"\vspace{-0.5em}",
            ]
        )
        for exp in plan.experience:
            dates = " -- ".join(d for d in (exp.start_date, exp.end_date) if d)
            lines.append(f"\\textbf{{{_tex_esc(exp.role)}}} \\hfill {_tex_esc(dates)}\\\\")
            loc_str = f" \\hfill \\textit{{{_tex_esc(exp.location)}}}" if exp.location else ""
            lines.append(f"{_tex_esc(exp.company)}{loc_str}")
            if exp.bullets:
                lines.append(r"\begin{itemize}")
                lines.append(r"\itemsep -2.5pt {}")
                for b in exp.bullets:
                    lines.append(f"\\item {_tex_esc(b.text)}")
                lines.append(r"\end{itemize}")
            lines.append(r"\vspace{-0.3em}")
        lines.append(r"\end{rSection}")

    if plan.projects:
        lines.extend(
            [
                r"\vspace{-0.8em}",
                r"\begin{rSection}{SELECTED PROJECTS}",
                r"\vspace{-0.5em}",
            ]
        )
        for proj in plan.projects:
            link_tex = ""
            if proj.url:
                low_url = proj.url.lower()
                link_label = (
                    "Behance Case Study"
                    if "behance.net" in low_url
                    else ("GitHub" if "github.com" in low_url else "Live Link")
                )
                link_tex = f" \\hfill \\href{{{_tex_esc(proj.url)}}}{{{link_label}}}"
            lines.append(f"\\textbf{{{_tex_esc(proj.name)}}}{link_tex}\\\\")
            if proj.keywords:
                lines.append(f"\\textit{{{', '.join(_tex_esc(k) for k in proj.keywords)}}}\\\\")
            if proj.bullets:
                lines.append(r"\begin{itemize}")
                lines.append(r"\itemsep -2.5pt {}")
                for b in proj.bullets[:2]:
                    lines.append(f"\\item {_tex_esc(b.text)}")
                lines.append(r"\end{itemize}")
            elif proj.description:
                lines.append(f"{_tex_esc(proj.description)}\\\\")
            lines.append(r"\vspace{-0.3em}")
        lines.append(r"\end{rSection}")

    if plan.education or plan.certifications:
        lines.extend(
            [
                r"\vspace{-0.8em}",
                r"\begin{rSection}{EDUCATION \& CERTIFICATIONS}",
                r"\vspace{-0.5em}",
            ]
        )
        for edu in plan.education:
            dates = " -- ".join(d for d in (edu.start_date, edu.end_date) if d)
            deg_parts = ", ".join(p for p in (edu.degree, edu.field, edu.institution) if p)
            lines.append(f"\\textbf{{{_tex_esc(deg_parts)}}} \\hfill {_tex_esc(dates)}\\\\")
        for cert in plan.certifications[:2]:
            lines.append(f"\\textbf{{{_tex_esc(cert.text)}}}\\\\")
        lines.append(r"\end{rSection}")

    lines.append(r"\end{document}")
    return "\n".join(lines)


def render_latex_pdf(plan: StructuredResumePlan, out_path: Path) -> tuple[str, str]:
    """Compile crisp 1-page PDF via Tectonic + resume.cls, falling back to ReportLab."""
    tectonic_bin = shutil.which("tectonic")
    cls_file = TEMPLATES_DIR / "resume.cls"
    if not tectonic_bin or not cls_file.exists():
        return render_pdf(plan, out_path)

    tex_source = _build_latex_source(plan)
    try:
        with tempfile.TemporaryDirectory() as tmpdir:
            tmp_path = Path(tmpdir)
            shutil.copy2(cls_file, tmp_path / "resume.cls")
            tex_file = tmp_path / "resume.tex"
            tex_file.write_text(tex_source, encoding="utf-8")
            subprocess.run(
                [tectonic_bin, str(tex_file)],
                cwd=str(tmp_path),
                check=True,
                capture_output=True,
                text=True,
                timeout=45,
            )
            compiled_pdf = tmp_path / "resume.pdf"
            if compiled_pdf.exists():
                out_path.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(compiled_pdf, out_path)
                digest = hashlib.sha256(out_path.read_bytes()).hexdigest()
                return str(out_path.relative_to(REPO_ROOT)), digest
    except Exception:
        pass

    return render_pdf(plan, out_path)


def _slug(value: str, fallback: str = "Generic") -> str:
    cleaned = re.sub(r"[^A-Za-z0-9]+", "_", value.strip()).strip("_")
    return cleaned or fallback


def build_resume_filepath(
    candidate_name: str,
    variant_name: str,
    company_name: str | None,
    version: int,
    fmt: str,
) -> Path:
    RESUMES_DIR.mkdir(parents=True, exist_ok=True)
    date_str = datetime.now(UTC).strftime("%Y-%m-%d")
    name_slug = _slug(candidate_name, "Candidate")
    var_slug = _slug(variant_name, "Profile")
    comp_slug = _slug(company_name or "Generic", "Generic")
    filename = f"{name_slug}_{var_slug}_{comp_slug}_{date_str}_v{version:02d}.{fmt}"
    return RESUMES_DIR / filename


def _add_bottom_border(paragraph: object) -> None:
    p_pr = paragraph._p.get_or_add_pPr()  # type: ignore[attr-defined]
    p_bdr = OxmlElement("w:pBdr")
    bottom = OxmlElement("w:bottom")
    bottom.set(qn("w:val"), "single")
    bottom.set(qn("w:sz"), "6")
    bottom.set(qn("w:space"), "2")
    bottom.set(qn("w:color"), "D9D7CE")
    p_bdr.append(bottom)
    p_pr.append(p_bdr)


def _add_docx_heading(doc: DocxDocument, title: str) -> None:
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(10)
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.keep_with_next = True
    run = p.add_run(title)
    run.bold = True
    run.font.name = "Calibri"
    run.font.size = Pt(10.5)
    run.font.color.rgb = RGBColor(0x1B, 0x1E, 0x1C)
    _add_bottom_border(p)


def render_docx(plan: StructuredResumePlan, out_path: Path) -> tuple[str, str]:
    """Render an ATS-safe, one-column DOCX resume and return (rel_path, sha256)."""
    doc = Document()
    for section in doc.sections:
        section.top_margin = Inches(0.6)
        section.bottom_margin = Inches(0.6)
        section.left_margin = Inches(0.65)
        section.right_margin = Inches(0.65)

    # Header
    h_name = doc.add_paragraph()
    h_name.paragraph_format.space_after = Pt(2)
    r_name = h_name.add_run(plan.header.name)
    r_name.bold = True
    r_name.font.name = "Calibri"
    r_name.font.size = Pt(16)
    r_name.font.color.rgb = RGBColor(0x1B, 0x1E, 0x1C)

    contact_parts = [
        p
        for p in (
            plan.header.location,
            plan.header.email,
            plan.header.phone,
            plan.header.linkedin,
            plan.header.github,
            plan.header.website,
        )
        if p
    ]
    if contact_parts:
        h_contact = doc.add_paragraph()
        h_contact.paragraph_format.space_after = Pt(6)
        r_c = h_contact.add_run(" | ".join(contact_parts))
        r_c.font.name = "Calibri"
        r_c.font.size = Pt(9.5)
        r_c.font.color.rgb = RGBColor(0x5A, 0x64, 0x60)

    if plan.summary:
        _add_docx_heading(doc, "SUMMARY")
        p_sum = doc.add_paragraph()
        p_sum.paragraph_format.space_after = Pt(4)
        r_sum = p_sum.add_run(plan.summary.text)
        r_sum.font.name = "Calibri"
        r_sum.font.size = Pt(10)

    if plan.skills:
        _add_docx_heading(doc, "SKILLS")
        p_sk = doc.add_paragraph()
        p_sk.paragraph_format.space_after = Pt(4)
        r_sk = p_sk.add_run(", ".join(s.text for s in plan.skills))
        r_sk.font.name = "Calibri"
        r_sk.font.size = Pt(10)

    if plan.experience:
        _add_docx_heading(doc, "EXPERIENCE")
        for exp in plan.experience:
            p_exp = doc.add_paragraph()
            p_exp.paragraph_format.space_before = Pt(4)
            p_exp.paragraph_format.space_after = Pt(2)
            p_exp.paragraph_format.keep_with_next = True
            r_role = p_exp.add_run(f"{exp.role} — {exp.company}")
            r_role.bold = True
            r_role.font.name = "Calibri"
            r_role.font.size = Pt(10.5)
            date_bits = [d for d in (exp.start_date, exp.end_date) if d]
            if date_bits or exp.location:
                meta = " | ".join(
                    [
                        " - ".join(date_bits) if date_bits else "",
                        exp.location or "",
                    ]
                ).strip(" |")
                if meta:
                    r_meta = p_exp.add_run(f" ({meta})")
                    r_meta.font.name = "Calibri"
                    r_meta.font.size = Pt(9.5)
                    r_meta.font.color.rgb = RGBColor(0x5A, 0x64, 0x60)
            for bullet in exp.bullets:
                pb = doc.add_paragraph(style="List Bullet")
                pb.paragraph_format.space_after = Pt(2)
                rb = pb.add_run(bullet.text)
                rb.font.name = "Calibri"
                rb.font.size = Pt(10)

    if plan.projects:
        _add_docx_heading(doc, "PROJECTS")
        for proj in plan.projects:
            p_pr = doc.add_paragraph()
            p_pr.paragraph_format.space_before = Pt(4)
            p_pr.paragraph_format.space_after = Pt(2)
            r_pr = p_pr.add_run(proj.name)
            r_pr.bold = True
            r_pr.font.name = "Calibri"
            r_pr.font.size = Pt(10.5)
            if proj.description:
                r_desc = p_pr.add_run(f": {proj.description}")
                r_desc.font.name = "Calibri"
                r_desc.font.size = Pt(10)
            for bullet in proj.bullets:
                pb = doc.add_paragraph(style="List Bullet")
                pb.paragraph_format.space_after = Pt(2)
                rb = pb.add_run(bullet.text)
                rb.font.name = "Calibri"
                rb.font.size = Pt(10)

    if plan.education:
        _add_docx_heading(doc, "EDUCATION")
        for edu in plan.education:
            p_ed = doc.add_paragraph()
            p_ed.paragraph_format.space_after = Pt(2)
            parts = [
                p
                for p in (
                    edu.institution,
                    edu.degree,
                    edu.field,
                    " - ".join(d for d in (edu.start_date, edu.end_date) if d),
                )
                if p
            ]
            r_ed = p_ed.add_run(" | ".join(parts))
            r_ed.font.name = "Calibri"
            r_ed.font.size = Pt(10)

    if plan.certifications:
        _add_docx_heading(doc, "CERTIFICATIONS")
        for cert in plan.certifications:
            pc = doc.add_paragraph(style="List Bullet")
            pc.paragraph_format.space_after = Pt(2)
            rc = pc.add_run(cert.text)
            rc.font.name = "Calibri"
            rc.font.size = Pt(10)

    doc.save(str(out_path))
    digest = hashlib.sha256(out_path.read_bytes()).hexdigest()
    return str(out_path.relative_to(REPO_ROOT)), digest


def _esc(text: str) -> str:
    return text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def render_pdf(plan: StructuredResumePlan, out_path: Path) -> tuple[str, str]:
    """Render an ATS-safe, one-column selectable PDF resume and return (rel_path, sha256)."""
    styles = getSampleStyleSheet()
    name_style = ParagraphStyle(
        "ResumeName",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=15,
        leading=18,
        spaceAfter=3,
    )
    meta_style = ParagraphStyle(
        "ResumeMeta",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=9,
        leading=12,
        spaceAfter=6,
    )
    section_style = ParagraphStyle(
        "ResumeSection",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=9.5,
        leading=12,
        spaceBefore=6,
        spaceAfter=2,
    )
    body_style = ParagraphStyle(
        "ResumeBody",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=9,
        leading=11.5,
        spaceAfter=2,
    )
    bullet_style = ParagraphStyle(
        "ResumeBullet",
        parent=body_style,
        leftIndent=10,
        spaceAfter=1.5,
    )

    story: list[object] = [Paragraph(_esc(plan.header.name), name_style)]
    contact_parts = [
        p
        for p in (
            plan.header.location,
            plan.header.email,
            plan.header.phone,
            plan.header.linkedin,
            plan.header.github,
            plan.header.website,
        )
        if p
    ]
    if contact_parts:
        story.append(Paragraph(_esc(" | ".join(contact_parts)), meta_style))

    def add_section_header(title: str) -> None:
        story.append(Paragraph(_esc(title), section_style))
        story.append(HRFlowable(width="100%", thickness=0.5, color="#D9D7CE"))
        story.append(Spacer(1, 3))

    if plan.summary:
        add_section_header("SUMMARY")
        story.append(Paragraph(_esc(plan.summary.text), body_style))

    if plan.skills:
        add_section_header("SKILLS")
        story.append(Paragraph(_esc(", ".join(s.text for s in plan.skills)), body_style))

    if plan.experience:
        add_section_header("EXPERIENCE")
        for exp in plan.experience:
            date_bits = [d for d in (exp.start_date, exp.end_date) if d]
            meta = " | ".join(
                [
                    " - ".join(date_bits) if date_bits else "",
                    exp.location or "",
                ]
            ).strip(" |")
            header_line = f"<b>{_esc(exp.role)} — {_esc(exp.company)}</b>"
            if meta:
                header_line += f" ({_esc(meta)})"
            story.append(Paragraph(header_line, body_style))
            for bullet in exp.bullets:
                story.append(Paragraph(f"• {_esc(bullet.text)}", bullet_style))

    if plan.projects:
        add_section_header("PROJECTS")
        for proj in plan.projects:
            line = f"<b>{_esc(proj.name)}</b>"
            if proj.description:
                line += f": {_esc(proj.description)}"
            story.append(Paragraph(line, body_style))
            for bullet in proj.bullets:
                story.append(Paragraph(f"• {_esc(bullet.text)}", bullet_style))

    if plan.education:
        add_section_header("EDUCATION")
        for edu in plan.education:
            parts = [
                p
                for p in (
                    edu.institution,
                    edu.degree,
                    edu.field,
                    " - ".join(d for d in (edu.start_date, edu.end_date) if d),
                )
                if p
            ]
            story.append(Paragraph(_esc(" | ".join(parts)), body_style))

    if plan.certifications:
        add_section_header("CERTIFICATIONS")
        for cert in plan.certifications:
            story.append(Paragraph(f"• {_esc(cert.text)}", bullet_style))

    pdf_doc = SimpleDocTemplate(
        str(out_path),
        pagesize=letter,
        topMargin=0.45 * inch,
        bottomMargin=0.45 * inch,
        leftMargin=0.55 * inch,
        rightMargin=0.55 * inch,
    )
    pdf_doc.build(story)
    digest = hashlib.sha256(out_path.read_bytes()).hexdigest()
    return str(out_path.relative_to(REPO_ROOT)), digest


def verify_pdf_text_extraction(
    pdf_path: Path,
    plan: StructuredResumePlan,
) -> PdfTextCheckReport:
    """Extract text from generated PDF and verify structured source fields are readable."""
    reader = PdfReader(str(pdf_path))
    extracted = "\n".join(page.extract_text() or "" for page in reader.pages)
    nfkc = unicodedata.normalize("NFKC", extracted)
    dehyphenated = re.sub(r"-\s*\n\s*", "", nfkc)
    normalized = re.sub(r"\s+", " ", dehyphenated).lower()
    compact_normalized = normalized.replace(" ", "")

    expected_tokens: list[str] = [plan.header.name]
    for skill in plan.skills:
        expected_tokens.append(skill.text)
    for exp in plan.experience:
        if exp.company:
            expected_tokens.append(exp.company)
        if exp.role:
            expected_tokens.append(exp.role)
        if exp.start_date:
            expected_tokens.append(exp.start_date)
        if exp.end_date:
            expected_tokens.append(exp.end_date)
    for edu in plan.education:
        if edu.institution:
            expected_tokens.append(edu.institution)

    missing: list[str] = []
    for tok in expected_tokens:
        if not tok:
            continue
        norm_tok = re.sub(r"\s+", " ", unicodedata.normalize("NFKC", tok)).lower()
        if norm_tok not in normalized and norm_tok.replace(" ", "") not in compact_normalized:
            missing.append(tok)
    page_count = len(reader.pages)
    return PdfTextCheckReport(
        passed=len(missing) == 0 and len(extracted.strip()) > 0 and page_count <= 2,
        page_count=page_count,
        missing_tokens=missing,
        extracted_char_count=len(extracted),
    )
