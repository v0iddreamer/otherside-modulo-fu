"""Monta instalar/ (module.json e zip) a partir do código. Uso: python3 tools/empacotar.py"""
import json
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'instalar'
PARTS = ['module.json', 'README.md', 'scripts', 'styles', 'fonts', 'obs', 'storage']

mod = json.loads((ROOT / 'module.json').read_text(encoding='utf-8'))
OUT.mkdir(exist_ok=True)
for old in OUT.glob('*.zip'):
    old.unlink()
files = [f for part in PARTS for f in ([ROOT / part] if (ROOT / part).is_file() else sorted((ROOT / part).rglob('*'))) if f.is_file()]
target = OUT / f"{mod['id']}-{mod['version']}.zip"
with zipfile.ZipFile(target, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for f in files:
        # data fixa: o mesmo código gera sempre o mesmo zip
        entry = zipfile.ZipInfo(f.relative_to(ROOT).as_posix(), date_time=(2026, 1, 1, 0, 0, 0))
        entry.external_attr = 0o100644 << 16
        z.writestr(entry, f.read_bytes(), zipfile.ZIP_DEFLATED, 9)
(OUT / 'module.json').write_bytes((ROOT / 'module.json').read_bytes())
print(target.name, len(files), 'arquivos')
