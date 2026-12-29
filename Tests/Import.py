"""Small fake imports exercise rollback without starting Unreal."""
from pathlib import Path
from shutil import copyfile
import subprocess
import sys
import tempfile

with tempfile.TemporaryDirectory() as work:
    root = Path(work)
    tools = root / 'Tools'
    tools.mkdir()
    driver = tools / 'reimport.py'
    copyfile(Path(__file__).resolve().parents[1] / 'Tools' / driver.name, driver)
    mesh = root / 'Intermediate' / 'Exchange' / 'Runner.glb'
    mesh.parent.mkdir(parents=True)
    asset = root / 'Content' / 'Carnage' / 'Models' / 'Runner' / 'SM_Runner.uasset'
    receipt = root / 'Saved' / 'ImportedAssets.txt'
    importer = """
from pathlib import Path
import sys
p=Path("Content/Carnage/Models/Runner/SM_Runner.uasset")
if not p.exists():
    p.parent.mkdir(parents=True,exist_ok=True)
    p.write_bytes(Path("Intermediate/Exchange/Runner.glb").read_bytes())
if sys.argv[1] == "fail":
    sys.exit(1)
Path("Saved/ImportedAssets.txt").write_text(p.as_posix()+"\\n")
"""

    def attempt(mode):
        return subprocess.run([sys.executable, driver, sys.executable, '-c', importer, mode],
                              capture_output=True, text=True)

    mesh.write_text('v1')
    assert attempt('fail').returncode and not asset.exists()
    attempt('commit').check_returncode()
    assert asset.read_text() == 'v1'
    first = asset.stat().st_ino
    attempt('repeat').check_returncode()
    assert asset.stat().st_ino == first
    mesh.write_text('v2')
    assert attempt('fail').returncode and asset.read_text() == 'v1' and receipt.exists()
    marker = asset.with_name('Custom.uasset')
    marker.write_text('keep')
    assert 'Unmanaged file' in attempt('protect').stderr and marker.read_text() == 'keep'
    marker.unlink()
    attempt('update').check_returncode()
    assert asset.read_text() == 'v2'
    print('Initial import, reuse, refresh, unmanaged file protection and rollback passed')
