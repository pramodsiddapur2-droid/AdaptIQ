import os
from pathlib import Path


BACKEND_DIR = Path(__file__).resolve().parents[2]
DATA_DIR = BACKEND_DIR / "data"
DATABASE_PATH = Path(
    os.environ.get("ADAPTIQ_DATABASE_PATH", DATA_DIR / "adaptiq.sqlite3")
)
UPLOAD_DIR = Path(os.environ.get("ADAPTIQ_UPLOAD_DIR", DATA_DIR / "uploads"))


def _positive_int_setting(name: str, default: int) -> int:
    raw_value = os.environ.get(name, str(default))
    try:
        value = int(raw_value)
    except ValueError as error:
        raise ValueError(f"{name} must be a positive integer") from error
    if value <= 0:
        raise ValueError(f"{name} must be a positive integer")
    return value


MAX_UPLOAD_SIZE_BYTES = _positive_int_setting(
    "ADAPTIQ_MAX_UPLOAD_SIZE_BYTES", 10 * 1024 * 1024
)
