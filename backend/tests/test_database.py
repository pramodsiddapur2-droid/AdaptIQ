from concurrent.futures import ThreadPoolExecutor

from app.db.database import connect


def test_sqlite_connection_can_be_used_by_fastapi_worker_thread(tmp_path):
    connection = connect(tmp_path / "threaded.sqlite3")
    try:
        with ThreadPoolExecutor(max_workers=1) as executor:
            result = executor.submit(
                lambda: connection.execute("SELECT 1").fetchone()[0]
            ).result()
        assert result == 1
    finally:
        connection.close()
