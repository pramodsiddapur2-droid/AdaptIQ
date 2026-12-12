import os
from pathlib import Path
from urllib.parse import urlsplit


BACKEND_DIR = Path(__file__).resolve().parents[2]
DATA_DIR = BACKEND_DIR / "data"
DATABASE_PATH = Path(
    os.environ.get("ADAPTIQ_DATABASE_PATH", DATA_DIR / "adaptiq.sqlite3")
)
UPLOAD_DIR = Path(os.environ.get("ADAPTIQ_UPLOAD_DIR", DATA_DIR / "uploads"))

DEFAULT_CORS_ORIGINS = (
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:5174",
    "http://127.0.0.1:5174",
)


def parse_cors_origins(value: str | None) -> list[str]:
    if value is None:
        return list(DEFAULT_CORS_ORIGINS)

    origins: list[str] = []
    for configured_origin in value.split(","):
        origin = configured_origin.strip().rstrip("/")
        if not origin:
            continue

        parsed_origin = urlsplit(origin)
        if (
            origin == "*"
            or parsed_origin.scheme not in {"http", "https"}
            or not parsed_origin.netloc
            or parsed_origin.path
            or parsed_origin.query
            or parsed_origin.fragment
        ):
            raise ValueError(
                "ADAPTIQ_CORS_ORIGINS must contain comma-separated HTTP(S) origins "
                "without paths or wildcards."
            )

        if origin not in origins:
            origins.append(origin)

    return origins


CORS_ORIGINS = parse_cors_origins(os.environ.get("ADAPTIQ_CORS_ORIGINS"))

def _positive_int_setting(name: str, default: int) -> int:
    raw_value = os.environ.get(name, str(default))
    try:
        value = int(raw_value)
    except ValueError as error:
        raise ValueError(f"{name} must be a positive integer") from error
    if value <= 0:
        raise ValueError(f"{name} must be a positive integer")
    return value


DEFAULT_MAX_UPLOAD_SIZE_BYTES = 25 * 1024 * 1024
if "ADAPTIQ_MAX_UPLOAD_BYTES" in os.environ:
    MAX_UPLOAD_SIZE_BYTES = _positive_int_setting(
        "ADAPTIQ_MAX_UPLOAD_BYTES", DEFAULT_MAX_UPLOAD_SIZE_BYTES
    )
else:
    MAX_UPLOAD_SIZE_BYTES = _positive_int_setting(
        "ADAPTIQ_MAX_UPLOAD_SIZE_BYTES", DEFAULT_MAX_UPLOAD_SIZE_BYTES
    )
