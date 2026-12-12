#!/usr/bin/env python3
"""Gera as imagens de compartilhamento do site (Open Graph e Twitter/X).

Cada página recebe dois JPEGs:
- 1200 x 630 px para og:image (WhatsApp, Facebook, LinkedIn, Telegram etc.);
- 1200 x 675 px para twitter:image (card grande do X/Twitter).

As imagens são montadas em HTML/CSS com as fontes, cores e fotografias já
existentes no repositório, renderizadas no Chrome headless e comprimidas com
ImageMagick.

O conteúdo principal fica dentro de um cartão central de 600 px, que permanece
visível quando o WhatsApp recorta a imagem em um quadrado de 630 x 630 px.

Requer Google Chrome (ou Chromium) e ImageMagick (`magick`) no PATH.
"""
from __future__ import annotations

import base64
import shutil
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
IMAGES = ROOT / "assets" / "images"
FONTS = ROOT / "assets" / "fonts"
OUTPUT = IMAGES / "compartilhamento"

SIZES = (
    ("1200x630", 1200, 630),
    ("1200x675", 1200, 675),
)
MAX_BYTES = 300 * 1024
QUALITY = 86

CARDS = [
    {
        "slug": "inicio",
        "photo": "gato-observando-o-por-do-sol-pela-janela-telada-do-andar-superior-750a898f.png",
        "object_position": "50% 45%",
        "eyebrow": "São Carlos – SP · desde 2017",
        "title": "Hotel para Gatos<br><em>e Pet Sitter</em>",
        "subtitle": "Cuidado especializado para o seu gatinho, com quartos individualizados e atendimento a domicílio.",
        "sticker": "<b>+500</b>clientes",
        "alt": "Gato observando o pôr do sol em uma janela telada da Feline",
        "title_size": 64,
    },
    {
        "slug": "pet-sitter",
        "photo": "feline-sitter-a4cdeb.jpg",
        "object_position": "0% 50%",
        "avatar": "talita-ao-lado-de-um-gato-durante-um-atendimento-a-domicilio-f38b5ab1.png",
        "avatar_position": "50% 30%",
        "eyebrow": "Pet Sitter · São Carlos – SP",
        "title": "Cuidado<br><em>a domicílio</em>",
        "subtitle": "Visitas para gatos, famílias multiespécies e pets não convencionais, com fotos e vídeos a cada atendimento.",
        "sticker": "<b>2017</b>desde",
        "alt": "Colagem de pets atendidos pela Feline durante o Pet Sitter",
        "title_size": 64,
    },
    {
        "slug": "hotel",
        "photo": "quarto-4-com-janela-gramado-e-gatos-descansando-no-ambiente-d0de67a4.jpg",
        "object_position": "50% 45%",
        "eyebrow": "Hotel para Gatos · São Carlos – SP",
        "title": "Hospedagem<br><em>exclusiva</em>",
        "subtitle": "Quartos individualizados por família, 11 acomodações e cuidado especializado para os gatos.",
        "sticker": "<b>11</b>quartos",
        "alt": "Gatos descansando em um quarto do Hotel Feline",
        "title_size": 64,
    },
    {
        "slug": "quartos",
        "photo": "dois-gatos-pretos-no-quarto-6-com-brinquedos-e-caminha-ao-fundo-2af3622e.jpg",
        "object_position": "50% 40%",
        "eyebrow": "Quartos e estrutura",
        "title": "11 quartos<br><em>para cada família</em>",
        "subtitle": "Vista para a rua, área externa e vista panorâmica, com nichos, prateleiras e segurança.",
        "sticker": "<b>11</b>quartos",
        "alt": "Dois gatos pretos descansando em um quarto do Hotel Feline",
        "title_size": 58,
    },
    {
        "slug": "cat-shop",
        "photo": "prateleiras-do-cat-shop-com-brinquedos-escovas-petiscos-e-saches-369132c4.jpg",
        "object_position": "50% 40%",
        "eyebrow": "Cat Shop · São Carlos – SP",
        "title": "Produtos<br><em>para gatos</em>",
        "subtitle": "Areias, brinquedos, escovas, petiscos e sachês. Consulte o catálogo e combine seu pedido.",
        "sticker": "<b>Cat</b>Shop",
        "alt": "Prateleiras do Cat Shop da Feline com brinquedos, petiscos e sachês",
        "title_size": 64,
    },
    {
        "slug": "sobre",
        "photo": "talita-e-gustavo-montando-os-nichos-na-parede-do-espaco-da-feline-com-ferr-b42512f6.jpg",
        "object_position": "50% 30%",
        "eyebrow": "Quem somos · desde 2017",
        "title": "Conheça<br><em>a Feline</em>",
        "subtitle": "A história de Talita e Gustavo e os princípios de amor, saúde, segurança e diversão que guiam nossos cuidados.",
        "sticker": "<b>2017</b>desde",
        "alt": "Talita e Gustavo montando os nichos da Feline",
        "title_size": 64,
    },
    {
        "slug": "feedbacks",
        "photo": "gato-descansando-proximo-a-janela-protegida-4b5f370e.png",
        "object_position": "50% 45%",
        "eyebrow": "Feedbacks · São Carlos – SP",
        "title": "Famílias<br><em>que confiam</em>",
        "subtitle": "Depoimentos de quem já viveu o cuidado da Feline no Pet Sitter e no Hotel para Gatos.",
        "sticker": "<b>+150</b>hospedagens",
        "alt": "Gato descansando em uma caminha próxima à janela telada da Feline",
        "title_size": 64,
    },
    {
        "slug": "contato",
        "photo": "recepcao-e-escada-de-acesso-ao-andar-superior-do-hotel-feline-cc3f98d5.jpg",
        "object_position": "50% 40%",
        "eyebrow": "Contato · São Carlos – SP",
        "title": "Fale com<br><em>a Feline</em>",
        "subtitle": "WhatsApp (16) 99282-8309. Estamos na Rua Marechal Deodoro, 3767, Centro, São Carlos – SP.",
        "sticker": "<b>Fale</b>agora",
        "alt": "Recepção e escada de acesso ao andar superior da Feline",
        "title_size": 64,
    },
]

