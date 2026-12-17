import subprocess
from unittest.mock import Mock

import pytest

import run


def test_existing_dashboard_skips_setup(monkeypatch, capsys):
    monkeypatch.setenv("OPSPULSE_PORT", "8123")
    monkeypatch.setattr(run, "already_running", lambda port: port == 8123)
    command = Mock()
    monkeypatch.setattr(run.subprocess, "run", command)
    run.main()
    command.assert_not_called()
    assert "http://127.0.0.1:8123/" in capsys.readouterr().out


def test_build_cache_and_recovery(tmp_path, monkeypatch):
    monkeypatch.setattr(run, "UI", tmp_path / "frontend")
    monkeypatch.setattr(run, "ENV", tmp_path)
    source = run.UI / "src" / "app.tsx"
    source.parent.mkdir(parents=True)
    source.write_text("first")
    asset = run.UI / "dist" / "assets" / "index.js"

    def build(*args, **kwargs):
        asset.parent.mkdir(parents=True, exist_ok=True)
        asset.write_text(source.read_text())
        (run.UI / "dist" / "index.html").write_text("<html></html>")

    command = Mock(side_effect=build)
    monkeypatch.setattr(run.subprocess, "run", command)
    run.build_if_changed("npm")
    run.build_if_changed("npm")
    assert command.call_count == 1
    asset.write_text("incomplete")
    run.build_if_changed("npm")
    assert asset.read_text() == "first"
    source.write_text("changed")
    command.side_effect = subprocess.CalledProcessError(1, "npm")
    with pytest.raises(subprocess.CalledProcessError):
        run.build_if_changed("npm")
    command.side_effect = build
    run.build_if_changed("npm")
    assert asset.read_text() == "changed"
