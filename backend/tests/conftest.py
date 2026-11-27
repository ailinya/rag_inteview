from pathlib import Path

import pytest
import yaml


@pytest.fixture(scope="session")
def api_contract():
    path = Path(__file__).resolve().parents[2] / "docs" / "openapi.yaml"
    return yaml.safe_load(path.read_text(encoding="utf-8"))