TEMPLATE = """<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<style>
@font-face{font-family:"FelinePeach";src:url("__FONT_PEACH__") format("woff");font-weight:400;font-style:normal;}
@font-face{font-family:"FelinePromo";src:url("__FONT_PROMO__") format("woff");font-weight:400;font-style:normal;}
@font-face{font-family:"FelinePromo";src:url("__FONT_PROMO_BOLD__") format("woff");font-weight:700;font-style:normal;}
*{box-sizing:border-box}
html,body{margin:0;width:__WIDTH__px;height:__HEIGHT__px;overflow:hidden}
body{background:#87bbe6;color:#273136;font-family:"FelinePromo",sans-serif}
.card{position:relative;width:100%;height:100%;overflow:hidden;background:#87bbe6}
.bg{position:absolute;inset:-18px;width:calc(100% + 36px);height:calc(100% + 36px);object-fit:cover;object-position:__OBJECT_POSITION__;filter:blur(6px) saturate(1.08);transform:scale(1.06)}
.bg-overlay{position:absolute;inset:0;background:linear-gradient(115deg,rgba(135,187,230,.86),rgba(135,187,230,.55) 48%,rgba(39,49,54,.32))}
.panel{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:600px;height:560px;background:#fffcf5;border-radius:30px;box-shadow:14px 14px 0 #87bbe6,0 24px 55px #27313666;padding:34px 40px;z-index:3;display:flex;flex-direction:column}
.top{display:flex;align-items:center;justify-content:space-between;gap:18px;margin-bottom:24px}
.brand{display:flex;align-items:center;gap:12px;min-width:0}
.brand img{width:62px;height:62px;border-radius:50%;object-fit:cover;flex:none}
.brand strong{display:block;font:700 28px/1 Georgia,serif;letter-spacing:-.04em}
.brand small{display:block;font:700 9.5px/1.25 "FelinePromo",sans-serif;letter-spacing:.045em;margin-top:5px;text-transform:uppercase}
.avatar{width:104px;height:104px;border-radius:50%;object-fit:cover;object-position:__AVATAR_POSITION__;border:5px solid #87bbe6;transform:rotate(4deg);box-shadow:0 10px 20px #27313633;flex:none}
.eyebrow{display:inline-flex;align-items:center;gap:8px;background:#87bbe6;border:1.5px solid #273136;border-radius:999px;padding:7px 15px;font-size:13px;font-weight:700;letter-spacing:.055em;text-transform:uppercase;margin:0 0 17px;white-space:nowrap;align-self:flex-start}
h1{font-family:"FelinePeach",sans-serif;font-weight:400;font-size:__TITLE_SIZE__px;line-height:1.03;letter-spacing:-.035em;margin:0 0 14px}
h1 em{font-style:normal;color:#589fd1}
p{font-size:19px;line-height:1.36;color:#536067;margin:0;max-width:520px}
.pill{display:inline-flex;align-items:center;gap:8px;background:#ffd34b;border:1.5px solid #273136;border-radius:999px;padding:10px 19px;font-size:15px;font-weight:700;margin-top:auto;align-self:flex-start}
.pill svg{width:17px;height:17px;fill:#273136}
.sticker{position:absolute;z-index:4;right:16px;bottom:16px;width:92px;height:92px;border-radius:50%;background:#ffd34b;border:1.5px solid #273136;display:grid;place-items:center;text-align:center;font-size:10px;font-weight:700;line-height:1.1;transform:rotate(7deg);padding:8px;box-shadow:0 8px 16px #27313622}
.sticker b{display:block;font-size:19px;line-height:1.05}
</style>
</head>
<body>
<div class="card">
  <img class="bg" src="__PHOTO__" alt="">
  <div class="bg-overlay"></div>
  <div class="panel">
    <div class="top">
      <div class="brand">
        <img src="__LOGO__" alt="">
        <div><strong>Feline</strong><small>Especialidades para gatos</small></div>
      </div>
      <img class="avatar" src="__AVATAR__" alt="">
    </div>
    <div class="eyebrow">__EYEBROW__</div>
    <h1>__TITLE__</h1>
    <p>__SUBTITLE__</p>
    <div class="pill">
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-4.8-7-11a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 6.2-7 11-7 11z"/></svg>
      __DOMAIN__
    </div>
    <div class="sticker">__STICKER__</div>
  </div>
</div>
</body>
</html>
"""


