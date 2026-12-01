use crate::CoreError;
use rusqlite::{Connection, OptionalExtension, params};
use serde::{Deserialize, Serialize};
use std::{collections::HashMap, path::Path};

#[derive(Deserialize, Serialize)]
pub struct Visit {
    pub chapter: String,
    pub title: String,
    pub words: Option<u32>,
    pub time: i64,
    pub position: u32,
    pub total: u32,
}

fn database(root: &Path) -> Result<Connection, CoreError> {
    let db = Connection::open(root.join("reader-visits.sqlite3"))?;
    db.execute_batch("CREATE TABLE IF NOT EXISTS visits(book TEXT, chapter TEXT, title TEXT, words INTEGER, time INTEGER, position INTEGER, total INTEGER, PRIMARY KEY(book,chapter));
        CREATE INDEX IF NOT EXISTS latest_visit ON visits(book,time DESC);
        CREATE TABLE IF NOT EXISTS playback_positions(book TEXT, chapter TEXT, permille INTEGER NOT NULL, PRIMARY KEY(book,chapter));
        CREATE TRIGGER IF NOT EXISTS remove_video_position AFTER DELETE ON visits BEGIN
            DELETE FROM playback_positions WHERE book=OLD.book AND chapter=OLD.chapter;
        END;")?;
    Ok(db)
}

fn visit(row: &rusqlite::Row<'_>) -> rusqlite::Result<Visit> {
    Ok(Visit {
        chapter: row.get(0)?,
        title: row.get(1)?,
        words: row.get(2)?,
        time: row.get(3)?,
        position: row.get(4)?,
        total: row.get(5)?,
    })
}

pub fn record(root: &Path, book: &str, v: Visit) -> Result<(), CoreError> {
    database(root)?.execute("INSERT INTO visits VALUES(?1,?2,?3,?4,?5,?6,?7)
        ON CONFLICT(book,chapter) DO UPDATE SET title=excluded.title,words=COALESCE(excluded.words,visits.words),time=excluded.time,position=excluded.position,total=excluded.total WHERE excluded.time>=visits.time",
        params![book,v.chapter,v.title,v.words,v.time,v.position,v.total])?;
    Ok(())
}

pub fn chapters(root: &Path, book: &str) -> Result<Vec<Visit>, CoreError> {
    let db = database(root)?;
    let mut statement =
        db.prepare("SELECT chapter,title,words,time,position,total FROM visits WHERE book=?1")?;
    Ok(statement
        .query_map([book], visit)?
        .collect::<rusqlite::Result<_>>()?)
}

pub fn latest(root: &Path, books: Vec<String>) -> Result<HashMap<String, Visit>, CoreError> {
    let db = database(root)?;
    let mut statement=db.prepare("SELECT chapter,title,words,time,position,total FROM visits WHERE book=?1 ORDER BY time DESC LIMIT 1")?;
    let mut result = HashMap::new();
    for book in books {
        if let Some(value) = statement.query_row([&book], visit).optional()? {
            result.insert(book, value);
        }
    }
    Ok(result)
}

pub fn touch(root: &Path, book: &str, chapter: &str, time: i64) -> Result<(), CoreError> {
    database(root)?.execute(
        "UPDATE visits SET time=?3 WHERE book=?1 AND chapter=?2 AND time<?3",
        params![book, chapter, time],
    )?;
    Ok(())
}

pub fn playback_position(root: &Path, book: &str, chapter: &str) -> Result<Option<u16>, CoreError> {
    Ok(database(root)?
        .query_row(
            "SELECT permille FROM playback_positions WHERE book=?1 AND chapter=?2",
            params![book, chapter],
            |row| row.get(0),
        )
        .optional()?)
}

pub fn save_playback_position(
    root: &Path,
    book: &str,
    chapter: &str,
    permille: u16,
) -> Result<(), CoreError> {
    database(root)?.execute(
        "INSERT INTO playback_positions SELECT book,chapter,?3 FROM visits WHERE book=?1 AND chapter=?2
         ON CONFLICT(book,chapter) DO UPDATE SET permille=excluded.permille",
        params![book,chapter,permille.min(1000)],
    )?;
    Ok(())
}

pub fn purge(root: &Path, book: &str) -> Result<(), CoreError> {
    if root.join("reader-visits.sqlite3").exists() {
        database(root)?.execute("DELETE FROM visits WHERE book=?1", [book])?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn history_uses_book_identity_and_keeps_original_counts_on_reread() {
        let tmp = tempfile::tempdir().unwrap();
        let root = tmp.path();
        let visit = |chapter: &str, time, words| Visit {
            chapter: chapter.into(),
            title: chapter.into(),
            position: 1,
            total: 10,
            time,
            words,
        };
        record(root, "one", visit("a", 100, Some(71))).unwrap();
        record(root, "one", visit("b", 90, Some(12))).unwrap();
        record(root, "one", visit("a", 110, None)).unwrap();
        record(root, "one", visit("a", 80, Some(42))).unwrap();
        record(root, "two", visit("a", 101, Some(1))).unwrap();
        touch(root, "unread", "failed", 120).unwrap();
        let found = latest(root, vec!["one".into(), "two".into(), "unread".into()]).unwrap();
        assert_eq!(found["one"].time, 110);
        assert_eq!(found["one"].words, Some(71));
        assert!(!found.contains_key("unread"));
        save_playback_position(root, "one", "a", 416).unwrap();
        save_playback_position(root, "one", "b", 1000).unwrap();
        assert_eq!(playback_position(root, "one", "a").unwrap(), Some(416));
        assert_eq!(playback_position(root, "one", "b").unwrap(), Some(1000));
        purge(root, "one").unwrap();
        save_playback_position(root, "one", "a", 50).unwrap();
        assert_eq!(playback_position(root, "one", "a").unwrap(), None);
        assert!(chapters(root, "one").unwrap().is_empty());
        assert_eq!(chapters(root, "two").unwrap().len(), 1);
    }
}
