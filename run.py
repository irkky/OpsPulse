"""Bootstrap OpsPulse and serve the production dashboard on loopback."""
import hashlib
from http.client import HTTPConnection, HTTPException
import json
import os
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import venv

ROOT = Path(__file__).resolve().parent
ENV = ROOT / ".venv"
UI = ROOT / "frontend"
PYTHON = ENV / ("Scripts/python.exe" if os.name == "nt" else "bin/python")


def already_running(port):
    """Probe loopback directly, before installing dependencies or rebuilding."""
    # Windows can take several seconds to refuse a connection to an unused port.
    with socket.socket() as probe:
        try:
            probe.bind(("127.0.0.1", port))
            return False
        except OSError:
            pass
    connection = HTTPConnection("127.0.0.1", port, timeout=2)
    try:
        connection.connect()
        connection.request("GET", "/api/health")
        response = connection.getresponse()
        if response.status == 200 and json.loads(response.read(2048)).get("status") == "ok":
            connection.request("GET", "/")
            page = connection.getresponse()
            if page.status == 200 and b"<title>OpsPulse" in page.read(4096):
                return True
    except ConnectionRefusedError:
        return False
    except (OSError, HTTPException, ValueError, AttributeError):
        pass
    finally:
        connection.close()
    raise SystemExit(f"Port {port} is busy. Stop its server or set OPSPULSE_PORT to another port.")


def fingerprint(paths):
    digest = hashlib.sha256()
    for path in sorted(paths):
        if path.is_file():
            digest.update(str(path).encode())
            digest.update(hashlib.sha256(path.read_bytes()).digest())
    return digest.hexdigest()


def install_if_changed(marker, inputs, command, cwd):
    signature = fingerprint(inputs)
    if not marker.exists() or marker.read_text() != signature:
        subprocess.run(command, cwd=cwd, check=True)
        marker.write_text(signature)


def build_if_changed(npm):
    dist = UI / "dist"
    marker = ENV / ".opspulse-build"
    source = fingerprint([*UI.glob("*.*"), *UI.joinpath("src").rglob("*"),
                          *UI.joinpath("public").rglob("*")])
    if (marker.is_file() and (dist / "index.html").is_file()
            and marker.read_text() == source + fingerprint(dist.rglob("*"))):
        print("Using the verified frontend build.", flush=True)
        return
    print("Building OpsPulse. No virtual environment activation is needed.", flush=True)
    subprocess.run([npm, "run", "build"], cwd=UI, check=True)
    if not (dist / "index.html").is_file() or not any((dist / "assets").glob("*.js")):
        raise SystemExit("Vite did not produce the dashboard files. Run python run.py again.")
    marker.write_text(source + fingerprint(dist.rglob("*")))


def main():
    port = os.getenv("OPSPULSE_PORT", "8000")
    if not port.isdecimal() or not 1 <= int(port) <= 65535:
        raise SystemExit("OPSPULSE_PORT must be a number between 1 and 65535.")
    if already_running(int(port)):
        print(f"OpsPulse is already running at http://127.0.0.1:{port}/")
        return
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
    build_if_changed(npm)
    subprocess.run([PYTHON, "-m", "uvicorn", "backend.app.main:app",
                    "--host", "127.0.0.1", "--port", port],
                   cwd=ROOT, check=True)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        pass
    except subprocess.CalledProcessError as error:
        raise SystemExit(error.returncode) from None