def data_uri(path: Path) -> str:
    suffix = path.suffix.lower()
    if suffix == ".png":
        mime = "image/png"
    elif suffix in {".jpg", ".jpeg"}:
        mime = "image/jpeg"
    elif suffix == ".woff":
        mime = "font/woff"
    else:
        raise ValueError(f"Formato não suportado: {path}")
    encoded = base64.b64encode(path.read_bytes()).decode("ascii")
    return f"data:{mime};base64,{encoded}"


def find_chrome() -> str:
    for name in ("google-chrome", "google-chrome-stable", "chromium", "chromium-browser"):
        path = shutil.which(name)
        if path:
            return path
    raise SystemExit("Google Chrome ou Chromium não encontrado no PATH.")


def require_magick() -> str:
    path = shutil.which("magick") or shutil.which("convert")
    if not path:
        raise SystemExit("ImageMagick (`magick` ou `convert`) não encontrado no PATH.")
    return path


def render_html(html: str, png: Path, width: int, height: int, chrome: str, tmp: Path) -> None:
    html_path = tmp / f"{png.stem}.html"
    html_path.write_text(html, encoding="utf-8")
    profile = tmp / "chrome-profile"
    command = [
        chrome,
        "--headless=new",
        "--disable-gpu",
        "--no-sandbox",
        "--hide-scrollbars",
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-extensions",
        f"--user-data-dir={profile}",
        "--force-device-scale-factor=1",
        f"--window-size={width},{height}",
        "--virtual-time-budget=6000",
        "--run-all-compositor-stages-before-draw",
        f"--screenshot={png}",
        html_path.as_uri(),
    ]
    subprocess.run(command, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def encode_jpeg(png: Path, jpg: Path, width: int, height: int, magick: str) -> None:
    quality = QUALITY
    while True:
        subprocess.run(
            [
                magick,
                str(png),
                "-resize",
                f"{width}x{height}!",
                "-strip",
                "-interlace",
                "Plane",
                "-quality",
                str(quality),
                str(jpg),
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        if jpg.stat().st_size <= MAX_BYTES or quality <= 70:
            return
        quality -= 4


def build_html(card: dict, width: int, height: int) -> str:
    photo = IMAGES / card["photo"]
    avatar = IMAGES / card.get("avatar", card["photo"])
    for path in (
        photo,
        avatar,
        IMAGES / "feline-logo.png",
        FONTS / "feline-peach-6bc77583.woff",
        FONTS / "feline-promo-f6b37eb3.woff",
        FONTS / "feline-promo-bold-1dac6c13.woff",
    ):
        if not path.is_file():
            raise SystemExit(f"Arquivo não encontrado: {path}")

    replacements = {
        "__WIDTH__": str(width),
        "__HEIGHT__": str(height),
        "__TITLE_SIZE__": str(card["title_size"]),
        "__FONT_PEACH__": data_uri(FONTS / "feline-peach-6bc77583.woff"),
        "__FONT_PROMO__": data_uri(FONTS / "feline-promo-f6b37eb3.woff"),
        "__FONT_PROMO_BOLD__": data_uri(FONTS / "feline-promo-bold-1dac6c13.woff"),
        "__LOGO__": data_uri(IMAGES / "feline-logo.png"),
        "__PHOTO__": data_uri(photo),
        "__AVATAR__": data_uri(avatar),
        "__OBJECT_POSITION__": card["object_position"],
        "__AVATAR_POSITION__": card.get("avatar_position", card["object_position"]),
        "__EYEBROW__": card["eyebrow"],
        "__TITLE__": card["title"],
        "__SUBTITLE__": card["subtitle"],
        "__STICKER__": card["sticker"],
        "__DOMAIN__": "felineespecialidades.com.br",
    }
    html = TEMPLATE
    for key, value in replacements.items():
        html = html.replace(key, value)
    return html


def main() -> int:
    chrome = find_chrome()
    magick = require_magick()
    OUTPUT.mkdir(parents=True, exist_ok=True)

    with tempfile.TemporaryDirectory(prefix="feline-social-") as tmp_name:
        tmp = Path(tmp_name)
        for card in CARDS:
            for label, width, height in SIZES:
                png = tmp / f"{card['slug']}-{label}.png"
                jpg = OUTPUT / f"{card['slug']}-{label}.jpg"
                html = build_html(card, width, height)
                render_html(html, png, width, height, chrome, tmp)
                encode_jpeg(png, jpg, width, height, magick)
                print(f"{jpg.relative_to(ROOT)}  {jpg.stat().st_size // 1024} KB")

    print(f"\nConcluído: {len(CARDS) * len(SIZES)} imagens em {OUTPUT.relative_to(ROOT)}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
