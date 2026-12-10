import os
from pathlib import Path


BACKEND_DIR = Path(__file__).resolve().parents[2]
DATA_DIR = BACKEND_DIR / "data"
DATABASE_PATH = Path(
    os.environ.get("ADAPTIQ_DATABASE_PATH", DATA_DIR / "adaptiq.sqlite3")
)
UPLOAD_DIR = Path(os.environ.get("ADAPTIQ_UPLOAD_DIR", DATA_DIR / "uploads"))
