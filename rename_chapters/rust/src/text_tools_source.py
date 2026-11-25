"""Run Python regex for text workbench previews."""

from bisect import bisect_left
import json
import re
import sys


def normalize_newlines(text):
    return text.replace("\r\n", "\n").replace("\r", "\n")


def line_number_at(text, offset):
    return text.count("\n", 0, offset) + 1


def char_index_from_utf16(text, target_utf16):
    if target_utf16 is None or target_utf16 <= 0:
        return 0
    u16 = 0
    for idx, ch in enumerate(text):
        if u16 >= target_utf16:
            return idx
        u16 += 2 if ord(ch) > 0xFFFF else 1
    return len(text)


def utf16_len(text):
    return len(text.encode("utf-16-le")) // 2


def compile_search_pattern(search, use_regex, whole_word, match_case):
    flags = (re.MULTILINE if use_regex else 0) if match_case else ((re.MULTILINE if use_regex else 0) | re.IGNORECASE)
    expression = search if use_regex else re.escape(normalize_newlines(search))
    pattern = re.compile(expression, flags)
    if whole_word:
        prefix = re.match(r"(?:\(\?[aiLmsux]+\))*", expression)[0]
        suffix = "\n" if pattern.flags & re.VERBOSE else ""
        pattern = re.compile(rf"{prefix}\b(?:{expression[len(prefix):]}{suffix})\b", flags)
    return pattern


def crop_preview_line(line, start, end, radius=70):
    clean = line.replace("\t", " ")
    if len(clean) <= radius * 2 + max(0, end - start):
        return clean
    left = max(0, start - radius)
    right = min(len(clean), end + radius)
    prefix = "..." if left > 0 else ""
    suffix = "..." if right < len(clean) else ""
    return f"{prefix}{clean[left:right]}{suffix}"


def preview_line_change(content, start, end, replacement):
    line_no = content.count("\n", 0, start) + 1
    line_start = content.rfind("\n", 0, start) + 1
    line_end = content.find("\n", end)
    if line_end < 0:
        line_end = len(content)
    line = content[line_start:line_end]
    rel_start = start - line_start
    rel_end = max(rel_start, end - line_start)
    if "\n" in content[start:end] or "\n" in replacement:
        before = " ".join(content[start:end].split())
        after = " ".join(replacement.split())
        return line_no, before[:160], after[:160]
    after_line = line[:rel_start] + replacement + line[rel_end:]
    before = crop_preview_line(line, rel_start, rel_end)
    after = crop_preview_line(after_line, rel_start, rel_start + len(replacement))
    return line_no, before, after


def run_renumber(req):
    content = normalize_newlines(req["content"])
    find_regex = req["find_regex"]
    replace_format = req["replace_format"]
    start_num = int(req["start_num"])

    if "{num}" not in replace_format:
        return {"status": "error", "message": "Cấu trúc thay thế phải chứa '{num}'."}

    changes = []
    counter = start_num

    def repl(match):
        nonlocal counter
        before = match.group(0)
        after = replace_format.format(num=counter)
        changes.append(
            {
                "index": len(changes) + 1,
                "line_number": line_number_at(content, match.start()),
                "before": before,
                "after": after,
            }
        )
        counter += 1
        return after

    try:
        new_text, count = re.subn(find_regex, repl, content, flags=re.MULTILINE)
    except re.error as exc:
        return {"status": "error", "message": f"Lỗi Regex: {exc}"}
    except Exception as exc:
        return {"status": "error", "message": f"Lỗi định dạng thay thế: {exc}"}

    return {
        "status": "ok",
        "new_content": new_text,
        "count": count,
        "toc_entries": None,
        "changes": changes,
    }


