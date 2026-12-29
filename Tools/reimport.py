"""Refresh changed generated meshes before UE loads the old object paths."""
import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile

root = Path(__file__).resolve().parents[1]
saved = root / 'Saved'
models = root / 'Content' / 'Carnage' / 'Models'
receipt = saved / 'ImportedAssets.txt'
sources = saved / 'ModelSources.json'


def run(command):
    saved.mkdir(exist_ok=True)
    old = json.loads(sources.read_text()) if sources.exists() else {}
    new = {p.stem: hashlib.sha256(p.read_bytes()).hexdigest()
           for p in (root / 'Intermediate' / 'Exchange').glob('*.glb')}
    known = set(receipt.read_text().splitlines()) if receipt.exists() else set()
    changed = [models / name for name, digest in new.items()
               if digest != old.get(name) and (models / name).is_dir()]
    absent = [models / name for name in new if not (models / name).exists()]
    for folder in changed:
        # Never clear an unrecognized file or a user-created asset.
        for f in folder.rglob('*'):
            if f.is_file() and f.name != '.DS_Store' and f.relative_to(root).as_posix() not in known:
                raise RuntimeError(f"Unmanaged file in generated directory: {f}")
    with tempfile.TemporaryDirectory(dir=saved, prefix='MeshImport-') as name:
        backup = Path(name)
        try:
            for folder in changed:
                folder.rename(backup / folder.name)
            if receipt.exists():
                receipt.rename(backup / receipt.name)
            subprocess.run(command, cwd=root, check=True)
            if not receipt.exists() or not receipt.stat().st_size:
                raise RuntimeError("Import did not produce an asset receipt")
            manifest = backup / 'next-manifest'
            manifest.write_text(json.dumps(new, sort_keys=True, indent=2)+'\n')
            manifest.replace(sources)
        except BaseException:
            # Discard partial sets created by this import, including an
            # interrupted first load that never wrote a receipt.
            for folder in absent:
                if folder.exists():
                    folder.rename(backup / ('new-'+folder.name))
            for original in changed + [receipt]:
                saved_copy = backup / original.name
                if saved_copy.exists():
                    if original.exists():
                        original.rename(backup / ('new-'+original.name))
                    saved_copy.rename(original)
            raise


if __name__ == '__main__':
    run(sys.argv[1:])
