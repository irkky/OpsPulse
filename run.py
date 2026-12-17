"""Bootstrap OpsPulse and serve the production dashboard on loopback."""
import hashlib
import os
from pathlib import Path
import shutil
import subprocess
import sys
import venv

ROOT = Path(__file__).resolve().parent
ENV = ROOT / ".venv"
UI = ROOT / "frontend"
PYTHON = ENV / ("Scripts/python.exe" if os.name == "nt" else "bin/python")


def install_if_changed(marker, inputs, command, cwd):
    digest = hashlib.sha256()
    for path in inputs:
        digest.update(path.read_bytes())
    if not marker.exists() or marker.read_text() != digest.hexdigest():
        subprocess.run(command, cwd=cwd, check=True)
        marker.write_text(digest.hexdigest())


def main():
    npm = shutil.which("npm.cmd" if os.name == "nt" else "npm")
    if sys.version_info < (3, 11) or not npm:
        raise SystemExit("Install Python 3.11+ and Node.js 22.12+ with npm.")
    if not PYTHON.exists():
        venv.create(ENV, with_pip=True)
    requirements = ROOT / "backend" / "requirements.txt"
    install_if_changed(ENV / ".opspulse", [requirements],
                       [PYTHON, "-m", "pip", "install", "-r", requirements], ROOT)
    install_if_changed(UI / "node_modules" / ".opspulse",
                       [UI / "package.json", UI / "package-lock.json"], [npm, "ci"], UI)
    subprocess.run([npm, "run", "build"], cwd=UI, check=True)
    subprocess.run([PYTHON, "-m", "uvicorn", "backend.app.main:app",
                    "--host", "127.0.0.1", "--port", os.getenv("OPSPULSE_PORT", "8000")],
                   cwd=ROOT, check=True)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        pass
    except subprocess.CalledProcessError as error:
        raise SystemExit(error.returncode) from None