def run_apply_toc(req):
    main_content = normalize_newlines(req["main_content"])
    toc_content = normalize_newlines(req["toc_content"])
    toc_regex = req["toc_regex"]
    main_regex = req["main_regex"]
    mode = req["mode"]

    toc = {}
    try:
        for line in toc_content.splitlines():
            if not line.strip():
                continue
            match = re.search(toc_regex, line)
            if match and len(match.groups()) >= 1:
                key = match.group(1).strip()
                toc[key] = line.strip()
    except re.error as exc:
        return {"status": "error", "message": f"Lỗi Regex file mục lục: {exc}"}
    except IndexError:
        return {
            "status": "error",
            "message": "Lỗi Regex file mục lục: Phải có ít nhất một nhóm bắt `(...)`.",
        }

    if not toc:
        return {
            "status": "error",
            "message": "Không tìm thấy chương nào hợp lệ trong file mục lục với Regex đã cho.",
        }

    changes = []

    def replace_func(match):
        raw = match.group(0)
        key_to_lookup = raw.strip()
        full_title = toc.get(key_to_lookup)
        if not full_title:
            return raw
        if mode == "append":
            title_part = full_title[len(key_to_lookup) :].strip()
            replacement = f"{key_to_lookup} {title_part}".strip()
        else:
            replacement = full_title
        if replacement != raw:
            changes.append(
                {
                    "index": len(changes) + 1,
                    "line_number": line_number_at(main_content, match.start()),
                    "before": raw,
                    "after": replacement,
                }
            )
        return replacement

    try:
        new_text, count = re.subn(
            main_regex, replace_func, main_content, flags=re.MULTILINE
        )
    except re.error as exc:
        return {"status": "error", "message": f"Lỗi Regex file truyện chính: {exc}"}

    return {
        "status": "ok",
        "new_content": new_text,
        "count": count,
        "toc_entries": len(toc),
        "changes": changes,
    }


def replacement_template(text):
    # Keep native Python backreferences and convert only unescaped $n tokens.
    def expand_token(match):
        if match.group(1) is not None:
            return rf"\g<{match.group(1)}>"
        return "$" if match[0] == "$$" else match[0]

    return re.sub(r"\\[\s\S]|\$\$|\$([0-9]+)", expand_token, text)


def run_replace(req):
    original = req["content"]
    search = req["search"]
    if not search:
        return {"status": "error", "message": "Hãy nhập nội dung cần tìm."}

    use_regex = req["use_regex"]
    replacement = normalize_newlines(req["replacement"])
    flags = 0 if req["match_case"] else re.IGNORECASE
    expression = search if use_regex else re.escape(normalize_newlines(search))
    try:
        pattern = re.compile(expression, flags)
        if req["whole_word"]:
            prefix = re.match(r"(?:\(\?[aiLmsux]+\))*", expression)[0]
            suffix = "\n" if pattern.flags & re.VERBOSE else ""
            pattern = re.compile(rf"{prefix}\b(?:{expression[len(prefix):]}{suffix})\b", flags)
    except (re.error, ValueError) as exc:
        return {"status": "error", "message": f"Regex tìm kiếm không hợp lệ: {exc}"}

    if use_regex:
        replacement = replacement_template(replacement)
        try:
            pattern.sub(replacement, "", count=1)
        except (re.error, IndexError) as exc:
            return {"status": "error", "message": f"Mẫu thay thế không hợp lệ: {exc}"}

    newline = re.compile(r"\r\n?|\n")
    first_break = newline.search(original)
    default_eol = first_break[0] if first_break else "\n"
    crlf_offsets = []

    def normalize_break(match):
        if match[0] == "\r\n":
            crlf_offsets.append(match.start() - len(crlf_offsets))
        return "\n"

    content = newline.sub(normalize_break, original)
    line_breaks = [match.start() for match in re.finditer("\n", content)]

    def original_offset(offset):
        return offset + bisect_left(crlf_offsets, offset)

    changes = []
    spans = []
    parts = []
    previous = 0
    count = 0
    for count, match in enumerate(pattern.finditer(content), 1):
        before = match[0]
        after = normalize_newlines(match.expand(replacement)) if use_regex else replacement
        if before == after:
            continue
        start = original_offset(match.start())
        end = original_offset(match.end())
        parts.append(original[previous:start])
        if "\n" in after:
            matched_break = newline.search(original, start, end)
            eol = matched_break[0] if matched_break else default_eol
            applied = after.replace("\n", eol)
        else:
            applied = after
        parts.append(applied)
        previous = end
        start_byte = len(original[:start].encode("utf-8"))
        end_byte = len(original[:end].encode("utf-8"))
        changes.append({
            "index": len(changes) + 1,
            "line_number": bisect_left(line_breaks, match.start()) + 1,
            "before": before,
            "after": after,
        })
        spans.append({
            "start_byte": start_byte,
            "end_byte": end_byte,
            "applied_text": applied,
        })

    parts.append(original[previous:])
    return {
        "status": "ok",
        "new_content": "".join(parts),
        "count": count,
        "toc_entries": None,
        "changes": changes,
        "spans": spans,
    }


