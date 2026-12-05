#!/usr/bin/env python3
"""Gera as versões WebP otimizadas das imagens do site (Fases 1 e 2).

Regras:
- Imagens com largura > 900 px ganham duas variantes para srcset:
  640 px e min(largura original, 1280 px).
- Imagens menores ganham uma única versão WebP no tamanho original.
- A logo ganha uma versão de 130 px (2x do tamanho exibido no site).
- Se o WebP ficar maior que o arquivo original, a versão é descartada.

Requer ImageMagick (`magick`) disponível no PATH.
"""
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parent.parent
IMAGES = ROOT / "assets" / "images"
QUALITY = 82
SMALL_WIDTH = 640
MAX_WIDTH = 1280
RESPONSIVE_MIN = 900
LOGO_NAME = "feline-logo.png"
LOGO_WIDTH = 130

# Imagens do carrossel do hotel: ganham também uma variante de 960 px,
# usada por telas móveis com DPR 2.
HERO_IMAGES = {
    "quarto-2-com-papel-de-parede-de-gatos-nichos-e-gramado-sintetico-af9e75a5.jpg",
    "quarto-4-com-janela-gramado-e-gatos-descansando-no-ambiente-d0de67a4.jpg",
    "quarto-7-com-papel-de-parede-de-gatos-nichos-e-janela-panoramica-1d8eeaab.jpg",
    "area-externa-telada-com-acesso-aos-quartos-do-hotel-4bc7347a.jpg",
}

# Usadas apenas como link (<a href>) ou não usadas no site: não gerar WebP.
SKIP_IMAGES = {
    "feline-closing-845aa1c7.png",
    "feline-health-549cafea.png",
    "feline-imagem-cacd24c6.png",
    "feline-shop-c6ba4ffe.jpg",
    "feline-sitter-5c594414.jpg",
    "logo-original-da-feline-4c12fac3.png",
}

EXTENSIONS = {".jpg", ".jpeg", ".png"}


def magick(*args: str) -> None:
    subprocess.run(["magick", *args], check=True)


def image_size(path: Path) -> tuple[int, int]:
    result = subprocess.check_output(
        ["magick", "identify", "-format", "%w %h", str(path)]
    )
    width, height = result.split()
    return int(width), int(height)


def image_width(path: Path) -> int:
    return image_size(path)[0]


def image_height(path: Path) -> int:
    return image_size(path)[1]


def encode(src: Path, dst: Path, width: int, quality: int = QUALITY) -> None:
    magick(
        str(src),
        "-auto-orient",
        "-strip",
        "-resize",
        f"{width}x>",
        "-quality",
        str(quality),
        "-define",
        "webp:method=6",
        str(dst),
    )


def main() -> int:
    if not IMAGES.is_dir():
        print(f"Pasta não encontrada: {IMAGES}", file=sys.stderr)
        return 1

    sources = sorted(
        p for p in IMAGES.iterdir() if p.suffix.lower() in EXTENSIONS
    )
    generated = 0
    skipped = 0

    for src in sources:
        if src.name.startswith("favicon") or src.name in SKIP_IMAGES:
            continue

        width = image_width(src)
        stem = src.stem

        if src.name == LOGO_NAME:
            dst = IMAGES / f"{stem}-{LOGO_WIDTH}.webp"
            encode(src, dst, LOGO_WIDTH, quality=88)
            generated += 1
            print(f"logo  {src.name} -> {dst.name} ({dst.stat().st_size // 1024} KB)")
            continue

        if width > RESPONSIVE_MIN:
            height = image_height(src)
            scale = min(1.0, MAX_WIDTH / max(width, height))
            large = round(width * scale)
            variants = {SMALL_WIDTH, large}
            if src.name in HERO_IMAGES and large > 960:
                variants.add(960)
            for variant in sorted(variants):
                dst = IMAGES / f"{stem}-{variant}.webp"
                encode(src, dst, variant)
                generated += 1
            names = ", ".join(f"{stem}-{v}.webp" for v in sorted(variants))
            print(f"resp  {src.name} -> {names}")
            continue

        dst = IMAGES / f"{stem}.webp"
        encode(src, dst, width)
        if dst.stat().st_size >= src.stat().st_size:
            dst.unlink()
            skipped += 1
            print(f"skip  {src.name} (WebP não ficou menor)")
        else:
            generated += 1
            print(f"single {src.name} -> {dst.name} ({dst.stat().st_size // 1024} KB)")

    print(f"\nConcluído: {generated} arquivos gerados, {skipped} mantidos como estavam.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
