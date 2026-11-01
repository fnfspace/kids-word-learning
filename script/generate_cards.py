"""Generate flash-card images from the versioned master word lists."""

from __future__ import annotations

import argparse
import csv
import re
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont


ROOT_DIR = Path(__file__).resolve().parent.parent
OUTPUT_DIR = Path(__file__).resolve().parent / "cards"
VERSION_CONFIG = {
    "1": {
        "master": ROOT_DIR / "master_week-1-12_v1.txt",
    },
    "2": {
        "master": ROOT_DIR / "master_week-1-8_v2.txt",
    },
    "3": {
        "master": ROOT_DIR / "master_week-1-6_v3.txt",
    },
}

BACKGROUND = (255, 255, 255)
TEXT_COLOR = (30, 42, 56)
CARD_SIZE = (1600, 900)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Create versioned Korean word flash-card PNG files."
    )
    parser.add_argument(
        "--version",
        choices=("1", "2", "3", "all"),
        default="all",
        help="Version to generate. Default: all",
    )
    parser.add_argument(
        "--week",
        type=int,
        help="Generate only one week, for example --week 3.",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=OUTPUT_DIR,
        help="Output directory. Default: script/cards",
    )
    return parser.parse_args()


def get_display_word(word: str) -> str:
    return re.sub(r"\(.*?\)", "", word).strip()


def get_font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    font_candidates = (
        Path("C:/Windows/Fonts/malgunbd.ttf"),
        Path("C:/Windows/Fonts/malgun.ttf"),
        Path("C:/Windows/Fonts/gulim.ttc"),
        Path("/usr/share/fonts/truetype/nanum/NanumGothicBold.ttf"),
    )
    for font_path in font_candidates:
        if font_path.exists():
            return ImageFont.truetype(str(font_path), size)
    return ImageFont.load_default()


def draw_card(display_word: str, version: str) -> Image.Image:
    card = Image.new("RGB", CARD_SIZE, BACKGROUND)
    draw = ImageDraw.Draw(card)

    font_size = 240
    font = get_font(font_size)
    while font_size > 80:
        bounds = draw.textbbox((0, 0), display_word, font=font)
        if bounds[2] - bounds[0] <= 1000 and bounds[3] - bounds[1] <= 420:
            break
        font_size -= 10
        font = get_font(font_size)

    bounds = draw.textbbox((0, 0), display_word, font=font)
    text_width = bounds[2] - bounds[0]
    text_height = bounds[3] - bounds[1]
    text_x = (CARD_SIZE[0] - text_width) // 2
    text_y = (CARD_SIZE[1] - text_height) // 2 - bounds[1]
    draw.text((text_x, text_y), display_word, fill=TEXT_COLOR, font=font)
    return card


def read_words(master_path: Path) -> list[list[str]]:
    lines = master_path.read_text(encoding="utf-8").splitlines()
    return [
        [word.strip() for word in line.split(",") if word.strip()]
        for line in lines
        if line.strip()
    ]


def safe_name(word: str) -> str:
    name = re.sub(r"[()]", "", word).strip()
    return re.sub(r"[\\/:*?\"<>|]", "_", name)


def generate_version(version: str, output_dir: Path, selected_week: int | None) -> int:
    config = VERSION_CONFIG[version]
    all_weeks = read_words(config["master"])
    version_dir = output_dir / f"v{version}"
    manifest_rows: list[dict[str, str]] = []
    generated = 0

    for week_index, words in enumerate(all_weeks, start=1):
        if selected_week is not None and week_index != selected_week:
            continue

        week_name = f"Week{week_index:02d}"
        week_dir = version_dir / week_name
        week_dir.mkdir(parents=True, exist_ok=True)

        for word_index, word in enumerate(words, start=1):
            display_word = get_display_word(word)
            filename = f"v{version}_{week_name}_{word_index:02d}_{safe_name(word)}.png"
            output_path = week_dir / filename
            draw_card(display_word, version).save(output_path, "PNG")
            manifest_rows.append(
                {
                    "version": f"v{version}",
                    "week": week_name,
                    "order": str(word_index),
                    "source_word": word,
                    "display_word": display_word,
                    "file": str(output_path.relative_to(output_dir)).replace("\\", "/"),
                }
            )
            generated += 1

    if manifest_rows:
        version_dir.mkdir(parents=True, exist_ok=True)
        manifest_path = version_dir / "manifest.csv"
        with manifest_path.open("w", encoding="utf-8-sig", newline="") as manifest_file:
            writer = csv.DictWriter(manifest_file, fieldnames=manifest_rows[0].keys())
            writer.writeheader()
            writer.writerows(manifest_rows)

    return generated


def main() -> None:
    args = parse_args()
    versions = ("1", "2", "3") if args.version == "all" else (args.version,)
    total = sum(generate_version(version, args.output, args.week) for version in versions)
    print(f"Generated {total} card image(s) in {args.output.resolve()}")


if __name__ == "__main__":
    main()