def run_find(req):
    content = normalize_newlines(req["content"])
    search = req["search"]
    if not search:
        return {"status": "error", "message": "Hãy nhập nội dung cần tìm."}

    use_regex = bool(req.get("use_regex"))
    whole_word = bool(req.get("whole_word"))
    match_case = bool(req.get("match_case"))
    search_up = bool(req.get("search_up"))
    try:
        pattern = compile_search_pattern(search, use_regex, whole_word, match_case)
    except (re.error, ValueError) as exc:
        return {"status": "error", "message": f"Regex tìm kiếm không hợp lệ: {exc}"}

    matches = list(pattern.finditer(content))
    if not matches:
        return {
            "status": "find_ok",
            "found": False,
            "start_utf16": 0,
            "end_utf16": 0,
            "line_number": 0,
            "matched_text": "",
            "wrapped": False,
        }

    cursor_u16 = int(req.get("cursor_utf16") or 0)
    sel_start_u16 = req.get("selection_start_utf16")
    anchor_u16 = sel_start_u16 if (search_up and sel_start_u16 is not None) else cursor_u16
    anchor = char_index_from_utf16(content, anchor_u16)

    wrapped = False
    if search_up:
        before = [m for m in matches if m.start() < anchor]
        if before:
            chosen = before[-1]
        else:
            chosen = matches[-1]
            wrapped = True
    else:
        after = [m for m in matches if m.start() >= anchor]
        if after:
            chosen = after[0]
        else:
            chosen = matches[0]
            wrapped = True

    start_u16 = utf16_len(content[: chosen.start()])
    end_u16 = start_u16 + utf16_len(chosen.group(0))
    return {
        "status": "find_ok",
        "found": True,
        "start_utf16": start_u16,
        "end_utf16": end_u16,
        "line_number": line_number_at(content, chosen.start()),
        "matched_text": chosen.group(0),
        "wrapped": wrapped,
    }


def run_replace_content(req):
    content = normalize_newlines(req["content"])
    search = req["search"]
    if not search:
        return {"status": "error", "message": "Hãy nhập nội dung cần tìm."}

    use_regex = bool(req.get("use_regex"))
    whole_word = bool(req.get("whole_word"))
    match_case = bool(req.get("match_case"))
    replacement = normalize_newlines(req["replacement"])
    limit = req.get("limit")
    if limit is not None:
        limit = max(1, int(limit))

    try:
        pattern = compile_search_pattern(search, use_regex, whole_word, match_case)
    except (re.error, ValueError) as exc:
        return {"status": "error", "message": f"Regex tìm kiếm không hợp lệ: {exc}"}

    repl = replacement_template(replacement) if use_regex else replacement
    if use_regex:
        try:
            pattern.sub(repl, "", count=1)
        except (re.error, IndexError) as exc:
            return {"status": "error", "message": f"Mẫu thay thế không hợp lệ: {exc}"}

    changes = []
    parts = []
    previous = 0
    count = 0
    truncated = False
    for count, match in enumerate(pattern.finditer(content), 1):
        expanded = normalize_newlines(match.expand(repl)) if use_regex else replacement
        parts.append(content[previous : match.start()])
        parts.append(expanded)
        previous = match.end()
        if limit is None or len(changes) < limit:
            line_no, before, after = preview_line_change(content, match.start(), match.end(), expanded)
            changes.append(
                {
                    "index": count,
                    "line_number": line_no,
                    "matched": " ".join(match.group(0).split())[:180],
                    "before": before,
                    "after": after,
                }
            )
        else:
            truncated = True

    parts.append(content[previous:])
    return {
        "status": "content_ok",
        "new_content": "".join(parts),
        "count": count,
        "toc_entries": None,
        "changes": changes,
        "truncated": truncated,
    }


