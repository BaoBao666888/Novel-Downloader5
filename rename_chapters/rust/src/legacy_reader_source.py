"""Read legacy Reader SQLite database in strict read-only mode."""

import json
from pathlib import Path
import sqlite3
import sys


def table_columns(conn, table_name):
    rows = conn.execute(f"PRAGMA table_info({table_name})").fetchall()
    return {str(row[1]) for row in rows}


def open_readonly(db_path):
    target = Path(db_path)
    if not target.is_file():
        raise FileNotFoundError(f"Không tìm thấy tệp cơ sở dữ liệu: {db_path}")
    uri = target.resolve().as_uri() + "?mode=ro"
    conn = sqlite3.connect(uri, uri=True)
    conn.row_factory = sqlite3.Row
    return conn


def run_inspect(req):
    db_path = str(req.get("db_path") or "").strip()
    if not db_path:
        return {"status": "error", "message": "Chưa chọn đường dẫn tệp cơ sở dữ liệu."}

    try:
        conn = open_readonly(db_path)
    except Exception as exc:
        return {"status": "error", "message": f"Không mở được SQLite Reader cũ: {exc}"}

    try:
        has_books = conn.execute(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name='books'"
        ).fetchone()
        if not has_books:
            return {
                "status": "error",
                "message": "Tệp SQLite không chứa bảng `books` của Reader cũ.",
            }

        book_cols = table_columns(conn, "books")
        has_chapters = (
            conn.execute(
                "SELECT 1 FROM sqlite_master WHERE type='table' AND name='chapters'"
            ).fetchone()
            is not None
        )
        chapter_cols = table_columns(conn, "chapters") if has_chapters else set()

        select_parts = [
            "book_id",
            "title",
            "title_vi" if "title_vi" in book_cols else "NULL AS title_vi",
            "author" if "author" in book_cols else "'' AS author",
            "source_type" if "source_type" in book_cols else "'' AS source_type",
            "source_file_path" if "source_file_path" in book_cols else "'' AS source_file_path",
            "chapter_count" if "chapter_count" in book_cols else "0 AS chapter_count",
            "last_read_chapter_id" if "last_read_chapter_id" in book_cols else "NULL AS last_read_chapter_id",
            "last_read_ratio" if "last_read_ratio" in book_cols else "NULL AS last_read_ratio",
            "summary" if "summary" in book_cols else "'' AS summary",
        ]
        order_col = "updated_at DESC, created_at DESC" if "updated_at" in book_cols and "created_at" in book_cols else "rowid DESC"
        book_rows = conn.execute(
            f"SELECT {', '.join(select_parts)} FROM books ORDER BY {order_col}"
        ).fetchall()

        books_out = []
        for row in book_rows:
            book_id = str(row["book_id"] or "").strip()
            title_vi = str(row["title_vi"] or "").strip()
            title_raw = str(row["title"] or "").strip()
            title = title_vi or title_raw or book_id or "Truyện chưa đặt tên"
            source_type = str(row["source_type"] or "").strip()
            source_path = str(row["source_file_path"] or "").strip()
            notes = str(row["summary"] or "").strip() or None

            last_chapter = None
            chapter_count = int(row["chapter_count"] or 0)
            word_count = 0

            if has_chapters and book_id:
                ch_where = "book_id = ?"
                if "deleted_at" in chapter_cols:
                    ch_where += " AND trim(COALESCE(deleted_at, '')) = ''"
                ch_order = "chapter_order ASC, rowid ASC" if "chapter_order" in chapter_cols else "rowid ASC"
                wc_expr = "COALESCE(word_count, 0) AS word_count" if "word_count" in chapter_cols else "0 AS word_count"
                ch_rows = conn.execute(
                    f"SELECT chapter_id, {wc_expr} FROM chapters WHERE {ch_where} ORDER BY {ch_order}",
                    (book_id,),
                ).fetchall()
                if ch_rows:
                    chapter_count = len(ch_rows)
                    last_cid = str(row["last_read_chapter_id"] or "").strip()
                    for idx, ch in enumerate(ch_rows):
                        word_count += max(0, int(ch["word_count"] or 0))
                        if last_cid and str(ch["chapter_id"] or "").strip() == last_cid:
                            last_chapter = idx

            ratio_raw = row["last_read_ratio"]
            last_read_ratio = None
            if isinstance(ratio_raw, (int, float)):
                last_read_ratio = max(0.0, min(1.0, float(ratio_raw)))

            books_out.append(
                {
                    "book_id": book_id,
                    "title": title,
                    "author": str(row["author"] or "").strip(),
                    "source_type": source_type,
                    "source_path": source_path,
                    "last_chapter": last_chapter,
                    "last_read_ratio": last_read_ratio,
                    "notes": notes,
                    "chapter_count": chapter_count if chapter_count > 0 else None,
                    "word_count": word_count if word_count > 0 else None,
                }
            )

        return {"status": "ok", "books": books_out}
    except sqlite3.DatabaseError as exc:
        return {"status": "error", "message": f"Cơ sở dữ liệu Reader cũ bị lỗi hoặc sai định dạng: {exc}"}
    finally:
        conn.close()


def main():
    req = json.load(sys.stdin)
    print(json.dumps(run_inspect(req), ensure_ascii=False))


if __name__ == "__main__":
    main()
