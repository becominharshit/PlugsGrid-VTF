"""Sync verified benchmark JSON reports and PNG assets into web/public/ for Vercel."""

from __future__ import annotations

import argparse
import json
from pathlib import Path
import shutil

DEFAULT_REPO_ROOT: Path = Path(__file__).resolve().parents[1]
SAMPLE_DIFFICULTIES: tuple[str, ...] = ("easy", "medium", "hard")
SAMPLES_PER_DIFFICULTY: int = 2


def _select_representative_samples(
    manifest_tasks: list[dict[str, object]],
    already_selected: set[str],
) -> list[dict[str, object]]:
    """Pick 6 representative sample tasks (2 easy, 2 medium, 2 hard) covering task types & themes."""
    selected: list[dict[str, object]] = []
    seen_ids = set(already_selected)

    for tier in SAMPLE_DIFFICULTIES:
        tier_candidates = [
            entry
            for entry in manifest_tasks
            if str(entry.get("difficulty")) == tier
            and str(entry.get("task_id")) not in seen_ids
        ]
        chosen_for_tier: list[dict[str, object]] = []
        used_task_types: set[str] = set()
        used_themes: set[str] = set()

        for entry in tier_candidates:
            if len(chosen_for_tier) >= SAMPLES_PER_DIFFICULTY:
                break
            t_type = str(entry.get("task_type"))
            theme = str(entry.get("theme"))
            if t_type not in used_task_types and (
                not used_themes or theme not in used_themes
            ):
                chosen_for_tier.append(entry)
                used_task_types.add(t_type)
                used_themes.add(theme)

        if len(chosen_for_tier) < SAMPLES_PER_DIFFICULTY:
            chosen_ids = {str(item["task_id"]) for item in chosen_for_tier}
            for entry in tier_candidates:
                if len(chosen_for_tier) >= SAMPLES_PER_DIFFICULTY:
                    break
                if str(entry["task_id"]) not in chosen_ids:
                    chosen_for_tier.append(entry)
                    chosen_ids.add(str(entry["task_id"]))

        for entry in chosen_for_tier:
            seen_ids.add(str(entry["task_id"]))
            selected.append(entry)

    return selected


def sync_web_assets(repo_root: Path) -> dict[str, object]:
    """Copy report JSONs, failure gallery PNGs, and 6 representative samples to web/public/."""
    artifacts_dir = repo_root / "artifacts"
    dataset_images_dir = artifacts_dir / "dataset" / "images"
    dataset_manifest_path = artifacts_dir / "dataset" / "manifest.json"
    report_src = artifacts_dir / "report.json"
    mutation_src = artifacts_dir / "validation" / "mutation_report.json"
    rigor_src = artifacts_dir / "validation" / "rigor_audit.json"

    web_public_dir = repo_root / "web" / "public"
    web_data_dir = web_public_dir / "data"
    web_images_dir = web_public_dir / "images"

    web_data_dir.mkdir(parents=True, exist_ok=True)
    web_images_dir.mkdir(parents=True, exist_ok=True)

    if not report_src.is_file():
        raise FileNotFoundError(
            f"Expected benchmark report at {report_src}. Run `uv run vtf report` first."
        )

    shutil.copy2(report_src, web_data_dir / "report.json")
    report_data = json.loads(report_src.read_text(encoding="utf-8"))

    mutation_copied = False
    if mutation_src.is_file():
        shutil.copy2(mutation_src, web_data_dir / "mutation_report.json")
        mutation_copied = True

    rigor_copied = False
    if rigor_src.is_file():
        shutil.copy2(rigor_src, web_data_dir / "rigor_audit.json")
        rigor_copied = True

    copied_images: set[str] = set()
    missing_images: list[str] = []
    gallery_task_ids: set[str] = set()

    for item in report_data.get("failure_gallery", []):
        image_relpath = str(item.get("image_relpath", ""))
        task_id = str(item.get("task_id", ""))
        if task_id:
            gallery_task_ids.add(task_id)
        filename = Path(image_relpath).name if image_relpath else f"{task_id}.png"
        if not filename:
            continue
        src_img = dataset_images_dir / filename
        if src_img.is_file():
            shutil.copy2(src_img, web_images_dir / filename)
            copied_images.add(filename)
        else:
            missing_images.append(filename)

    sample_entries: list[dict[str, object]] = []
    if dataset_manifest_path.is_file():
        manifest_data = json.loads(dataset_manifest_path.read_text(encoding="utf-8"))
        manifest_tasks = manifest_data.get("tasks", [])
        sample_entries = _select_representative_samples(
            manifest_tasks=manifest_tasks,
            already_selected=gallery_task_ids,
        )
        for entry in sample_entries:
            image_relpath = str(entry.get("image_relpath", ""))
            filename = Path(image_relpath).name
            if not filename:
                continue
            src_img = dataset_images_dir / filename
            if src_img.is_file():
                shutil.copy2(src_img, web_images_dir / filename)
                copied_images.add(filename)
            else:
                missing_images.append(filename)

    summary: dict[str, object] = {
        "report_copied": True,
        "mutation_report_copied": mutation_copied,
        "rigor_audit_copied": rigor_copied,
        "gallery_and_sample_images_copied": len(copied_images),
        "representative_samples_selected": len(sample_entries),
        "missing_images": sorted(set(missing_images)),
    }
    return summary


def _parse_args() -> argparse.Namespace:
    """Parse CLI arguments for asset syncing."""
    parser = argparse.ArgumentParser(
        description="Sync PulseGrid VTF report JSONs and PNG charts into web/public/."
    )
    parser.add_argument(
        "--repo-root",
        type=Path,
        default=DEFAULT_REPO_ROOT,
        help="Repository root path containing artifacts/ and web/.",
    )
    return parser.parse_args()


def main() -> int:
    """CLI entry point for syncing static assets to web/public/."""
    args = _parse_args()
    summary = sync_web_assets(args.repo_root.resolve())
    print(
        f"Synced web assets: report={summary['report_copied']}, "
        f"mutation_report={summary['mutation_report_copied']}, "
        f"rigor_audit={summary['rigor_audit_copied']}, "
        f"images_copied={summary['gallery_and_sample_images_copied']} "
        f"(samples={summary['representative_samples_selected']}), "
        f"missing={len(summary['missing_images'])}."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