def run_split_content(req):
    content = normalize_newlines(req["content"])
    regex = req["regex"]
    position = req.get("position") or "before"
    if not regex:
        return {"status": "error", "message": "Vui lòng nhập regex."}
    try:
        matches = list(re.finditer(regex, content, re.MULTILINE))
    except re.error as exc:
        return {"status": "error", "message": f"Regex không hợp lệ: {exc}"}
    if not matches:
        return {"status": "error", "message": "Không tìm thấy điểm chia nào."}

    split_points = [match.end() if position == "after" else match.start() for match in matches]
    split_points.insert(0, 0)
    split_points.append(len(content))

    chunks = []
    u16_cursor = 0
    for idx in range(len(split_points) - 1):
        start = split_points[idx]
        end = split_points[idx + 1]
        chunk = content[start:end]
        chunk_u16 = utf16_len(chunk)
        cleaned = " ".join(chunk.strip().split())
        preview = cleaned[:180] + ("..." if len(cleaned) > 180 else "")
        chunks.append(
            {
                "index": idx + 1,
                "start_utf16": u16_cursor,
                "end_utf16": u16_cursor + chunk_u16,
                "preview": preview,
                "char_len": len(chunk),
                "content": chunk,
            }
        )
        u16_cursor += chunk_u16

    return {"status": "split_ok", "chunks": chunks}


def run_search_chunks(req):
    chunks = req.get("chunks") or []
    query = (req.get("query") or "").strip()
    use_regex = bool(req.get("use_regex"))
    if not query:
        return {"status": "error", "message": "Nhập nội dung cần tìm."}
    try:
        if use_regex:
            matcher = re.compile(query, re.MULTILINE)
        else:
            matcher = re.compile(re.escape(query), re.IGNORECASE)
    except re.error as exc:
        return {"status": "error", "message": f"Regex không hợp lệ: {exc}"}

    display_limit = 1000
    total = 0
    hits = []
    for chunk_index, chunk in enumerate(chunks):
        text = chunk or ""
        for match in matcher.finditer(text):
            total += 1
            if total > display_limit:
                continue
            line_no = text.count("\n", 0, match.start()) + 1
            snippet = " ".join(match.group(0).split())
            if len(snippet) > 180:
                snippet = snippet[:180] + "..."
            hits.append(
                {
                    "index": total,
                    "chunk_index": chunk_index,
                    "line_number": line_no,
                    "snippet": snippet,
                }
            )
    return {"status": "search_chunks_ok", "total": total, "hits": hits}


def main():
    req = json.loads(sys.stdin.read())
    action = req.get("action")
    if action == "renumber":
        result = run_renumber(req)
    elif action == "apply_toc":
        result = run_apply_toc(req)
    elif action == "replace":
        result = run_replace(req)
    elif action == "find":
        result = run_find(req)
    elif action == "replace_content":
        result = run_replace_content(req)
    elif action == "split_content":
        result = run_split_content(req)
    elif action == "search_chunks":
        result = run_search_chunks(req)
    else:
        result = {"status": "error", "message": f"Không hỗ trợ thao tác: {action}"}
    sys.stdout.write(json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    main()
