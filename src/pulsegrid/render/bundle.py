"""Verified dataset bundle exporter for rendered PulseGrid VTF benchmarks."""

import json
from pathlib import Path

from pulsegrid.core.schemas import TaskRecord
from pulsegrid.render.chart_renderer import render_world_state


def _validate_safe_task_id(task_id: str) -> str:
    """Reject task IDs that could escape the target bundle directories."""
    if not task_id or "/" in task_id or "\\" in task_id or ".." in task_id:
        raise ValueError(f"Unsafe task_id for file export: '{task_id}'.")
    return task_id


def export_verified_bundle(
    tasks: list[TaskRecord],
    output_dir: Path,
) -> dict[str, object]:
    """Render, verify, and export a deterministic benchmark bundle with manifest.json."""
    root_dir = Path(output_dir)
    images_dir = root_dir / "images"
    world_states_dir = root_dir / "world_states"

    images_dir.mkdir(parents=True, exist_ok=True)
    world_states_dir.mkdir(parents=True, exist_ok=True)

    passed_entries: list[dict[str, object]] = []
    rejected_entries: list[dict[str, object]] = []

    for task in tasks:
        ws = task.world_state
        safe_task_id = _validate_safe_task_id(ws.task_id)
        render_out = render_world_state(ws)

        if not render_out.sanity.passed:
            rejected_entries.append(
                {
                    "task_id": safe_task_id,
                    "seed": ws.seed,
                    "difficulty": ws.difficulty,
                    "task_type": ws.task_type,
                    "theme": ws.theme,
                    "checks": dict(render_out.sanity.checks),
                    "failure_reasons": list(render_out.sanity.failure_reasons),
                }
            )
            continue

        image_path = images_dir / f"{safe_task_id}.png"
        image_path.write_bytes(render_out.png_bytes)

        world_state_path = world_states_dir / f"{safe_task_id}.json"
        world_state_json = json.dumps(
            ws.model_dump(mode="json"),
            indent=2,
            sort_keys=True,
            ensure_ascii=True,
        )
        world_state_path.write_text(f"{world_state_json}\n", encoding="utf-8")

        image_relpath = Path("images", f"{safe_task_id}.png").as_posix()
        passed_entries.append(
            {
                "task_id": safe_task_id,
                "seed": ws.seed,
                "difficulty": ws.difficulty,
                "task_type": ws.task_type,
                "theme": ws.theme,
                "twin_group_id": ws.twin_group_id,
                "twin_role": ws.twin_role,
                "world_state_sha256": task.world_state_sha256,
                "image_sha256": render_out.image_sha256,
                "image_relpath": image_relpath,
                "question": task.question,
                "ground_truth": task.ground_truth.model_dump(mode="json"),
            }
        )

    manifest: dict[str, object] = {
        "total_requested": len(tasks),
        "total_passed": len(passed_entries),
        "total_rejected": len(rejected_entries),
        "tasks": passed_entries,
        "rejected": rejected_entries,
    }

    manifest_path = root_dir / "manifest.json"
    manifest_json = json.dumps(
        manifest,
        indent=2,
        sort_keys=True,
        ensure_ascii=True,
    )
    manifest_path.write_text(f"{manifest_json}\n", encoding="utf-8")

    return manifest
