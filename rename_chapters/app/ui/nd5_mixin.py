from __future__ import annotations

import datetime
import hashlib
import os
import re
import io
import json
import time
import html
import zipfile
import random
import threading
import subprocess
import sys
import shutil
import tempfile
from typing import Optional

import tkinter as tk
from tkinter import ttk, filedialog, messagebox, scrolledtext

from packaging.version import parse as parse_version

from app.nd5.loader import load_nd5_plugins
from app.nd5.plugin_api import ND5Context
from app.nd5.vbook_bridge_plugin import ReaderVBookBridgePlugin
from app.core.browser_cookies import load_browser_cookie_jar
from app.core.fanqie_bridge_auth import build_fanqie_bridge_headers
from app.paths import BASE_DIR
from app.ui.constants import DEFAULT_API_SETTINGS, DEFAULT_ND5_OPTIONS

_Popen = subprocess.Popen
CREATE_NO_WINDOW = 0x08000000 if sys.platform == "win32" else 0


_HEIF_REGISTERED = False


def _ensure_pillow_heif_opener():
    global _HEIF_REGISTERED
    if _HEIF_REGISTERED:
        return
    try:
        import pillow_heif

        pillow_heif.register_heif_opener()
        _HEIF_REGISTERED = True
    except Exception:
        pass


def _normalize_nd5_cover_bytes(data: Optional[bytes]) -> Optional[bytes]:
    if not data:
        return None
    _ensure_pillow_heif_opener()
    try:
        from PIL import Image

        with Image.open(io.BytesIO(data)) as img:
            fmt = (img.format or "").upper()
            if fmt in ("JPEG", "PNG"):
                return data
            if img.mode in ("RGBA", "LA") or (img.mode == "P" and "transparency" in img.info):
                rgba = img.convert("RGBA")
                bg = Image.new("RGB", rgba.size, (255, 255, 255))
                bg.paste(rgba, mask=rgba.split()[3])
                rgb = bg
            elif img.mode != "RGB":
                rgb = img.convert("RGB")
            else:
                rgb = img
            buf = io.BytesIO()
            rgb.save(buf, format="JPEG", quality=92)
            return buf.getvalue()
    except Exception:
        return data


def _nd5_requests():
    import requests

    return requests


def _nd5_beautiful_soup():
    from bs4 import BeautifulSoup

    return BeautifulSoup


class ND5Mixin:
    @staticmethod
    def _nd5_max_batch_size() -> int:
        return 64

    def _nd5_reader_server_port(self) -> int:
        fallback = 17171
        cfg = self.app_config.get("reader_manager") if isinstance(getattr(self, "app_config", None), dict) else {}
        if not isinstance(cfg, dict):
            cfg = {}
        try:
            port = int(cfg.get("port", fallback))
        except Exception:
            port = fallback
        if port < 1 or port > 65535:
            port = fallback
        return port

    def _nd5_reader_server_alive(self, timeout: float = 0.8) -> bool:
        try:
            if hasattr(self, "_reader_server_alive"):
                return bool(self._reader_server_alive(timeout=max(0.3, float(timeout))))  # type: ignore[attr-defined]
        except Exception:
            pass
        port = self._nd5_reader_server_port()
        url = f"http://127.0.0.1:{port}/api/health"
        try:
            resp = _nd5_requests().get(url, timeout=max(0.3, float(timeout)))
            return bool(resp.ok)
        except Exception:
            return False

    def _nd5_require_reader_server_for_vbook(self, *, show_message: bool = True) -> bool:
        if self._nd5_reader_server_alive():
            return True
        if show_message:
            try:
                messagebox.showwarning(
                    "vBook extension",
                    "Cần mở Reader Server trước khi dùng extension vBook.\nVào tab Đọc truyện để khởi chạy server.",
                    parent=self,
                )
            except Exception:
                pass
        try:
            self.log("Không bắt được ext vbook. Reader Server chưa chạy.")
        except Exception:
            pass
        return False

    def _nd5_reader_server_base_url(self) -> str:
        return f"http://127.0.0.1:{self._nd5_reader_server_port()}"

    def _nd5_reader_api_request(
        self,
        method: str,
        path: str,
        *,
        payload: dict | None = None,
        timeout: float = 8.0,
    ) -> dict:
        route = str(path or "").strip()
        if not route.startswith("/"):
            route = "/" + route
        url = f"{self._nd5_reader_server_base_url()}{route}"
        kwargs: dict = {"timeout": max(1.0, float(timeout or 0))}
        if payload is not None:
            kwargs["json"] = payload
        resp = _nd5_requests().request(method.upper(), url, **kwargs)
        try:
            data = resp.json() if resp.content else {}
        except Exception:
            data = {}
        if not resp.ok:
            message = str((data or {}).get("message") or f"HTTP {resp.status_code}").strip()
            details = (data or {}).get("details")
            if details:
                message = f"{message} | {details}"
            raise RuntimeError(message)
        if not isinstance(data, dict):
            raise RuntimeError("Reader API trả về dữ liệu không hợp lệ.")
        return data

    def _nd5_get_plugin_values(self, plugin_id: str) -> dict:
        pid = str(plugin_id or "").strip()
        if not pid:
            return {}
        store = self.app_config.get("nd5_plugin_values")
        if not isinstance(store, dict):
            return {}
        raw = store.get(pid)
        return self._nd5_normalize_plugin_values(pid, raw if isinstance(raw, dict) else {})

    def _nd5_save_plugin_values(self, plugin_id: str, values: dict):
        pid = str(plugin_id or "").strip()
        if not pid:
            return
        store = self.app_config.get("nd5_plugin_values")
        if not isinstance(store, dict):
            store = {}
        store = dict(store)
        clean_values = self._nd5_normalize_plugin_values(pid, dict(values or {}))
        if clean_values:
            store[pid] = clean_values
        else:
            store.pop(pid, None)
        self.app_config["nd5_plugin_values"] = store
        try:
            self.save_config()
        except Exception:
            pass

    @staticmethod
    def _nd5_parse_int(value, default: int, min_value: int, max_value: int) -> int:
        try:
            num = int(value)
        except Exception:
            return default
        if num < min_value:
            num = min_value
        if num > max_value:
            num = max_value
        return num

    @staticmethod
    def _nd5_parse_float(value, default: float, min_value: float) -> float:
        try:
            num = float(value)
        except Exception:
            return default
        if num < min_value:
            num = min_value
        return num

    def _nd5_global_batch_size_default(self) -> int:
        return self._nd5_parse_int(DEFAULT_ND5_OPTIONS.get("batch_size", 1), 1, 1, self._nd5_max_batch_size())

    def _nd5_default_batch_size_for_plugin(self, plugin_id: str, *, is_vbook_bridge: bool = False) -> int:
        pid = str(plugin_id or "").strip()
        if is_vbook_bridge or pid.startswith("vbook_ext::"):
            return 1
        if pid == "fanqie":
            return 20
        return self._nd5_global_batch_size_default()

    def _nd5_parse_batch_size_for_plugin(
        self,
        plugin_id: str,
        value,
        *,
        default: Optional[int] = None,
        is_vbook_bridge: bool = False,
    ) -> int:
        pid = str(plugin_id or "").strip()
        fallback = default if default is not None else self._nd5_default_batch_size_for_plugin(
            pid,
            is_vbook_bridge=is_vbook_bridge,
        )
        max_value = 20 if pid == "fanqie" else self._nd5_max_batch_size()
        return self._nd5_parse_int(value, fallback, 1, max_value)

    def _nd5_normalize_global_options(self, options: Optional[dict] = None) -> dict:
        raw = dict(options or {})
        normalized = dict(DEFAULT_ND5_OPTIONS)
        for key, value in raw.items():
            if key in {"download_threads", "batch_workers"}:
                continue
            normalized[key] = value
        normalized["batch_size"] = self._nd5_parse_int(
            raw.get("batch_size", raw.get("batch_workers", normalized.get("batch_size", 1))),
            self._nd5_global_batch_size_default(),
            1,
            self._nd5_max_batch_size(),
        )
        return normalized

    def _nd5_normalize_plugin_values(self, plugin_id: str, values: Optional[dict]) -> dict:
        if not isinstance(values, dict):
            return {}
        pid = str(plugin_id or "").strip()
        normalized = dict(values)

        def _promote(new_key: str, aliases: tuple[str, ...]):
            if new_key in normalized and str(normalized.get(new_key)).strip() != "":
                pass
            else:
                for alias in aliases:
                    if alias in normalized and str(normalized.get(alias)).strip() != "":
                        normalized[new_key] = normalized.get(alias)
                        break
            for alias in aliases:
                normalized.pop(alias, None)

        _promote("nd5_req_delay_min", ("nd5_delay_min",))
        _promote("nd5_req_delay_max", ("nd5_delay_max",))
        _promote("nd5_request_retries", ("nd5_retry",))
        _promote("nd5_batch_size", ("nd5_batch_workers", "nd5_download_threads", "nd5_threads"))

        if "nd5_req_delay_min" in normalized:
            normalized["nd5_req_delay_min"] = self._nd5_parse_float(normalized.get("nd5_req_delay_min"), 0.0, 0.0)
        if "nd5_req_delay_max" in normalized:
            base_min = self._nd5_parse_float(normalized.get("nd5_req_delay_min", 0.0), 0.0, 0.0)
            normalized["nd5_req_delay_max"] = self._nd5_parse_float(normalized.get("nd5_req_delay_max"), base_min, base_min)
        if "nd5_request_retries" in normalized:
            normalized["nd5_request_retries"] = self._nd5_parse_int(
                normalized.get("nd5_request_retries"),
                DEFAULT_ND5_OPTIONS["request_retries"],
                1,
                99,
            )
        if "nd5_batch_size" in normalized:
            normalized["nd5_batch_size"] = self._nd5_parse_batch_size_for_plugin(
                pid,
                normalized.get("nd5_batch_size"),
                default=self._nd5_default_batch_size_for_plugin(pid),
            )
        return normalized

    def _nd5_normalize_plugin_store(self) -> bool:
        store = self.app_config.get("nd5_plugin_values")
        if not isinstance(store, dict):
            return False
        changed = False
        normalized_store = {}
        for pid, raw in store.items():
            if not isinstance(raw, dict):
                changed = True
                continue
            cleaned = self._nd5_normalize_plugin_values(str(pid), raw)
            if cleaned:
                normalized_store[str(pid)] = cleaned
            if cleaned != raw:
                changed = True
        if changed:
            self.app_config["nd5_plugin_values"] = normalized_store
        return changed

    def _nd5_runtime_options_for_plugin(
        self,
        plugin_id: str,
        *,
        is_vbook_bridge: bool = False,
        plugin_values: Optional[dict] = None,
        global_overrides: Optional[dict] = None,
    ) -> dict:
        opts = self._nd5_normalize_global_options(getattr(self, "nd5_options", {}) or {})
        if isinstance(global_overrides, dict):
            for key in ("req_delay_min", "req_delay_max", "request_retries", "batch_size"):
                if key in global_overrides:
                    opts[key] = global_overrides.get(key)
        global_delay_min = self._nd5_parse_float(
            opts.get("req_delay_min", DEFAULT_ND5_OPTIONS["req_delay_min"]),
            DEFAULT_ND5_OPTIONS["req_delay_min"],
            0.0,
        )
        global_delay_max = self._nd5_parse_float(
            opts.get("req_delay_max", DEFAULT_ND5_OPTIONS["req_delay_max"]),
            DEFAULT_ND5_OPTIONS["req_delay_max"],
            global_delay_min,
        )
        if global_delay_max < global_delay_min:
            global_delay_max = global_delay_min
        global_retries = self._nd5_parse_int(
            opts.get("request_retries", DEFAULT_ND5_OPTIONS["request_retries"]),
            DEFAULT_ND5_OPTIONS["request_retries"],
            1,
            99,
        )
        global_batch_size = self._nd5_parse_int(
            opts.get("batch_size", self._nd5_global_batch_size_default()),
            self._nd5_global_batch_size_default(),
            1,
            self._nd5_max_batch_size(),
        )

        pid = str(plugin_id or "").strip()
        if is_vbook_bridge or pid.startswith("vbook_ext::"):
            # vBook bridge chạy queue/cache bên Reader, không dùng throttle/retry/batch của ND5.
            return {
                "req_delay_min": 0.0,
                "req_delay_max": 0.0,
                "request_retries": 1,
                "batch_size": 1,
                "batch_workers": 1,
                "download_threads": 1,
                "source": "reader_vbook_managed",
            }

        values = self._nd5_normalize_plugin_values(
            pid,
            dict(plugin_values) if isinstance(plugin_values, dict) else self._nd5_get_plugin_values(pid),
        )

        def _get_first(keys):
            for key in keys:
                if key in values and str(values.get(key)).strip() != "":
                    return values.get(key)
            return None

        delay_min_val = _get_first(["nd5_req_delay_min", "nd5_delay_min"])
        delay_max_val = _get_first(["nd5_req_delay_max", "nd5_delay_max"])
        retry_val = _get_first(["nd5_request_retries", "nd5_retry"])
        batch_size_val = _get_first(["nd5_batch_size", "nd5_batch_workers", "nd5_download_threads", "nd5_threads"])

        delay_min = self._nd5_parse_float(delay_min_val, global_delay_min, 0.0)
        delay_max = self._nd5_parse_float(delay_max_val, global_delay_max, delay_min)
        if delay_max < delay_min:
            delay_max = delay_min
        retries = self._nd5_parse_int(retry_val, global_retries, 1, 99)
        default_batch_size = self._nd5_default_batch_size_for_plugin(pid)
        if pid != "fanqie":
            default_batch_size = global_batch_size
        batch_size = self._nd5_parse_batch_size_for_plugin(
            pid,
            batch_size_val,
            default=default_batch_size,
        )

        return {
            "req_delay_min": delay_min,
            "req_delay_max": delay_max,
            "request_retries": retries,
            "batch_size": batch_size,
            "batch_workers": batch_size,
            "download_threads": batch_size,
            "source": "plugin_override" if any(v is not None for v in [delay_min_val, delay_max_val, retry_val, batch_size_val]) else "global",
        }

    def _nd5_list_reader_vbook_plugins(self):
        if not self._nd5_require_reader_server_for_vbook(show_message=False):
            return []
        try:
            data = self._nd5_reader_api_request("GET", "/api/vbook/plugins", timeout=4.0)
        except Exception as exc:
            try:
                self.log(f"[ND5] Khong tai duoc danh sach vBook ext tu Reader: {exc}")
            except Exception:
                pass
            return []
        items = data.get("items") if isinstance(data.get("items"), list) else []
        out = []
        for row in items:
            if not isinstance(row, dict):
                continue
            plugin_id = str(row.get("plugin_id") or "").strip()
            if not plugin_id:
                continue
            try:
                out.append(
                    ReaderVBookBridgePlugin(
                        reader_base_url=self._nd5_reader_server_base_url(),
                        plugin_payload=row,
                    )
                )
            except Exception:
                continue
        return out

    def _nd5_sync_vbook_download_to_reader(
        self,
        *,
        plugin: object,
        book_url: str,
        selected_numbers: set[int] | None = None,
    ) -> dict:
        if not getattr(plugin, "is_vbook_bridge", False):
            return {"ok": False, "reason": "not_vbook_bridge"}
        if not self._nd5_require_reader_server_for_vbook(show_message=False):
            return {"ok": False, "reason": "reader_offline"}
        plugin_id = str(getattr(plugin, "vbook_plugin_id", "") or "").strip()
        source_url = str(book_url or "").strip()
        if not plugin_id or not source_url:
            return {"ok": False, "reason": "missing_input"}

        imported = self._nd5_reader_api_request(
            "POST",
            "/api/library/import-url",
            payload={"url": source_url, "plugin_id": plugin_id},
            timeout=15.0,
        )
        book = imported.get("book") if isinstance(imported.get("book"), dict) else {}
        book_id = str(book.get("book_id") or "").strip()
        if not book_id:
            return {"ok": False, "reason": "missing_book_id"}

        try:
            self._nd5_reader_api_request(
                "POST",
                f"/api/library/book/{book_id}/refresh-toc",
                payload={},
                timeout=20.0,
            )
            refreshed = self._nd5_reader_api_request(
                "GET",
                f"/api/library/book/{book_id}",
                timeout=15.0,
            )
            if isinstance(refreshed.get("book"), dict):
                book = refreshed.get("book") or book
        except Exception as exc:
            try:
                self.log(f"[ND5] Khong refresh duoc TOC Reader truoc khi enqueue: {exc}")
            except Exception:
                pass

        chapter_ids = []
        if selected_numbers:
            chapters = book.get("chapters") if isinstance(book.get("chapters"), list) else []
            wanted = {int(x) for x in selected_numbers if isinstance(x, int) and x > 0}
            for row in chapters:
                if not isinstance(row, dict):
                    continue
                try:
                    order = int(row.get("chapter_order") or 0)
                except Exception:
                    order = 0
                if order in wanted:
                    cid = str(row.get("chapter_id") or "").strip()
                    if cid:
                        chapter_ids.append(cid)

        payload = {"chapter_ids": chapter_ids} if chapter_ids else {}
        queued = self._nd5_reader_api_request(
            "POST",
            f"/api/library/book/{book_id}/download",
            payload=payload,
            timeout=10.0,
        )
        job = queued.get("job") if isinstance(queued.get("job"), dict) else {}
        return {
            "ok": True,
            "book_id": book_id,
            "job_id": str(job.get("job_id") or "").strip(),
            "chapter_ids": chapter_ids,
            "already_downloaded": bool(queued.get("already_downloaded")),
        }

    def _nd5_reader_list_download_jobs(self, *, timeout: float = 5.0) -> list[dict]:
        if not self._nd5_require_reader_server_for_vbook(show_message=False):
            return []
        data = self._nd5_reader_api_request("GET", "/api/library/download/jobs", timeout=timeout)
        items = data.get("items") if isinstance(data.get("items"), list) else []
        out = []
        for row in items:
            if isinstance(row, dict):
                out.append(row)
        return out

    def _nd5_reader_stop_download_jobs_for_book(self, book_id: str) -> int:
        bid = str(book_id or "").strip()
        if not bid:
            return 0
        try:
            jobs = self._nd5_reader_list_download_jobs(timeout=6.0)
        except Exception:
            return 0
        stopped = 0
        for job in jobs:
            if str(job.get("book_id") or "").strip() != bid:
                continue
            jid = str(job.get("job_id") or "").strip()
            if not jid:
                continue
            try:
                self._nd5_reader_api_request(
                    "POST",
                    f"/api/library/download/{jid}/stop",
                    payload={},
                    timeout=6.0,
                )
                stopped += 1
            except Exception:
                continue
        return stopped

    def _get_fanqie_bridge_port(self) -> int:
        fallback = int(DEFAULT_API_SETTINGS.get("fanqie_bridge_port", 9999))
        cfg = self.api_settings if isinstance(getattr(self, "api_settings", None), dict) else {}
        try:
            port = int(cfg.get("fanqie_bridge_port", fallback))
        except Exception:
            port = fallback
        if port < 1 or port > 65535:
            port = fallback
        return port

    def _save_fanqie_bridge_port(self, port: int):
        try:
            port = int(port)
        except Exception:
            port = int(DEFAULT_API_SETTINGS.get("fanqie_bridge_port", 9999))
        if port < 1 or port > 65535:
            port = int(DEFAULT_API_SETTINGS.get("fanqie_bridge_port", 9999))
        if not isinstance(getattr(self, "api_settings", None), dict):
            self.api_settings = dict(DEFAULT_API_SETTINGS)
        self.api_settings["fanqie_bridge_port"] = port
        try:
            self.app_config["api_settings"] = dict(self.api_settings)
        except Exception:
            pass
        self._fanqie_bridge_format_txt_cache = None
        try:
            self.save_config()
        except Exception:
            pass
        return port

    def _fanqie_bridge_base_url(self) -> str:
        return f"http://127.0.0.1:{self._get_fanqie_bridge_port()}"

    def _fanqie_bridge_url(self, path: str) -> str:
        p = (path or "").strip()
        if not p.startswith("/"):
            p = "/" + p
        return f"{self._fanqie_bridge_base_url()}{p}"

    def _fanqie_bridge_health(self, timeout: float = 5.0):
        url = self._fanqie_bridge_url("/healthz")
        try:
            hdrs = build_fanqie_bridge_headers(url, "GET", {"Accept": "application/json"})
            resp = _nd5_requests().get(url, headers=hdrs, proxies=None, timeout=max(1.0, float(timeout or 0)))
            data = {}
            if (resp.headers.get("content-type", "") or "").lower().startswith("application/json"):
                try:
                    data = resp.json() or {}
                except Exception:
                    data = {}
            return {"ok": bool(resp.ok), "status_code": int(resp.status_code), "data": data, "error": ""}
        except Exception as exc:
            return {"ok": False, "status_code": 0, "data": {}, "error": str(exc)}

    def _fanqie_bridge_supports_format_txt(self) -> bool:
        port = self._get_fanqie_bridge_port()
        now = time.time()
        cache = getattr(self, "_fanqie_bridge_format_txt_cache", None)
        if isinstance(cache, dict) and cache.get("port") == port and now - float(cache.get("time") or 0) < 300:
            return bool(cache.get("ok"))
        ok = False
        health = self._fanqie_bridge_health(timeout=2.0)
        data = health.get("data") if isinstance(health, dict) else {}
        if health.get("ok") and isinstance(data, dict):
            try:
                bridge_version = data.get("bridge_version") or data.get("bridgeVersion") or data.get("api_version")
                ok = int(bridge_version or 0) >= 2
            except Exception:
                ok = False
            if not ok:
                try:
                    ok = parse_version(str(data.get("version") or "0")) >= parse_version("1.0.1")
                except Exception:
                    ok = False
        self._fanqie_bridge_format_txt_cache = {"port": port, "ok": ok, "time": now}
        return ok

    def _is_fanqie_bridge_proc_running(self) -> bool:
        proc = getattr(self, "_fanqie_bridge_proc", None)
        return bool(proc and proc.poll() is None)

    def _fanqie_bridge_log_dir(self) -> str:
        path = os.path.join(BASE_DIR, "local", "fanqie_bridge")
        os.makedirs(path, exist_ok=True)
        return path

    def _fanqie_bridge_log_path(self) -> str:
        return os.path.join(self._fanqie_bridge_log_dir(), "server.log")

    def _fanqie_bridge_cleanup_old_logs(self):
        today = datetime.date.today()
        log_dir = self._fanqie_bridge_log_dir()
        try:
            for name in os.listdir(log_dir):
                path = os.path.join(log_dir, name)
                if not os.path.isfile(path):
                    continue
                if not name.lower().endswith(".log"):
                    continue
                try:
                    modified = datetime.datetime.fromtimestamp(os.path.getmtime(path)).date()
                except Exception:
                    modified = None
                if modified != today:
                    try:
                        os.remove(path)
                    except Exception:
                        pass
        except Exception:
            pass

    def _fanqie_bridge_read_log_tail(self, max_bytes: int = 65536) -> str:
        path = self._fanqie_bridge_log_path()
        if not os.path.isfile(path):
            return ""
        try:
            size = os.path.getsize(path)
            with open(path, "rb") as f:
                if size > max_bytes:
                    f.seek(size - max_bytes)
                raw = f.read()
            return raw.decode("utf-8", errors="ignore").replace("\r\n", "\n").replace("\r", "\n")
        except Exception:
            return ""

    def _ensure_fanqie_bridge_running(self):
        """Khởi chạy tools/fanqie_bridge_win.exe âm thầm nếu có (cổng lấy từ cài đặt)."""
        try:
            exe_path = os.path.join(BASE_DIR, "tools", "fanqie_bridge_win.exe")
            if not os.path.isfile(exe_path):
                return False
            if getattr(self, "_fanqie_bridge_proc", None) and self._fanqie_bridge_proc.poll() is None:  # type: ignore[attr-defined]
                return True
            try:
                old_fp = getattr(self, "_fanqie_bridge_log_fp", None)
                if old_fp:
                    old_fp.close()
            except Exception:
                pass
            self._fanqie_bridge_log_fp = None  # type: ignore[attr-defined]
            port = self._get_fanqie_bridge_port()
            creation = 0
            try:
                creation = CREATE_NO_WINDOW
            except Exception:
                creation = 0
            self._fanqie_bridge_cleanup_old_logs()
            log_path = self._fanqie_bridge_log_path()
            log_fp = open(log_path, "ab")
            env = os.environ.copy()
            env["PORT"] = str(port)
            env["HOST"] = "127.0.0.1"
            env["FANQIE_BRIDGE_STORE_DIR"] = self._fanqie_bridge_log_dir()
            self._fanqie_bridge_proc = _Popen(  # type: ignore[attr-defined]
                [exe_path],
                creationflags=creation,
                stdout=log_fp,
                stderr=subprocess.STDOUT,
                env=env,
            )
            self._fanqie_bridge_log_fp = log_fp  # type: ignore[attr-defined]
            return True
        except Exception as exc:
            try:
                fp = getattr(self, "_fanqie_bridge_log_fp", None)
                if fp:
                    fp.close()
            except Exception:
                pass
            self._fanqie_bridge_log_fp = None  # type: ignore[attr-defined]
            try:
                self.log(f"[Fanqie] Không khởi chạy được bridge: {exc}")
            except Exception:
                pass
            return False

    def _stop_fanqie_bridge(self):
        """Tắt tiến trình fanqie_bridge nếu đang chạy."""
        proc = getattr(self, "_fanqie_bridge_proc", None)
        had_managed_proc = bool(proc)
        if proc:
            try:
                if proc.poll() is None:
                    try:
                        proc.terminate()
                    except Exception:
                        pass
                    for _ in range(5):
                        if proc.poll() is not None:
                            break
                        time.sleep(0.2)
                    if proc.poll() is None:
                        try:
                            proc.kill()
                        except Exception:
                            pass
            except Exception as exc:
                try:
                    self.log(f"[Fanqie] Không tắt được bridge: {exc}")
                except Exception:
                    pass
            finally:
                self._fanqie_bridge_proc = None
        try:
            fp = getattr(self, "_fanqie_bridge_log_fp", None)
            if fp:
                fp.close()
        except Exception:
            pass
        self._fanqie_bridge_log_fp = None  # type: ignore[attr-defined]
        if had_managed_proc and sys.platform.startswith("win"):
            try:
                subprocess.run(
                    ["taskkill", "/IM", "fanqie_bridge_win.exe", "/F", "/T"],
                    check=False,
                    creationflags=CREATE_NO_WINDOW if 'CREATE_NO_WINDOW' in globals() else 0,
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                )
            except Exception:
                pass

    def _fanqie_progress_dir(self) -> str:
        path = os.path.join(BASE_DIR, "local", "fanqie_progress")
        os.makedirs(path, exist_ok=True)
        return path

    def _fanqie_progress_path(self, book_id: str) -> str:
        safe = re.sub(r"[^A-Za-z0-9_-]+", "_", book_id or "unknown")
        return os.path.join(self._fanqie_progress_dir(), f"{safe}.json")

    def _fanqie_load_progress(self, book_id: str):
        if not book_id:
            return None
        try:
            path = self._fanqie_progress_path(book_id)
            if not os.path.isfile(path):
                return None
            with open(path, "r", encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            return None

    def _fanqie_save_progress(self, book_id: str, data: dict):
        if not book_id or not isinstance(data, dict):
            return
        try:
            path = self._fanqie_progress_path(book_id)
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, "w", encoding="utf-8") as f:
                json.dump(data, f, ensure_ascii=False, indent=2)
        except Exception as exc:
            try:
                self.log(f"[Fanqie] Không ghi được tiến độ: {exc}")
            except Exception:
                pass

    def _fanqie_clear_progress_cache(self):
        try:
            cache_dir = os.path.join(BASE_DIR, "local", "fanqie_progress")
            if os.path.isdir(cache_dir):
                shutil.rmtree(cache_dir, ignore_errors=True)
        except Exception:
            pass

    def _nd5_book_cache_dir(self) -> str:
        path = os.path.join(BASE_DIR, "local", "nd5_book_cache")
        os.makedirs(path, exist_ok=True)
        return path

    def _nd5_make_book_cache_key(self, plugin_id: str, book_url: str = "", meta: Optional[dict] = None) -> str:
        pid = re.sub(r"[^A-Za-z0-9_-]+", "_", str(plugin_id or "unknown")).strip("_") or "unknown"
        book_id = ""
        if isinstance(meta, dict):
            for key in ("book_id", "id", "novel_id", "item_id"):
                val = meta.get(key)
                if val not in (None, ""):
                    book_id = str(val).strip()
                    if book_id:
                        break
        raw_url = (book_url or "").strip()
        if not book_id and raw_url:
            m = re.search(
                r"(?:/page/|/book/|/reader/|book(?:_id|id)?=|novel(?:_id|id)?=|id=)(\d{4,})",
                raw_url,
                flags=re.IGNORECASE,
            )
            if not m:
                m = re.search(r"(\d{6,})", raw_url)
            if m:
                book_id = str(m.group(1)).strip()
        if book_id:
            safe_id = re.sub(r"[^A-Za-z0-9_-]+", "_", book_id).strip("_") or "unknown"
            return f"{pid}__id_{safe_id}"
        normalized_url = raw_url.lower().split("#", 1)[0].split("?", 1)[0]
        if normalized_url:
            digest = hashlib.sha1(normalized_url.encode("utf-8", errors="ignore")).hexdigest()[:24]
            return f"{pid}__url_{digest}"
        return f"{pid}__unknown"

    def _nd5_book_cache_path(self, cache_key: str) -> str:
        safe_key = re.sub(r"[^A-Za-z0-9_-]+", "_", str(cache_key or "unknown")).strip("_") or "unknown"
        return os.path.join(self._nd5_book_cache_dir(), f"{safe_key}.json")

    def _nd5_load_book_cache(self, cache_key: str):
        if not cache_key:
            return None
        path = self._nd5_book_cache_path(cache_key)
        if not os.path.isfile(path):
            return None
        try:
            with open(path, "r", encoding="utf-8") as f:
                payload = json.load(f)
            return payload if isinstance(payload, dict) else None
        except Exception:
            return None

    def _nd5_save_book_cache(
        self,
        plugin_id: str,
        book_url: str = "",
        meta: Optional[dict] = None,
        toc: Optional[list] = None,
        chapters: Optional[dict] = None,
        cache_key: Optional[str] = None,
    ) -> str:
        key = cache_key or self._nd5_make_book_cache_key(plugin_id, book_url=book_url, meta=meta)
        payload = self._nd5_load_book_cache(key) or {}
        if not isinstance(payload, dict):
            payload = {}
        payload["version"] = int(payload.get("version") or 1)
        payload["cache_key"] = key
        payload["plugin_id"] = str(plugin_id or payload.get("plugin_id") or "unknown")
        if book_url:
            payload["book_url"] = str(book_url)
        if isinstance(meta, dict):
            payload["meta"] = dict(meta)
        if isinstance(toc, list):
            payload["toc"] = list(toc)
        if chapters is not None:
            normalized_chapters = {}
            if isinstance(chapters, dict):
                for cid, entry in chapters.items():
                    chapter_id = str(cid or "").strip()
                    if not chapter_id:
                        continue
                    if isinstance(entry, dict):
                        content = entry.get("content")
                        if content in (None, ""):
                            continue
                        normalized_chapters[chapter_id] = {
                            "title": str(entry.get("title") or ""),
                            "content": content,
                        }
                    elif isinstance(entry, str):
                        text = entry.strip()
                        if text:
                            normalized_chapters[chapter_id] = {"title": "", "content": text}
            payload["chapters"] = normalized_chapters

        meta_obj = payload.get("meta") if isinstance(payload.get("meta"), dict) else {}
        payload["book_id"] = str(
            (meta_obj or {}).get("book_id")
            or (meta_obj or {}).get("id")
            or payload.get("book_id")
            or ""
        ).strip()
        payload["title"] = str((meta_obj or {}).get("title") or payload.get("title") or "").strip()
        payload["author"] = str((meta_obj or {}).get("author") or payload.get("author") or "").strip()
        payload["toc_count"] = len(payload.get("toc") or [])
        payload["chapters_count"] = len(payload.get("chapters") or {})
        payload["updated_at"] = datetime.datetime.now().isoformat(timespec="seconds")

        path = self._nd5_book_cache_path(key)
        tmp_path = f"{path}.{os.getpid()}.{threading.get_ident()}.tmp"
        try:
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(tmp_path, "w", encoding="utf-8") as f:
                json.dump(payload, f, ensure_ascii=False, indent=2)
            last_exc = None
            for attempt in range(3):
                try:
                    os.replace(tmp_path, path)
                    last_exc = None
                    break
                except Exception as exc:
                    last_exc = exc
                    time.sleep(0.2)
            if last_exc is not None:
                raise last_exc
        except Exception as exc:
            try:
                self.log(f"[ND5] Không lưu được cache truyện: {exc}")
            except Exception:
                pass
            try:
                if os.path.isfile(tmp_path):
                    os.remove(tmp_path)
            except Exception:
                pass
        return key

    def _nd5_list_book_caches(self):
        items = []
        cache_dir = self._nd5_book_cache_dir()
        if not os.path.isdir(cache_dir):
            return items
        for name in os.listdir(cache_dir):
            if not name.lower().endswith(".json"):
                continue
            path = os.path.join(cache_dir, name)
            if not os.path.isfile(path):
                continue
            try:
                with open(path, "r", encoding="utf-8") as f:
                    payload = json.load(f)
                if not isinstance(payload, dict):
                    continue
                key = str(payload.get("cache_key") or os.path.splitext(name)[0]).strip()
                toc_count = payload.get("toc_count")
                if toc_count is None:
                    toc_count = len(payload.get("toc") or [])
                chapters_count = payload.get("chapters_count")
                if chapters_count is None:
                    chapters_count = len(payload.get("chapters") or {})
                items.append(
                    {
                        "cache_key": key,
                        "plugin_id": str(payload.get("plugin_id") or "").strip(),
                        "book_id": str(payload.get("book_id") or "").strip(),
                        "title": str(payload.get("title") or "").strip(),
                        "author": str(payload.get("author") or "").strip(),
                        "toc_count": int(toc_count or 0),
                        "chapters_count": int(chapters_count or 0),
                        "updated_at": str(payload.get("updated_at") or ""),
                        "size_bytes": int(os.path.getsize(path) or 0),
                    }
                )
            except Exception:
                continue
        items.sort(key=lambda x: ((x.get("updated_at") or ""), (x.get("title") or "")), reverse=True)
        return items

    def _nd5_delete_book_cache(self, cache_key: str) -> bool:
        if not cache_key:
            return False
        path = self._nd5_book_cache_path(cache_key)
        try:
            if os.path.isfile(path):
                os.remove(path)
            return True
        except Exception:
            return False

    def _nd5_clear_book_cache(self) -> int:
        removed = 0
        cache_dir = self._nd5_book_cache_dir()
        if not os.path.isdir(cache_dir):
            return removed
        for name in os.listdir(cache_dir):
            if not name.lower().endswith(".json"):
                continue
            path = os.path.join(cache_dir, name)
            if not os.path.isfile(path):
                continue
            try:
                os.remove(path)
                removed += 1
            except Exception:
                pass
        return removed

    def _open_fanqie_bridge_settings(self, parent=None):
        win = getattr(self, "_fanqie_bridge_settings_win", None)
        if win and win.winfo_exists():
            try:
                win.lift()
                win.focus_force()
            except Exception:
                pass
            return

        owner = parent if parent is not None else self
        win = tk.Toplevel(owner)
        self._apply_window_icon(win)
        win.title("Fanqie Setting")
        win.geometry("760x520")
        win.minsize(700, 460)
        win.columnconfigure(0, weight=1)
        win.rowconfigure(3, weight=1)
        self._fanqie_bridge_settings_win = win

        port_var = tk.StringVar(value=str(self._get_fanqie_bridge_port()))
        status_var = tk.StringVar(value="Đang kiểm tra...")
        detail_var = tk.StringVar(value="")
        fanqie_values = self._nd5_get_plugin_values("fanqie")
        fanqie_delay_min_var = tk.StringVar(value=str(fanqie_values.get("nd5_req_delay_min", fanqie_values.get("nd5_delay_min", "")) or ""))
        fanqie_delay_max_var = tk.StringVar(value=str(fanqie_values.get("nd5_req_delay_max", fanqie_values.get("nd5_delay_max", "")) or ""))
        fanqie_retry_var = tk.StringVar(value=str(fanqie_values.get("nd5_request_retries", fanqie_values.get("nd5_retry", "")) or ""))
        fanqie_threads_var = tk.StringVar(
            value=str(fanqie_values.get("nd5_batch_size", self._nd5_default_batch_size_for_plugin("fanqie")) or "")
        )
        _alive = {"ok": True}
        _last_log = {"text": None}
        _poll_job = {"id": None}

        top = ttk.LabelFrame(win, text="Bridge", padding=10)
        top.grid(row=0, column=0, sticky="ew", padx=10, pady=(10, 6))
        top.columnconfigure(1, weight=0)
        top.columnconfigure(2, weight=1)
        ttk.Label(top, text="Cổng:").grid(row=0, column=0, sticky="w")
        ttk.Entry(top, textvariable=port_var, width=12).grid(row=0, column=1, sticky="w", padx=(6, 10))
        button_row = ttk.Frame(top)
        button_row.grid(row=0, column=2, sticky="e")
        ttk.Button(button_row, text="Áp dụng cổng", command=lambda: _apply_port(restart_if_running=True)).pack(side=tk.LEFT, padx=(0, 6))
        ttk.Button(button_row, text="Bật", command=lambda: _start_bridge()).pack(side=tk.LEFT, padx=(0, 6))
        ttk.Button(button_row, text="Tắt", command=lambda: _stop_bridge()).pack(side=tk.LEFT, padx=(0, 6))
        ttk.Button(button_row, text="Reset", command=lambda: _reset_bridge()).pack(side=tk.LEFT)

        perf = ttk.LabelFrame(win, text="Tuỳ chỉnh ND5 cho Fanqie (mặc định batch = 20)", padding=10)
        perf.grid(row=1, column=0, sticky="ew", padx=10, pady=(0, 6))
        perf.columnconfigure(1, weight=1)
        perf.columnconfigure(3, weight=1)
        ttk.Label(perf, text="Delay min (giây):").grid(row=0, column=0, sticky="w")
        ttk.Entry(perf, textvariable=fanqie_delay_min_var, width=10).grid(row=0, column=1, sticky="w", padx=(6, 16))
        ttk.Label(perf, text="Delay max (giây):").grid(row=0, column=2, sticky="w")
        ttk.Entry(perf, textvariable=fanqie_delay_max_var, width=10).grid(row=0, column=3, sticky="w", padx=(6, 0))
        ttk.Label(perf, text="Retry riêng:").grid(row=1, column=0, sticky="w", pady=(8, 0))
        ttk.Entry(perf, textvariable=fanqie_retry_var, width=10).grid(row=1, column=1, sticky="w", padx=(6, 16), pady=(8, 0))
        ttk.Label(perf, text="Batch riêng:").grid(row=1, column=2, sticky="w", pady=(8, 0))
        ttk.Entry(perf, textvariable=fanqie_threads_var, width=10).grid(row=1, column=3, sticky="w", padx=(6, 0), pady=(8, 0))

        perf_btns = ttk.Frame(perf)
        perf_btns.grid(row=2, column=0, columnspan=4, sticky="e", pady=(10, 0))

        stat = ttk.LabelFrame(win, text="Trạng thái", padding=10)
        stat.grid(row=2, column=0, sticky="ew", padx=10, pady=(0, 6))
        stat.columnconfigure(0, weight=1)
        ttk.Label(stat, textvariable=status_var, foreground="#2563eb").grid(row=0, column=0, sticky="w")
        ttk.Label(stat, textvariable=detail_var, foreground="#6b7280").grid(row=1, column=0, sticky="w", pady=(4, 0))

        log_frame = ttk.LabelFrame(win, text="Log mini server (runtime)", padding=8)
        log_frame.grid(row=3, column=0, sticky="nsew", padx=10, pady=(0, 6))
        log_frame.columnconfigure(0, weight=1)
        log_frame.rowconfigure(0, weight=1)
        log_text = scrolledtext.ScrolledText(log_frame, wrap=tk.WORD, state="disabled")
        log_text.grid(row=0, column=0, sticky="nsew")

        foot = ttk.Frame(win, padding=(10, 2))
        foot.grid(row=4, column=0, sticky="ew")
        ttk.Button(foot, text="Làm mới", command=lambda: _refresh_state(force_log=True)).pack(side=tk.LEFT)
        ttk.Button(foot, text="Đóng", command=lambda: _on_close()).pack(side=tk.RIGHT)

        def _set_log(text: str):
            log_text.config(state="normal")
            log_text.delete("1.0", tk.END)
            log_text.insert("1.0", text or "Chưa có log.")
            log_text.config(state="disabled")

        def _refresh_log_text():
            text = self._fanqie_bridge_read_log_tail()
            if _last_log["text"] != text:
                _last_log["text"] = text
                _set_log(text)

        def _refresh_state(force_log=False):
            if not _alive["ok"]:
                return
            port = self._get_fanqie_bridge_port()
            running = self._is_fanqie_bridge_proc_running()
            health = self._fanqie_bridge_health(timeout=2.5)
            if running:
                exe_text = "đang chạy (app)"
            elif health.get("ok"):
                exe_text = "đang chạy (ngoài app)"
            else:
                exe_text = "không chạy"
            if health.get("ok"):
                data = health.get("data") if isinstance(health.get("data"), dict) else {}
                iid = data.get("install_id") or data.get("installId") or "unknown"
                status_var.set(f"PORT {port} | EXE: {exe_text} | API: OK (install_id={iid})")
                detail_var.set("")
            else:
                err = health.get("error") or f"HTTP {health.get('status_code')}"
                status_var.set(f"PORT {port} | EXE: {exe_text} | API: lỗi")
                detail_var.set(str(err))
            if force_log:
                _refresh_log_text()
            else:
                _refresh_log_text()
            if _alive["ok"]:
                try:
                    if _poll_job["id"] is not None:
                        win.after_cancel(_poll_job["id"])
                except Exception:
                    pass
                _poll_job["id"] = win.after(1200, _refresh_state)

        def _save_fanqie_perf():
            payload = self._nd5_get_plugin_values("fanqie")
            try:
                min_raw = fanqie_delay_min_var.get().strip()
                max_raw = fanqie_delay_max_var.get().strip()
                retry_raw = fanqie_retry_var.get().strip()
                threads_raw = fanqie_threads_var.get().strip()

                if min_raw:
                    min_val = self._nd5_parse_float(min_raw, 0.0, 0.0)
                    payload["nd5_req_delay_min"] = min_val
                else:
                    payload.pop("nd5_req_delay_min", None)
                    payload.pop("nd5_delay_min", None)

                if max_raw:
                    base_min = float(payload.get("nd5_req_delay_min", 0.0))
                    max_val = self._nd5_parse_float(max_raw, base_min, base_min)
                    payload["nd5_req_delay_max"] = max_val
                else:
                    payload.pop("nd5_req_delay_max", None)
                    payload.pop("nd5_delay_max", None)

                if retry_raw:
                    payload["nd5_request_retries"] = self._nd5_parse_int(retry_raw, DEFAULT_ND5_OPTIONS["request_retries"], 1, 99)
                else:
                    payload.pop("nd5_request_retries", None)
                    payload.pop("nd5_retry", None)

                if threads_raw:
                    payload["nd5_batch_size"] = self._nd5_parse_batch_size_for_plugin(
                        "fanqie",
                        threads_raw,
                        default=self._nd5_default_batch_size_for_plugin("fanqie"),
                    )
                else:
                    payload.pop("nd5_batch_size", None)
                    payload.pop("nd5_batch_workers", None)
                    payload.pop("nd5_download_threads", None)
                    payload.pop("nd5_threads", None)

                self._nd5_save_plugin_values("fanqie", payload)
                detail_var.set("Đã lưu tuỳ chỉnh ND5 cho Fanqie.")
            except Exception as exc:
                messagebox.showerror("Fanqie Setting", f"Lưu thất bại: {exc}", parent=win)

        def _clear_fanqie_perf():
            self._nd5_save_plugin_values("fanqie", {})
            fanqie_delay_min_var.set("")
            fanqie_delay_max_var.set("")
            fanqie_retry_var.set("")
            fanqie_threads_var.set(str(self._nd5_default_batch_size_for_plugin("fanqie")))
            detail_var.set("Đã xoá override Fanqie (dùng mặc định nguồn: batch 20).")

        ttk.Button(perf_btns, text="Xóa override", command=_clear_fanqie_perf).pack(side=tk.RIGHT)
        ttk.Button(perf_btns, text="Lưu tuỳ chỉnh", command=_save_fanqie_perf).pack(side=tk.RIGHT, padx=(0, 6))

        def _apply_port(restart_if_running=False):
            raw = (port_var.get() or "").strip()
            try:
                port = int(raw)
            except Exception:
                messagebox.showerror("Lỗi", "Cổng phải là số nguyên (1-65535).", parent=win)
                return False
            if port < 1 or port > 65535:
                messagebox.showerror("Lỗi", "Cổng phải nằm trong khoảng 1-65535.", parent=win)
                return False
            old_port = self._get_fanqie_bridge_port()
            changed = port != old_port
            self._save_fanqie_bridge_port(port)
            if changed and restart_if_running and self._is_fanqie_bridge_proc_running():
                self._stop_fanqie_bridge()
                time.sleep(0.2)
                self._ensure_fanqie_bridge_running()
            detail_var.set("Đã lưu cổng bridge.")
            _refresh_state(force_log=True)
            return True

        def _start_bridge():
            if not _apply_port(restart_if_running=False):
                return
            if self._ensure_fanqie_bridge_ready():
                detail_var.set("Đã bật bridge.")
            else:
                detail_var.set("Không bật được bridge. Kiểm tra tools/fanqie_bridge_win.exe.")
            _refresh_state(force_log=True)

        def _stop_bridge():
            self._stop_fanqie_bridge()
            detail_var.set("Đã tắt bridge.")
            _refresh_state(force_log=True)

        def _reset_bridge():
            if not _apply_port(restart_if_running=False):
                return
            self._stop_fanqie_bridge()
            time.sleep(0.15)
            if self._ensure_fanqie_bridge_ready():
                detail_var.set("Đã reset bridge.")
            else:
                detail_var.set("Reset thất bại.")
            _refresh_state(force_log=True)

        def _on_close():
            _alive["ok"] = False
            try:
                if _poll_job["id"] is not None:
                    win.after_cancel(_poll_job["id"])
            except Exception:
                pass
            _poll_job["id"] = None
            self._fanqie_bridge_settings_win = None
            try:
                win.destroy()
            except Exception:
                pass

        win.protocol("WM_DELETE_WINDOW", _on_close)
        _refresh_state(force_log=True)

    def _open_fanqie_downloader(self, out_dir_override: str = None, prefill_url: str = None):
        """Mở cửa sổ tải Fanqie/ND5 (non-modal)."""
        existing = getattr(self, "_nd5_downloader_win", None)
        if existing and existing.winfo_exists():
            try:
                if prefill_url and hasattr(existing, "_nd5_url_var"):
                    existing._nd5_url_var.set(prefill_url)  # type: ignore[attr-defined]
                if out_dir_override and hasattr(existing, "_nd5_out_dir_var"):
                    existing._nd5_out_dir_var.set(out_dir_override)  # type: ignore[attr-defined]
                if hasattr(existing, "_nd5_download_state"):
                    existing._nd5_download_state["background_mode"] = False  # type: ignore[attr-defined]
                    existing._nd5_download_state["close_after_stop"] = False  # type: ignore[attr-defined]
                existing.deiconify()
                existing.lift()
                existing.focus_force()
            except Exception:
                pass
            return
        win = tk.Toplevel(self)
        self._apply_window_icon(win)
        win.title("Download Novel 5 (Plugin)")
        win.geometry("880x720")
        win.columnconfigure(0, weight=1)
        win.rowconfigure(4, weight=1)
        self._nd5_downloader_win = win

        plugins, plugin_errors = load_nd5_plugins(BASE_DIR, include_builtin=True)
        try:
            reader_vbook_plugins = self._nd5_list_reader_vbook_plugins()
        except Exception:
            reader_vbook_plugins = []
        if reader_vbook_plugins:
            plugins.extend(reader_vbook_plugins)
        if not plugins:
            msg = "Không tìm thấy plugin nào trong thư mục nd5_plugins."
            if plugin_errors:
                msg += f"\nLỗi: {plugin_errors}"
            messagebox.showerror("ND5", msg, parent=win)
            win.destroy()
            return

        # state
        current_book = {"meta": None, "toc": [], "cache_key": "", "book_url": ""}
        cover_cache = {"bytes": None}
        cover_photo = {"image": None}
        api_status_var = tk.StringVar(value="Dùng HTTP trực tiếp (không cần bridge).")
        status_var = tk.StringVar(value="Sẵn sàng.")
        book_title_var = tk.StringVar(value="")
        book_meta_var = tk.StringVar(value="")
        book_status_var = tk.StringVar(value="")
        url_var = tk.StringVar(value=prefill_url or "")
        ext_var = tk.StringVar(value=plugins[0].id)
        fmt_var = tk.StringVar(value=self.nd5_options.get("format", DEFAULT_ND5_OPTIONS["format"]))
        title_tpl_var = tk.StringVar(value=self.nd5_options.get("title_tpl", DEFAULT_ND5_OPTIONS["title_tpl"]))
        filename_tpl_var = tk.StringVar(value=self.nd5_options.get("filename_tpl", DEFAULT_ND5_OPTIONS["filename_tpl"]))
        range_var = tk.StringVar(value=self.nd5_options.get("range", DEFAULT_ND5_OPTIONS["range"]))
        include_info_var = tk.BooleanVar(value=self.nd5_options.get("include_info", DEFAULT_ND5_OPTIONS["include_info"]))
        include_cover_var = tk.BooleanVar(value=self.nd5_options.get("include_cover", DEFAULT_ND5_OPTIONS["include_cover"]))
        heading_in_zip_var = tk.BooleanVar(value=self.nd5_options.get("heading_in_zip", DEFAULT_ND5_OPTIONS["heading_in_zip"]))
        prefer_cache_var = tk.BooleanVar(value=self.nd5_options.get("prefer_cache", DEFAULT_ND5_OPTIONS.get("prefer_cache", False)))
        req_delay_min_var = tk.DoubleVar(value=self.nd5_options.get("req_delay_min", DEFAULT_ND5_OPTIONS["req_delay_min"]))
        req_delay_max_var = tk.DoubleVar(value=self.nd5_options.get("req_delay_max", DEFAULT_ND5_OPTIONS["req_delay_max"]))
        req_timeout_var = tk.DoubleVar(value=self.nd5_options.get("request_timeout", DEFAULT_ND5_OPTIONS["request_timeout"]))
        req_retries_var = tk.IntVar(value=self.nd5_options.get("request_retries", DEFAULT_ND5_OPTIONS["request_retries"]))
        download_threads_var = tk.IntVar(value=self.nd5_options.get("batch_size", DEFAULT_ND5_OPTIONS["batch_size"]))
        out_dir_var = tk.StringVar(value=out_dir_override or self.nd5_options.get("out_dir", ""))
        plugin_values_cache = self.app_config.get("nd5_plugin_values")
        if not isinstance(plugin_values_cache, dict):
            plugin_values_cache = {}
        plugin_values_cache = dict(plugin_values_cache)
        download_state = {
            "running": False,
            "stop_event": threading.Event(),
            "worker": None,
            "reader_book_id": "",
            "background_mode": False,
            "close_after_stop": False,
        }
        win._nd5_download_state = download_state  # type: ignore[attr-defined]
        win._nd5_url_var = url_var  # type: ignore[attr-defined]
        win._nd5_out_dir_var = out_dir_var  # type: ignore[attr-defined]

        def _get_plugin_by_id(pid: str):
            for p in plugins:
                if p.id == pid:
                    return p
            return None

        def _current_plugin():
            return _get_plugin_by_id(ext_var.get())

        def _plugin_matches_url(plugin, url: str) -> bool:
            if not plugin or not url:
                return False
            checker = getattr(plugin, "supports_url", None)
            if callable(checker):
                try:
                    return bool(checker(url))
                except Exception:
                    return False
            domains = getattr(plugin, "domains", None) or []
            url_lower = url.lower()
            for domain in domains:
                if domain and domain.lower() in url_lower:
                    return True
            return False

        def _find_plugin_for_url(url: str):
            for plugin in plugins:
                if _plugin_matches_url(plugin, url):
                    return plugin
            return None

        def _plugin_label():
            p = _current_plugin()
            return p.name if p else "N/A"

        def _plugin_sample():
            p = _current_plugin()
            return getattr(p, "sample_url", "") or "https://fanqienovel.com/page/123456"

        def _plugin_requires_bridge():
            p = _current_plugin()
            return bool(getattr(p, "requires_bridge", False))

        def _plugin_requires_reader_server():
            p = _current_plugin()
            return bool(getattr(p, "requires_reader_server", False))

        def _plugin_is_vbook_bridge():
            p = _current_plugin()
            return bool(getattr(p, "is_vbook_bridge", False))

        def _plugin_supports_search():
            p = _current_plugin()
            return callable(getattr(p, "search", None))

        def _normalize_extra_fields(items):
            results = []
            if not isinstance(items, list):
                return results
            for item in items:
                if isinstance(item, dict):
                    key = item.get("key") or item.get("name")
                    if not key:
                        continue
                    results.append(
                        {
                            "key": str(key),
                            "label": item.get("label") or key,
                            "description": item.get("description") or item.get("desc") or "",
                            "default": item.get("default") or "",
                            "secret": bool(item.get("secret") or item.get("password")),
                        }
                    )
                elif isinstance(item, (list, tuple)) and len(item) >= 2:
                    key = item[0]
                    if not key:
                        continue
                    results.append(
                        {
                            "key": str(key),
                            "label": item[1] or key,
                            "description": item[2] if len(item) > 2 else "",
                            "default": item[3] if len(item) > 3 else "",
                            "secret": False,
                        }
                    )
            return results

        def _get_plugin_extra_fields():
            plugin = _current_plugin()
            if not plugin:
                return []
            fields = []
            getter = getattr(plugin, "get_additional_fields", None)
            if callable(getter):
                try:
                    fields = getter() or []
                except Exception:
                    fields = []
            if not fields:
                fields = getattr(plugin, "additional_fields", []) or []
            return _normalize_extra_fields(fields)

        def _get_plugin_extra_ui_builder():
            plugin = _current_plugin()
            if not plugin:
                return None
            builder = getattr(plugin, "build_additional_values_ui", None)
            if callable(builder):
                return builder
            builder = getattr(plugin, "build_extra_values_ui", None)
            if callable(builder):
                return builder
            return None

        def _plugin_has_extra_values():
            plugin = _current_plugin()
            if plugin and (not bool(getattr(plugin, "is_vbook_bridge", False))) and str(getattr(plugin, "id", "")) != "fanqie":
                return True
            return bool(_get_plugin_extra_fields() or _get_plugin_extra_ui_builder())

        def _get_plugin_values(plugin_id: str):
            raw = plugin_values_cache.get(plugin_id)
            if isinstance(raw, dict):
                return self._nd5_normalize_plugin_values(plugin_id, raw)
            return self._nd5_get_plugin_values(plugin_id)

        def _save_plugin_values(plugin_id: str, values: dict):
            pid = str(plugin_id or "").strip()
            if not pid:
                return
            payload = self._nd5_normalize_plugin_values(pid, dict(values or {}))
            if payload:
                plugin_values_cache[pid] = payload
            else:
                plugin_values_cache.pop(pid, None)
            self._nd5_save_plugin_values(pid, payload)

        def _build_ctx():
            plugin = _current_plugin()
            timeout_val = max(5.0, float(req_timeout_var.get() or DEFAULT_ND5_OPTIONS["request_timeout"]))
            retries = DEFAULT_ND5_OPTIONS["request_retries"]
            extra_values = {}
            cookies = None
            if plugin:
                extra_values = _get_plugin_values(plugin.id)
                runtime_cfg = self._nd5_runtime_options_for_plugin(
                    plugin.id,
                    is_vbook_bridge=bool(getattr(plugin, "is_vbook_bridge", False)),
                    plugin_values=extra_values,
                    global_overrides=_current_runtime_overrides(),
                )
                retries = int(runtime_cfg.get("request_retries") or DEFAULT_ND5_OPTIONS["request_retries"])
                extra_values["nd5_effective_delay_min"] = runtime_cfg.get("req_delay_min", 0.0)
                extra_values["nd5_effective_delay_max"] = runtime_cfg.get("req_delay_max", 0.0)
                extra_values["nd5_effective_request_retries"] = runtime_cfg.get("request_retries", retries)
                extra_values["nd5_effective_batch_size"] = runtime_cfg.get(
                    "batch_size",
                    DEFAULT_ND5_OPTIONS["batch_size"],
                )
                extra_values["nd5_effective_batch_workers"] = extra_values["nd5_effective_batch_size"]
                extra_values["nd5_effective_download_threads"] = extra_values["nd5_effective_batch_size"]
                # Giữ key cũ để plugin Python cũ vẫn đọc được nếu cần.
                extra_values["nd5_batch_size"] = extra_values["nd5_effective_batch_size"]
                extra_values["nd5_batch_workers"] = extra_values["nd5_effective_batch_size"]
                extra_values["nd5_download_threads"] = extra_values["nd5_effective_batch_size"]
                for field in _get_plugin_extra_fields():
                    key = field["key"]
                    if key not in extra_values and field.get("default") not in (None, ""):
                        extra_values[key] = field.get("default")
                extra_values["fanqie_bridge_base"] = self._fanqie_bridge_base_url()
                extra_values["fanqie_bridge_port"] = self._get_fanqie_bridge_port()
                if getattr(plugin, "requires_cookies", False):
                    domains = getattr(plugin, "cookie_domains", None) or getattr(plugin, "domains", None) or []
                    try:
                        cookies = load_browser_cookie_jar(
                            domains,
                            cookie_db_path=getattr(self, "cookies_db_path", None)
                        )
                    except Exception:
                        cookies = None
                    if cookies is None:
                        try:
                            self.log(f"[ND5][{plugin.id}] Không đọc được cookie cho plugin (domain={domains}).")
                        except Exception:
                            pass
            return ND5Context(self, plugin.id if plugin else "", timeout=timeout_val, retries=retries, extra=extra_values, cookies=cookies)

        def _get_proxy():
            try:
                return self._get_proxy_for_request("fanqie")
            except Exception:
                return None

        def _get_fanqie_headers():
            try:
                return dict(self.api_settings.get("fanqie_headers", {}))
            except Exception:
                return {}

        def _get_delay_range():
            try:
                mn = float(req_delay_min_var.get())
                mx = float(req_delay_max_var.get())
                if mx < mn:
                    mx = mn
                return mn, mx
            except Exception:
                return DEFAULT_ND5_OPTIONS["req_delay_min"], DEFAULT_ND5_OPTIONS["req_delay_max"]

        def _current_runtime_overrides():
            try:
                delay_min_val = max(0.0, float(req_delay_min_var.get()))
            except Exception:
                delay_min_val = DEFAULT_ND5_OPTIONS["req_delay_min"]
            try:
                delay_max_val = max(delay_min_val, float(req_delay_max_var.get()))
            except Exception:
                delay_max_val = delay_min_val
            try:
                retries_val = max(1, int(req_retries_var.get()))
            except Exception:
                retries_val = DEFAULT_ND5_OPTIONS["request_retries"]
            try:
                threads_val = max(1, min(self._nd5_max_batch_size(), int(download_threads_var.get())))
            except Exception:
                threads_val = DEFAULT_ND5_OPTIONS["batch_size"]
            return {
                "req_delay_min": delay_min_val,
                "req_delay_max": delay_max_val,
                "request_retries": retries_val,
                "batch_size": threads_val,
            }

        def _open_search_dialog():
            plugin = _current_plugin()
            if not plugin or not _plugin_supports_search():
                messagebox.showinfo("Tìm kiếm", "Plugin hiện tại không hỗ trợ tìm kiếm.", parent=win)
                return
            if _plugin_requires_reader_server() and (not self._nd5_require_reader_server_for_vbook(show_message=True)):
                return
            dlg = tk.Toplevel(win)
            self._apply_window_icon(dlg)
            dlg.title(f"Tìm kiếm ({plugin.id})")
            dlg.geometry("640x420")
            dlg.columnconfigure(0, weight=1)
            dlg.rowconfigure(2, weight=1)

            query_var = tk.StringVar()
            page_var = tk.StringVar(value="1")
            url_var_local = tk.StringVar()
            status_var2 = tk.StringVar(value="Nhập từ khóa rồi bấm Tìm.")
            results_store = []
            next_page_store = {"value": None}

            top = ttk.Frame(dlg, padding=10)
            top.grid(row=0, column=0, sticky="ew")
            top.columnconfigure(1, weight=1)
            ttk.Label(top, text="Từ khóa:").grid(row=0, column=0, sticky="w", padx=(0, 6))
            ttk.Entry(top, textvariable=query_var).grid(row=0, column=1, sticky="ew")
            ttk.Label(top, text="Trang:").grid(row=0, column=2, sticky="e", padx=(8, 4))
            ttk.Spinbox(top, from_=1, to=999, textvariable=page_var, width=5).grid(row=0, column=3, sticky="w")
            search_btn_local = ttk.Button(top, text="Tìm", width=8)
            search_btn_local.grid(row=0, column=4, padx=(8, 0))

            cols = ("title", "author", "url")
            tree = ttk.Treeview(dlg, columns=cols, show="headings")
            tree.heading("title", text="Tiêu đề")
            tree.heading("author", text="Tác giả")
            tree.heading("url", text="URL")
            tree.column("title", width=320)
            tree.column("author", width=120)
            tree.column("url", width=200)
            tree.grid(row=2, column=0, sticky="nsew", padx=10, pady=(0, 4))
            tree_scroll = ttk.Scrollbar(dlg, orient="vertical", command=tree.yview)
            tree.configure(yscrollcommand=tree_scroll.set)
            tree_scroll.grid(row=2, column=1, sticky="ns", pady=(0, 4))

            ttk.Label(dlg, textvariable=status_var2, padding=(10, 4)).grid(row=3, column=0, columnspan=2, sticky="w")

            def _on_select():
                sel = tree.selection()
                if not sel:
                    return
                idx = int(sel[0])
                if 0 <= idx < len(results_store):
                    item = results_store[idx]
                    url_var.set(item.get("url") or "")
                dlg.destroy()

            def _run_search():
                q = query_var.get().strip()
                if not q:
                    status_var2.set("Nhập từ khóa trước.")
                    return
                try:
                    page_val = max(1, int(page_var.get()))
                except Exception:
                    page_val = 1
                status_var2.set("Đang tìm...")
                search_btn_local.state(["disabled"])
                next_btn.state(["disabled"])
                tree.delete(*tree.get_children())

                def worker():
                    ctx_local = _build_ctx()
                    try:
                        if _plugin_requires_reader_server() and (not self._nd5_require_reader_server_for_vbook(show_message=False)):
                            self.after(0, lambda: status_var2.set("Cần mở Reader Server để dùng ext vBook."))
                            self.after(0, lambda: search_btn_local.state(["!disabled"]))
                            return
                        result = plugin.search(q, page_val, ctx_local)
                        items = []
                        next_page = None
                        if isinstance(result, tuple) and len(result) >= 1:
                            items = result[0] or []
                            if len(result) >= 2:
                                next_page = result[1]
                        elif isinstance(result, list):
                            items = result
                        else:
                            items = []

                        def _fill():
                            results_store.clear()
                            results_store.extend(items)
                            for idx, it in enumerate(items):
                                tree.insert(
                                    "",
                                    "end",
                                    iid=str(idx),
                                    values=(
                                        it.get("title") or it.get("name") or "",
                                        it.get("author") or it.get("desc") or "",
                                        it.get("url") or it.get("link") or "",
                                    ),
                                )
                            next_page_store["value"] = next_page
                            if next_page:
                                page_var.set(next_page)
                                status_var2.set(f"Tìm thấy {len(items)} kết quả. Trang tiếp: {next_page}")
                                next_btn.state(["!disabled"])
                            else:
                                status_var2.set(f"Tìm thấy {len(items)} kết quả.")
                                next_btn.state(["disabled"])
                            search_btn_local.state(["!disabled"])

                        self.after(0, _fill)
                    except Exception as exc:
                        self.after(0, lambda exc=exc: status_var2.set(f"Lỗi: {exc}"))
                        self.after(0, lambda: search_btn_local.state(["!disabled"]))

                threading.Thread(target=worker, daemon=True).start()

            def _next_page():
                nxt = next_page_store.get("value")
                if not nxt:
                    return
                try:
                    page_var.set(int(nxt))
                except Exception:
                    page_var.set(nxt)
                _run_search()

            search_btn_local.configure(command=_run_search)
            btn_row = ttk.Frame(dlg, padding=(10, 0, 10, 10))
            btn_row.grid(row=4, column=0, columnspan=2, sticky="ew")
            btn_row.columnconfigure(1, weight=1)
            next_btn = ttk.Button(btn_row, text="Trang tiếp", command=_next_page, state=tk.DISABLED)
            next_btn.grid(row=0, column=0, sticky="w")
            ttk.Button(btn_row, text="Dùng URL", command=_on_select).grid(row=0, column=2, sticky="e")
            tree.bind("<Double-1>", lambda _e: _on_select())
            dlg.protocol("WM_DELETE_WINDOW", dlg.destroy)
            query_var.set(url_var.get() or "")

        def _open_vbook_ext_settings_dialog():
            plugin = _current_plugin()
            if not plugin or not _plugin_is_vbook_bridge():
                messagebox.showinfo("vBook extension", "Nguồn hiện tại không phải ext vBook từ Reader.", parent=win)
                return
            if not self._nd5_require_reader_server_for_vbook(show_message=True):
                return
            reader_pid = str(getattr(plugin, "vbook_plugin_id", "") or "").strip()
            if not reader_pid:
                messagebox.showerror("vBook extension", "Thiếu plugin_id vBook.", parent=win)
                return

            dlg = tk.Toplevel(win)
            self._apply_window_icon(dlg)
            dlg.title("Cài đặt ext vBook (chỉ xem)")
            dlg.geometry("560x360")
            dlg.columnconfigure(0, weight=1)
            dlg.rowconfigure(1, weight=1)

            head = ttk.Frame(dlg, padding=(12, 10))
            head.grid(row=0, column=0, sticky="ew")
            head.columnconfigure(1, weight=1)
            ttk.Label(head, text="Plugin Reader:").grid(row=0, column=0, sticky="w")
            ttk.Label(head, text=reader_pid).grid(row=0, column=1, sticky="w")

            status_var_local = tk.StringVar(value="Đang tải thông số...")
            ttk.Label(head, textvariable=status_var_local, foreground="#2563eb").grid(row=1, column=0, columnspan=2, sticky="w", pady=(6, 0))

            body = ttk.Frame(dlg, padding=(12, 6))
            body.grid(row=1, column=0, sticky="nsew")
            body.columnconfigure(1, weight=1)

            value_vars = {
                "request_delay_ms": tk.StringVar(value="-"),
                "download_threads": tk.StringVar(value="-"),
                "prefetch_unread_count": tk.StringVar(value="-"),
                "retry_count": tk.StringVar(value="-"),
            }

            ttk.Label(body, text="Time nghỉ effective (ms):").grid(row=0, column=0, sticky="w", pady=(2, 6))
            ttk.Label(body, textvariable=value_vars["request_delay_ms"]).grid(row=0, column=1, sticky="w")
            ttk.Label(body, text="Số batch effective:").grid(row=1, column=0, sticky="w", pady=(2, 6))
            ttk.Label(body, textvariable=value_vars["download_threads"]).grid(row=1, column=1, sticky="w")
            ttk.Label(body, text="Prefetch effective:").grid(row=2, column=0, sticky="w", pady=(2, 6))
            ttk.Label(body, textvariable=value_vars["prefetch_unread_count"]).grid(row=2, column=1, sticky="w")
            ttk.Label(body, text="Retry global:").grid(row=3, column=0, sticky="w", pady=(2, 6))
            ttk.Label(body, textvariable=value_vars["retry_count"]).grid(row=3, column=1, sticky="w")
            ttk.Label(
                body,
                text="Muốn chỉnh các giá trị này, mở tab Đọc truyện -> Cài đặt vBook.",
                foreground="#6b7280",
            ).grid(row=4, column=0, columnspan=2, sticky="w", pady=(8, 0))

            btns = ttk.Frame(dlg, padding=(12, 10))
            btns.grid(row=2, column=0, sticky="ew")
            btns.columnconfigure(0, weight=1)

            def _load_effective():
                status_var_local.set("Đang tải thông số...")

                def worker():
                    try:
                        data = self._nd5_reader_api_request(
                            "GET",
                            f"/api/vbook/settings/effective?plugin_id={reader_pid}",
                            timeout=6.0,
                        )
                        settings = data.get("settings") if isinstance(data.get("settings"), dict) else {}

                        def _apply():
                            value_vars["request_delay_ms"].set(str(settings.get("request_delay_ms", "-")))
                            value_vars["download_threads"].set(str(settings.get("download_threads", "-")))
                            value_vars["prefetch_unread_count"].set(str(settings.get("prefetch_unread_count", "-")))
                            value_vars["retry_count"].set(str(settings.get("retry_count", "-")))
                            status_var_local.set("Đã tải xong.")

                        self.after(0, _apply)
                    except Exception as exc:
                        self.after(0, lambda exc=exc: status_var_local.set(f"Lỗi: {exc}"))

                threading.Thread(target=worker, daemon=True).start()

            ttk.Button(btns, text="Làm mới", command=_load_effective).pack(side=tk.LEFT)
            ttk.Button(btns, text="Đóng", command=dlg.destroy).pack(side=tk.RIGHT)
            _load_effective()

        nd5_settings_win = {"ref": None}

        def _open_settings_dialog():
            existing = nd5_settings_win.get("ref")
            if existing and existing.winfo_exists():
                try:
                    existing.lift()
                    existing.focus_set()
                    return
                except Exception:
                    nd5_settings_win["ref"] = None

            dlg = tk.Toplevel(win)
            self._apply_window_icon(dlg)
            dlg.title("Cài đặt ND5")
            dlg.geometry("820x600")
            dlg.columnconfigure(0, weight=1)
            dlg.rowconfigure(0, weight=1)
            nd5_settings_win["ref"] = dlg

            content = ttk.Frame(dlg, padding=12)
            content.grid(row=0, column=0, sticky="nsew")
            content.rowconfigure(0, weight=1)
            content.columnconfigure(0, weight=1)

            notebook = ttk.Notebook(content)
            notebook.grid(row=0, column=0, sticky="nsew")

            tab_options = ttk.Frame(notebook, padding=12)
            tab_repo = ttk.Frame(notebook, padding=12)
            tab_installed = ttk.Frame(notebook, padding=12)
            tab_cache = ttk.Frame(notebook, padding=12)
            notebook.add(tab_options, text="Tuỳ chọn")
            notebook.add(tab_repo, text="Kho plugin")
            notebook.add(tab_installed, text="Plugin đã cài")
            notebook.add(tab_cache, text="Dữ liệu truyện")

            tab_options.columnconfigure(1, weight=1)

            ttk.Label(tab_options, text="Tiêu đề trong file:").grid(row=0, column=0, sticky="w")
            ttk.Entry(tab_options, textvariable=title_tpl_var).grid(row=0, column=1, sticky="ew", padx=(6, 0))
            ttk.Label(tab_options, text="Dùng {num} và/hoặc {title}").grid(row=1, column=1, sticky="w", padx=(6, 0), pady=(2, 8))

            ttk.Label(tab_options, text="Tên file xuất:").grid(row=2, column=0, sticky="w")
            ttk.Entry(tab_options, textvariable=filename_tpl_var).grid(row=2, column=1, sticky="ew", padx=(6, 0))
            ttk.Label(
                tab_options,
                text="Dùng {title}, {author}, {book_id}. Đuôi tự thêm theo định dạng.",
            ).grid(row=3, column=1, sticky="w", padx=(6, 0), pady=(2, 8))

            delay_frame = ttk.Frame(tab_options)
            delay_frame.grid(row=4, column=0, columnspan=2, sticky="w", pady=(4, 0))
            ttk.Label(delay_frame, text="Độ trễ giữa các request (giây):").pack(side=tk.LEFT)
            ttk.Entry(delay_frame, textvariable=req_delay_min_var, width=8).pack(side=tk.LEFT, padx=(6, 4))
            ttk.Label(delay_frame, text="đến").pack(side=tk.LEFT)
            ttk.Entry(delay_frame, textvariable=req_delay_max_var, width=8).pack(side=tk.LEFT, padx=(4, 0))

            timeout_frame = ttk.Frame(tab_options)
            timeout_frame.grid(row=5, column=0, columnspan=2, sticky="w", pady=(8, 0))
            ttk.Label(timeout_frame, text="Timeout request (giây):").pack(side=tk.LEFT)
            ttk.Entry(timeout_frame, textvariable=req_timeout_var, width=8).pack(side=tk.LEFT, padx=(6, 0))
            ttk.Label(timeout_frame, text="Số lần thử lại:").pack(side=tk.LEFT, padx=(12, 0))
            ttk.Entry(timeout_frame, textvariable=req_retries_var, width=6).pack(side=tk.LEFT, padx=(6, 0))
            ttk.Label(timeout_frame, text="Batch ND5:").pack(side=tk.LEFT, padx=(12, 0))
            ttk.Entry(timeout_frame, textvariable=download_threads_var, width=6).pack(side=tk.LEFT, padx=(6, 0))

            cache_frame = ttk.Frame(tab_options)
            cache_frame.grid(row=6, column=0, columnspan=2, sticky="w", pady=(10, 0))
            ttk.Checkbutton(
                cache_frame,
                text="Ưu tiên cache (chỉ tải chương còn thiếu)",
                variable=prefer_cache_var,
            ).pack(side=tk.LEFT)

            plugin_status_var = tk.StringVar(value="Sẵn sàng.")
            installed_status_var = tk.StringVar(value="Sẵn sàng.")
            source_entry_var = tk.StringVar()
            search_var = tk.StringVar()
            available_plugins = []
            available_view = []
            available_by_path = {}
            installed_view = []

            def _load_plugin_sources():
                sources = self.app_config.get("nd5_plugin_sources")
                if not isinstance(sources, list):
                    sources = []
                cleaned = []
                for item in sources:
                    if not isinstance(item, str):
                        continue
                    url = item.strip()
                    if url and url not in cleaned:
                        cleaned.append(url)
                return cleaned

            def _save_plugin_sources(sources):
                self.app_config["nd5_plugin_sources"] = list(sources)
                try:
                    self.save_config()
                except Exception:
                    pass

            def _load_plugin_registry():
                registry = self.app_config.get("nd5_plugin_registry")
                return registry if isinstance(registry, dict) else {}

            def _save_plugin_registry(registry):
                self.app_config["nd5_plugin_registry"] = dict(registry)
                try:
                    self.save_config()
                except Exception:
                    pass

            plugin_sources = _load_plugin_sources()
            plugin_registry = _load_plugin_registry()

            def _normalize_plugin_entry(raw, list_url):
                if not isinstance(raw, dict):
                    return None
                path = raw.get("path") or raw.get("url") or raw.get("link")
                if not path:
                    return None
                return {
                    "name": raw.get("name") or raw.get("title") or "",
                    "author": raw.get("author") or "",
                    "path": str(path),
                    "version": raw.get("version") or raw.get("ver") or "",
                    "source": raw.get("source") or "",
                    "icon": raw.get("icon") or "",
                    "description": raw.get("description") or "",
                    "type": raw.get("type") or "",
                    "locale": raw.get("locale") or "",
                    "tag": raw.get("tag") or "",
                    "list_url": list_url,
                }

            def _fetch_plugin_list(list_url):
                resp = _nd5_requests().get(list_url, timeout=20)
                resp.raise_for_status()
                payload = resp.json()
                items = []
                if isinstance(payload, dict):
                    items = payload.get("data") or payload.get("items") or []
                elif isinstance(payload, list):
                    items = payload
                results = []
                if isinstance(items, list):
                    for raw in items:
                        entry = _normalize_plugin_entry(raw, list_url)
                        if entry:
                            results.append(entry)
                return results

            def _safe_extract_zip(zip_path, dest_dir):
                with zipfile.ZipFile(zip_path) as zf:
                    for member in zf.infolist():
                        name = member.filename
                        if not name:
                            continue
                        target = os.path.normpath(os.path.join(dest_dir, name))
                        if not target.startswith(os.path.abspath(dest_dir)):
                            raise ValueError("Đường dẫn trong zip không hợp lệ.")
                        zf.extract(member, dest_dir)

            def _find_manifest(root_dir):
                for base, _dirs, files in os.walk(root_dir):
                    if "manifest.json" in files:
                        return os.path.join(base, "manifest.json")
                return None

            def _read_manifest(path):
                with open(path, "r", encoding="utf-8") as f:
                    return json.load(f)

            def _version_value(val):
                try:
                    return parse_version(str(val))
                except Exception:
                    return parse_version("0")

            def _install_plugin_entry(entry, action_label="Cài đặt"):
                if not entry:
                    return
                pkg_url = entry.get("path")
                if not pkg_url:
                    messagebox.showerror("Plugin", "Không có link tải plugin.", parent=dlg)
                    return

                plugin_status_var.set(f"Đang {action_label.lower()} plugin...")

                def worker():
                    tmp_dir = None
                    tmp_file = None
                    try:
                        resp = _nd5_requests().get(pkg_url, stream=True, timeout=30)
                        resp.raise_for_status()
                        tmp_file = tempfile.NamedTemporaryFile(delete=False, suffix=".zip")
                        for chunk in resp.iter_content(chunk_size=8192):
                            if chunk:
                                tmp_file.write(chunk)
                        tmp_file.close()

                        tmp_dir = tempfile.mkdtemp(prefix="nd5_plugin_")
                        _safe_extract_zip(tmp_file.name, tmp_dir)
                        manifest_path = _find_manifest(tmp_dir)
                        if not manifest_path:
                            raise ValueError("Không tìm thấy manifest.json trong plugin zip.")
                        manifest = _read_manifest(manifest_path)
                        plugin_id = manifest.get("id") or ""
                        if not plugin_id:
                            raise ValueError("manifest.json thiếu id.")
                        if not re.match(r"^[A-Za-z0-9_-]+$", str(plugin_id)):
                            raise ValueError("id plugin không hợp lệ.")
                        plugin_root = os.path.dirname(manifest_path)
                        entry_file = manifest.get("entry") or "plugin.py"
                        entry_path = os.path.join(plugin_root, entry_file)
                        if not os.path.isfile(entry_path):
                            raise ValueError("Không tìm thấy file entry trong plugin.")

                        dest_root = os.path.join(BASE_DIR, "nd5_plugins")
                        os.makedirs(dest_root, exist_ok=True)
                        dest_path = os.path.join(dest_root, str(plugin_id))
                        if os.path.isdir(dest_path):
                            shutil.rmtree(dest_path, ignore_errors=True)
                        shutil.copytree(plugin_root, dest_path)

                        plugin_registry[str(plugin_id)] = {
                            "id": str(plugin_id),
                            "name": manifest.get("name") or entry.get("name") or str(plugin_id),
                            "author": manifest.get("author") or entry.get("author") or "",
                            "version": manifest.get("version") or entry.get("version") or "",
                            "source_list": entry.get("list_url") or "",
                            "package_url": entry.get("path") or "",
                            "installed_at": datetime.datetime.now().isoformat(timespec="seconds"),
                        }
                        _save_plugin_registry(plugin_registry)

                        self.after(0, lambda: plugin_status_var.set(f"{action_label} thành công: {plugin_id}"))
                        self.after(0, _refresh_installed_plugins)
                    except Exception as exc:
                        self.after(0, lambda exc=exc: messagebox.showerror("Plugin", f"{action_label} thất bại: {exc}", parent=dlg))
                        self.after(0, lambda: plugin_status_var.set("Lỗi khi cài plugin."))
                    finally:
                        try:
                            if tmp_file and os.path.isfile(tmp_file.name):
                                os.unlink(tmp_file.name)
                        except Exception:
                            pass
                        if tmp_dir:
                            shutil.rmtree(tmp_dir, ignore_errors=True)

                threading.Thread(target=worker, daemon=True).start()

            def _scan_installed_plugins():
                results = []
                root = os.path.join(BASE_DIR, "nd5_plugins")
                if not os.path.isdir(root):
                    return results
                for name in sorted(os.listdir(root)):
                    folder = os.path.join(root, name)
                    if not os.path.isdir(folder):
                        continue
                    manifest_path = os.path.join(folder, "manifest.json")
                    if not os.path.isfile(manifest_path):
                        continue
                    try:
                        manifest = _read_manifest(manifest_path)
                    except Exception:
                        continue
                    plugin_id = manifest.get("id") or name
                    registry = plugin_registry.get(plugin_id, {})
                    results.append(
                        {
                            "id": str(plugin_id),
                            "name": manifest.get("name") or name,
                            "version": manifest.get("version") or registry.get("version") or "",
                            "author": manifest.get("author") or registry.get("author") or "",
                            "package_url": registry.get("package_url") or "",
                            "source_list": registry.get("source_list") or "",
                        }
                    )
                return results

            def _refresh_available_plugins():
                sources = list(plugin_sources)
                if not sources:
                    plugin_status_var.set("Chưa có link nguồn plugin.")
                    return
                plugin_status_var.set("Đang tải danh sách plugin...")

                def worker():
                    merged = []
                    errors = []
                    for src in sources:
                        try:
                            merged.extend(_fetch_plugin_list(src))
                        except Exception as exc:
                            errors.append(f"{src}: {exc}")
                    dedup = {}
                    for item in merged:
                        path = item.get("path")
                        if path and path not in dedup:
                            dedup[path] = item
                    items = list(dedup.values())

                    def _apply():
                        nonlocal available_plugins, available_by_path
                        available_plugins = items
                        available_by_path = {it["path"]: it for it in items if it.get("path")}
                        _apply_available_filter()
                        _refresh_installed_plugins()
                        if errors:
                            plugin_status_var.set(f"Lỗi tải một số nguồn ({len(errors)}).")
                        else:
                            plugin_status_var.set(f"Tìm thấy {len(items)} plugin.")

                    self.after(0, _apply)

                threading.Thread(target=worker, daemon=True).start()

            def _render_available_list(items):
                nonlocal available_view
                available_view = list(items)
                available_tree.delete(*available_tree.get_children())
                for idx, item in enumerate(available_view):
                    available_tree.insert(
                        "",
                        "end",
                        iid=str(idx),
                        values=(
                            item.get("name", ""),
                            item.get("author", ""),
                            item.get("version", ""),
                            item.get("source", ""),
                            item.get("type", ""),
                            item.get("locale", ""),
                        ),
                    )

            def _apply_available_filter(*_args):
                query = search_var.get().strip().lower()
                if not query:
                    _render_available_list(available_plugins)
                    return
                filtered = []
                for item in available_plugins:
                    blob = " ".join(
                        str(item.get(key, "") or "")
                        for key in ("name", "author", "source", "description", "type", "locale", "tag")
                    ).lower()
                    if query in blob:
                        filtered.append(item)
                _render_available_list(filtered)

            def _install_selected_plugin():
                sel = available_tree.selection()
                if not sel:
                    messagebox.showinfo("Plugin", "Chọn plugin để cài đặt.", parent=dlg)
                    return
                idx = int(sel[0])
                if idx < 0 or idx >= len(available_view):
                    return
                _install_plugin_entry(available_view[idx], action_label="Cài đặt")

            def _render_installed_list(items):
                nonlocal installed_view
                installed_view = list(items)
                installed_tree.delete(*installed_tree.get_children())
                for idx, item in enumerate(installed_view):
                    installed_tree.insert(
                        "",
                        "end",
                        iid=str(idx),
                        values=(
                            item.get("id", ""),
                            item.get("name", ""),
                            item.get("version", ""),
                            item.get("update", ""),
                            item.get("source", ""),
                        ),
                    )

            def _refresh_installed_plugins():
                items = _scan_installed_plugins()
                for item in items:
                    update_entry = None
                    pkg_url = item.get("package_url")
                    if pkg_url and pkg_url in available_by_path:
                        update_entry = available_by_path[pkg_url]
                    item["update_entry"] = update_entry
                    if update_entry:
                        installed_v = _version_value(item.get("version"))
                        available_v = _version_value(update_entry.get("version"))
                        item["update"] = "Có" if available_v > installed_v else ""
                        item["source"] = update_entry.get("source") or item.get("source_list") or ""
                    else:
                        item["update"] = ""
                        item["source"] = item.get("source_list") or ""
                _render_installed_list(items)
                installed_status_var.set(f"Đã cài {len(items)} plugin.")

            def _remove_selected_plugin():
                sel = installed_tree.selection()
                if not sel:
                    messagebox.showinfo("Plugin", "Chọn plugin để gỡ.", parent=dlg)
                    return
                idx = int(sel[0])
                if idx < 0 or idx >= len(installed_view):
                    return
                item = installed_view[idx]
                plugin_id = item.get("id")
                if not plugin_id:
                    return
                if not messagebox.askyesno("Xác nhận", f"Gỡ plugin '{plugin_id}'?", parent=dlg):
                    return
                folder = os.path.join(BASE_DIR, "nd5_plugins", plugin_id)
                if os.path.isdir(folder):
                    shutil.rmtree(folder, ignore_errors=True)
                plugin_registry.pop(plugin_id, None)
                _save_plugin_registry(plugin_registry)
                _refresh_installed_plugins()

            def _update_selected_plugin():
                sel = installed_tree.selection()
                if not sel:
                    messagebox.showinfo("Plugin", "Chọn plugin để cập nhật.", parent=dlg)
                    return
                idx = int(sel[0])
                if idx < 0 or idx >= len(installed_view):
                    return
                item = installed_view[idx]
                entry = item.get("update_entry")
                if not entry:
                    messagebox.showinfo("Plugin", "Không có bản cập nhật mới.", parent=dlg)
                    return
                _install_plugin_entry(entry, action_label="Cập nhật")

            def _render_source_list():
                source_listbox.delete(0, tk.END)
                for src in plugin_sources:
                    source_listbox.insert(tk.END, src)

            def _add_source():
                url = source_entry_var.get().strip()
                if not url:
                    return
                if url not in plugin_sources:
                    plugin_sources.append(url)
                    _save_plugin_sources(plugin_sources)
                    _render_source_list()
                source_entry_var.set("")

            def _remove_source():
                sel = source_listbox.curselection()
                if not sel:
                    return
                idx = sel[0]
                if 0 <= idx < len(plugin_sources):
                    plugin_sources.pop(idx)
                    _save_plugin_sources(plugin_sources)
                    _render_source_list()

            tab_repo.columnconfigure(0, weight=1)
            tab_repo.rowconfigure(1, weight=1)

            sources_frame = ttk.LabelFrame(tab_repo, text="Nguồn danh sách plugin", padding=10)
            sources_frame.grid(row=0, column=0, sticky="ew")
            sources_frame.columnconfigure(0, weight=1)
            source_listbox = tk.Listbox(sources_frame, height=4)
            source_listbox.grid(row=0, column=0, sticky="ew")
            source_scroll = ttk.Scrollbar(sources_frame, orient="vertical", command=source_listbox.yview)
            source_scroll.grid(row=0, column=1, sticky="ns")
            source_listbox.configure(yscrollcommand=source_scroll.set)

            entry_row = ttk.Frame(sources_frame)
            entry_row.grid(row=1, column=0, columnspan=2, sticky="ew", pady=(6, 0))
            entry_row.columnconfigure(0, weight=1)
            ttk.Entry(entry_row, textvariable=source_entry_var).grid(row=0, column=0, sticky="ew")
            ttk.Button(entry_row, text="Thêm", command=_add_source).grid(row=0, column=1, padx=(6, 0))
            ttk.Button(entry_row, text="Xóa", command=_remove_source).grid(row=0, column=2, padx=(6, 0))
            ttk.Button(entry_row, text="Tải danh sách", command=_refresh_available_plugins).grid(row=0, column=3, padx=(6, 0))

            available_frame = ttk.LabelFrame(tab_repo, text="Danh sách plugin", padding=10)
            available_frame.grid(row=1, column=0, sticky="nsew", pady=(10, 0))
            available_frame.columnconfigure(0, weight=1)
            available_frame.rowconfigure(1, weight=1)

            search_row = ttk.Frame(available_frame)
            search_row.grid(row=0, column=0, sticky="ew", pady=(0, 6))
            search_row.columnconfigure(1, weight=1)
            ttk.Label(search_row, text="Tìm:").grid(row=0, column=0, sticky="w")
            ttk.Entry(search_row, textvariable=search_var).grid(row=0, column=1, sticky="ew", padx=(6, 0))
            ttk.Button(search_row, text="Làm mới", command=_refresh_available_plugins).grid(row=0, column=2, padx=(6, 0))

            cols = ("name", "author", "version", "source", "type", "locale")
            available_tree = ttk.Treeview(available_frame, columns=cols, show="headings", selectmode="browse")
            available_tree.heading("name", text="Tên")
            available_tree.heading("author", text="Tác giả")
            available_tree.heading("version", text="Version")
            available_tree.heading("source", text="Source")
            available_tree.heading("type", text="Type")
            available_tree.heading("locale", text="Locale")
            available_tree.column("name", width=200)
            available_tree.column("author", width=120)
            available_tree.column("version", width=70)
            available_tree.column("source", width=200)
            available_tree.column("type", width=80)
            available_tree.column("locale", width=80)
            available_tree.grid(row=1, column=0, sticky="nsew")
            available_scroll = ttk.Scrollbar(available_frame, orient="vertical", command=available_tree.yview)
            available_tree.configure(yscrollcommand=available_scroll.set)
            available_scroll.grid(row=1, column=1, sticky="ns")

            available_btns = ttk.Frame(available_frame)
            available_btns.grid(row=2, column=0, sticky="ew", pady=(6, 0))
            available_btns.columnconfigure(1, weight=1)
            ttk.Button(available_btns, text="Cài đặt", command=_install_selected_plugin).grid(row=0, column=0, sticky="w")
            ttk.Button(available_btns, text="Xem plugin đã cài", command=lambda: notebook.select(tab_installed)).grid(row=0, column=2, sticky="e")
            ttk.Label(available_frame, textvariable=plugin_status_var).grid(row=3, column=0, sticky="w", pady=(6, 0))

            tab_installed.columnconfigure(0, weight=1)
            tab_installed.rowconfigure(0, weight=1)

            installed_frame = ttk.LabelFrame(tab_installed, text="Plugin đã cài", padding=10)
            installed_frame.grid(row=0, column=0, sticky="nsew")
            installed_frame.columnconfigure(0, weight=1)
            installed_frame.rowconfigure(0, weight=1)

            installed_cols = ("id", "name", "version", "update", "source")
            installed_tree = ttk.Treeview(installed_frame, columns=installed_cols, show="headings", selectmode="browse")
            installed_tree.heading("id", text="ID")
            installed_tree.heading("name", text="Tên")
            installed_tree.heading("version", text="Version")
            installed_tree.heading("update", text="Update")
            installed_tree.heading("source", text="Source")
            installed_tree.column("id", width=120)
            installed_tree.column("name", width=200)
            installed_tree.column("version", width=80)
            installed_tree.column("update", width=70)
            installed_tree.column("source", width=200)
            installed_tree.grid(row=0, column=0, sticky="nsew")
            installed_scroll = ttk.Scrollbar(installed_frame, orient="vertical", command=installed_tree.yview)
            installed_tree.configure(yscrollcommand=installed_scroll.set)
            installed_scroll.grid(row=0, column=1, sticky="ns")

            installed_btns = ttk.Frame(tab_installed)
            installed_btns.grid(row=1, column=0, sticky="ew", pady=(6, 0))
            installed_btns.columnconfigure(1, weight=1)
            ttk.Button(installed_btns, text="Làm mới", command=_refresh_installed_plugins).grid(row=0, column=0, sticky="w")
            ttk.Button(installed_btns, text="Cập nhật", command=_update_selected_plugin).grid(row=0, column=2, sticky="e")
            ttk.Button(installed_btns, text="Gỡ", command=_remove_selected_plugin).grid(row=0, column=3, sticky="e", padx=(6, 0))
            ttk.Label(tab_installed, textvariable=installed_status_var).grid(row=2, column=0, sticky="w", pady=(6, 0))

            tab_cache.columnconfigure(0, weight=1)
            tab_cache.rowconfigure(2, weight=1)
            cache_status_var = tk.StringVar(value="Đang tải dữ liệu cache...")
            cache_search_var = tk.StringVar(value="")
            cache_row_map = {}
            cache_items = []

            def _format_cache_size(size_bytes: int) -> str:
                try:
                    num = float(size_bytes or 0)
                except Exception:
                    num = 0.0
                units = ["B", "KB", "MB", "GB", "TB"]
                idx = 0
                while num >= 1024.0 and idx < len(units) - 1:
                    num /= 1024.0
                    idx += 1
                return f"{num:.1f} {units[idx]}"

            def _refresh_book_cache_list():
                nonlocal cache_items
                cache_items = self._nd5_list_book_caches()
                _apply_book_cache_filter()

            def _apply_book_cache_filter(*_args):
                nonlocal cache_row_map
                term = cache_search_var.get().strip().lower()
                items = list(cache_items)
                if term:
                    items = [
                        item for item in items
                        if term in str(item.get("title") or "").lower()
                        or term in str(item.get("author") or "").lower()
                        or term in str(item.get("book_id") or "").lower()
                    ]
                cache_row_map = {}
                cache_tree.delete(*cache_tree.get_children())
                total_size = sum(int(item.get("size_bytes") or 0) for item in cache_items)
                total_chaps = sum(int(item.get("chapters_count") or 0) for item in cache_items)
                for idx, item in enumerate(items):
                    iid = f"cache_{idx}"
                    key = str(item.get("cache_key") or "")
                    cache_row_map[iid] = key
                    cache_tree.insert(
                        "",
                        "end",
                        iid=iid,
                        values=(
                            item.get("plugin_id") or "",
                            item.get("book_id") or "",
                            item.get("title") or "",
                            item.get("author") or "",
                            str(item.get("toc_count") or 0),
                            str(item.get("chapters_count") or 0),
                            item.get("updated_at") or "",
                            _format_cache_size(item.get("size_bytes") or 0),
                        ),
                    )
                cache_status_var.set(
                    f"Hiển thị {len(items)}/{len(cache_items)} truyện | {total_chaps} chương đã cache | {_format_cache_size(total_size)}"
                )

            def _delete_selected_cache():
                selected = list(cache_tree.selection())
                if not selected:
                    messagebox.showinfo("Dữ liệu truyện", "Chọn ít nhất 1 truyện để xóa cache.", parent=dlg)
                    return
                cache_keys = []
                for iid in selected:
                    key = cache_row_map.get(iid)
                    if key:
                        cache_keys.append(key)
                if not cache_keys:
                    messagebox.showwarning("Dữ liệu truyện", "Không đọc được cache key của mục đã chọn.", parent=dlg)
                    return
                if not messagebox.askyesno(
                    "Xóa cache truyện",
                    f"Bạn có chắc muốn xóa cache của {len(cache_keys)} truyện đã chọn?",
                    parent=dlg,
                ):
                    return
                failed = 0
                for key in cache_keys:
                    if not self._nd5_delete_book_cache(key):
                        failed += 1
                _refresh_book_cache_list()
                if failed:
                    messagebox.showwarning("Dữ liệu truyện", f"Đã xóa nhưng còn {failed} mục thất bại.", parent=dlg)

            def _delete_all_cache():
                if not messagebox.askyesno(
                    "Xóa toàn bộ cache ND5",
                    "Xóa toàn bộ dữ liệu truyện đã cache (detail/toc/chap)?",
                    parent=dlg,
                ):
                    return
                removed = self._nd5_clear_book_cache()
                _refresh_book_cache_list()
                messagebox.showinfo("Dữ liệu truyện", f"Đã xóa {removed} mục cache.", parent=dlg)

            ttk.Label(
                tab_cache,
                text="ND5 tự lưu detail/toc/chap vào local để không mất khi tắt app hoặc cập nhật.",
                foreground="#6b7280",
            ).grid(row=0, column=0, sticky="w", pady=(0, 8))

            cache_search_row = ttk.Frame(tab_cache)
            cache_search_row.grid(row=1, column=0, sticky="ew", pady=(0, 8))
            cache_search_row.columnconfigure(1, weight=1)
            ttk.Label(cache_search_row, text="Tìm tên truyện/tác giả:").grid(row=0, column=0, sticky="w")
            ttk.Entry(cache_search_row, textvariable=cache_search_var).grid(row=0, column=1, sticky="ew", padx=(8, 0))

            cache_cols = ("plugin", "book_id", "title", "author", "toc_count", "chap_count", "updated", "size")
            cache_tree = ttk.Treeview(tab_cache, columns=cache_cols, show="headings", selectmode="extended")
            cache_tree.heading("plugin", text="Nguồn")
            cache_tree.heading("book_id", text="Book ID")
            cache_tree.heading("title", text="Tên truyện")
            cache_tree.heading("author", text="Tác giả")
            cache_tree.heading("toc_count", text="TOC")
            cache_tree.heading("chap_count", text="Chap cache")
            cache_tree.heading("updated", text="Cập nhật")
            cache_tree.heading("size", text="Dung lượng")
            cache_tree.column("plugin", width=90, anchor="w")
            cache_tree.column("book_id", width=120, anchor="w")
            cache_tree.column("title", width=240, anchor="w")
            cache_tree.column("author", width=130, anchor="w")
            cache_tree.column("toc_count", width=70, anchor="e")
            cache_tree.column("chap_count", width=90, anchor="e")
            cache_tree.column("updated", width=150, anchor="w")
            cache_tree.column("size", width=90, anchor="e")
            cache_tree.grid(row=2, column=0, sticky="nsew")
            cache_scroll = ttk.Scrollbar(tab_cache, orient="vertical", command=cache_tree.yview)
            cache_tree.configure(yscrollcommand=cache_scroll.set)
            cache_scroll.grid(row=2, column=1, sticky="ns")

            cache_btns = ttk.Frame(tab_cache)
            cache_btns.grid(row=3, column=0, sticky="ew", pady=(8, 0))
            cache_btns.columnconfigure(1, weight=1)
            ttk.Button(cache_btns, text="Làm mới", command=_refresh_book_cache_list).grid(row=0, column=0, sticky="w")
            ttk.Button(cache_btns, text="Xóa mục chọn", command=_delete_selected_cache).grid(row=0, column=2, sticky="e")
            ttk.Button(cache_btns, text="Xóa tất cả", command=_delete_all_cache).grid(row=0, column=3, sticky="e", padx=(6, 0))
            ttk.Label(tab_cache, textvariable=cache_status_var).grid(row=4, column=0, sticky="w", pady=(8, 0))

            search_var.trace_add("write", _apply_available_filter)  # type: ignore[arg-type]
            cache_search_var.trace_add("write", _apply_book_cache_filter)  # type: ignore[arg-type]
            _render_source_list()
            _refresh_installed_plugins()
            _refresh_book_cache_list()

            btn_row = ttk.Frame(content)
            btn_row.grid(row=1, column=0, sticky="e", pady=(10, 0))
            def _save_and_notify():
                _persist_nd5_options()
                messagebox.showinfo("ND5", "Đã lưu cài đặt.", parent=dlg)

            ttk.Button(btn_row, text="Lưu", command=_save_and_notify).pack(side=tk.RIGHT)
            ttk.Button(btn_row, text="Đóng", command=dlg.destroy).pack(side=tk.RIGHT, padx=(0, 8))

            def _on_close():
                _persist_nd5_options()
                dlg.destroy()

            dlg.protocol("WM_DELETE_WINDOW", _on_close)

        def _open_extra_values_dialog():
            plugin = _current_plugin()
            if not plugin:
                messagebox.showinfo("ND5", "Chưa chọn plugin.", parent=win)
                return
            fields = _get_plugin_extra_fields()
            builder = _get_plugin_extra_ui_builder()
            if not fields and not builder:
                messagebox.showinfo("ND5", "Plugin này không có giá trị bổ sung.", parent=win)
                return
            dlg = tk.Toplevel(win)
            self._apply_window_icon(dlg)
            dlg.title(f"Giá trị bổ sung ({plugin.id})")
            dlg.geometry("560x420")
            dlg.columnconfigure(0, weight=1)
            dlg.rowconfigure(0, weight=1)

            container = ttk.Frame(dlg, padding=12)
            container.grid(row=0, column=0, sticky="nsew")
            container.columnconfigure(0, weight=1)
            container.rowconfigure(0, weight=1)

            canvas = tk.Canvas(container, highlightthickness=0)
            canvas.grid(row=0, column=0, sticky="nsew")
            scroll = ttk.Scrollbar(container, orient="vertical", command=canvas.yview)
            scroll.grid(row=0, column=1, sticky="ns")
            canvas.configure(yscrollcommand=scroll.set)

            inner = ttk.Frame(canvas)
            inner.columnconfigure(1, weight=1)
            inner_id = canvas.create_window((0, 0), window=inner, anchor="nw")

            def _sync_inner(_event=None):
                bbox = canvas.bbox("all")
                if bbox:
                    canvas.configure(scrollregion=bbox)
                canvas.itemconfigure(inner_id, width=canvas.winfo_width())

            inner.bind("<Configure>", _sync_inner)
            canvas.bind("<Configure>", lambda e: canvas.itemconfigure(inner_id, width=e.width))

            values = _get_plugin_values(plugin.id)
            field_vars = {}
            perf_vars = {}
            is_python_plugin = not bool(getattr(plugin, "is_vbook_bridge", False))
            show_perf_in_dialog = is_python_plugin and str(plugin.id) != "fanqie"

            def _set_value(key: str, value):
                if not key:
                    return
                if value is None:
                    values.pop(key, None)
                    return
                text_val = str(value).strip()
                if text_val:
                    values[key] = text_val
                else:
                    values.pop(key, None)

            def _delete_value(key: str):
                if not key:
                    return
                values.pop(key, None)

            def _collect_field_values():
                for key, var in field_vars.items():
                    raw = var.get().strip()
                    if raw:
                        values[key] = raw
                    else:
                        values.pop(key, None)

            def _collect_perf_values():
                if not perf_vars:
                    return
                delay_min_raw = perf_vars["nd5_req_delay_min"].get().strip()
                delay_max_raw = perf_vars["nd5_req_delay_max"].get().strip()
                retries_raw = perf_vars["nd5_request_retries"].get().strip()
                threads_raw = perf_vars["nd5_batch_size"].get().strip()

                if delay_min_raw:
                    values["nd5_req_delay_min"] = self._nd5_parse_float(delay_min_raw, 0.0, 0.0)
                else:
                    values.pop("nd5_req_delay_min", None)
                    values.pop("nd5_delay_min", None)

                if delay_max_raw:
                    base_min = float(values.get("nd5_req_delay_min", 0.0))
                    values["nd5_req_delay_max"] = self._nd5_parse_float(delay_max_raw, base_min, base_min)
                else:
                    values.pop("nd5_req_delay_max", None)
                    values.pop("nd5_delay_max", None)

                if retries_raw:
                    values["nd5_request_retries"] = self._nd5_parse_int(
                        retries_raw,
                        DEFAULT_ND5_OPTIONS["request_retries"],
                        1,
                        99,
                    )
                else:
                    values.pop("nd5_request_retries", None)
                    values.pop("nd5_retry", None)

                if threads_raw:
                    values["nd5_batch_size"] = self._nd5_parse_batch_size_for_plugin(
                        plugin.id,
                        threads_raw,
                        default=self._nd5_default_batch_size_for_plugin(plugin.id),
                    )
                else:
                    values.pop("nd5_batch_size", None)
                    values.pop("nd5_batch_workers", None)
                    values.pop("nd5_download_threads", None)
                    values.pop("nd5_threads", None)

            def _save_values(payload=None):
                if payload is None:
                    _collect_field_values()
                    _collect_perf_values()
                    data = dict(values)
                else:
                    data = dict(payload)
                _save_plugin_values(plugin.id, data)

            def _run_task(task, on_done=None, on_error=None):
                def worker():
                    try:
                        result = task()
                    except Exception as exc:
                        if on_error:
                            self.after(0, lambda exc=exc: on_error(exc))
                        return
                    if on_done:
                        self.after(0, lambda: on_done(result))
                threading.Thread(target=worker, daemon=True).start()

            def _open_browser(url: str):
                opener = getattr(self, "_open_in_app_browser", None)
                if callable(opener):
                    try:
                        opener(url, force_overlay=True)
                        return
                    except TypeError:
                        try:
                            opener(url)
                            return
                        except Exception:
                            pass
                    except Exception:
                        pass
                try:
                    import webbrowser

                    webbrowser.open(url)
                except Exception:
                    messagebox.showerror("ND5", "Không mở được trình duyệt.", parent=dlg)

            row = 0
            if show_perf_in_dialog:
                perf_frame = ttk.LabelFrame(
                    inner,
                    text="Tuỳ chỉnh ND5 cho plugin này (để trống = dùng global)",
                    padding=8,
                )
                perf_frame.grid(row=row, column=0, columnspan=2, sticky="ew", pady=(0, 10))
                perf_frame.columnconfigure(1, weight=1)
                perf_frame.columnconfigure(3, weight=1)
                perf_vars["nd5_req_delay_min"] = tk.StringVar(
                    value=str(values.get("nd5_req_delay_min", values.get("nd5_delay_min", "")) or "")
                )
                perf_vars["nd5_req_delay_max"] = tk.StringVar(
                    value=str(values.get("nd5_req_delay_max", values.get("nd5_delay_max", "")) or "")
                )
                perf_vars["nd5_request_retries"] = tk.StringVar(
                    value=str(values.get("nd5_request_retries", values.get("nd5_retry", "")) or "")
                )
                perf_vars["nd5_batch_size"] = tk.StringVar(
                    value=str(values.get("nd5_batch_size", "") or "")
                )

                ttk.Label(perf_frame, text="Delay min (giây):").grid(row=0, column=0, sticky="w")
                ttk.Entry(perf_frame, textvariable=perf_vars["nd5_req_delay_min"], width=12).grid(
                    row=0, column=1, sticky="w", padx=(6, 16)
                )
                ttk.Label(perf_frame, text="Delay max (giây):").grid(row=0, column=2, sticky="w")
                ttk.Entry(perf_frame, textvariable=perf_vars["nd5_req_delay_max"], width=12).grid(
                    row=0, column=3, sticky="w", padx=(6, 0)
                )
                ttk.Label(perf_frame, text="Retry riêng:").grid(row=1, column=0, sticky="w", pady=(8, 0))
                ttk.Entry(perf_frame, textvariable=perf_vars["nd5_request_retries"], width=12).grid(
                    row=1, column=1, sticky="w", padx=(6, 16), pady=(8, 0)
                )
                ttk.Label(perf_frame, text="Batch riêng:").grid(row=1, column=2, sticky="w", pady=(8, 0))
                ttk.Entry(perf_frame, textvariable=perf_vars["nd5_batch_size"], width=12).grid(
                    row=1, column=3, sticky="w", padx=(6, 0), pady=(8, 0)
                )
                row += 1
            elif str(plugin.id) == "fanqie":
                ttk.Label(
                    inner,
                    text="Fanqie chỉnh delay/retry/batch trong nút Fanqie Setting.",
                    foreground="#6b7280",
                ).grid(row=row, column=0, columnspan=2, sticky="w", pady=(0, 10))
                row += 1

            skip_default = False
            if builder:
                custom_frame = ttk.Frame(inner)
                custom_frame.grid(row=row, column=0, columnspan=2, sticky="ew", pady=(0, 10))
                custom_frame.columnconfigure(0, weight=1)
                try:
                    result = builder(
                        custom_frame,
                        values,
                        _set_value,
                        _delete_value,
                        _save_values,
                        _run_task,
                        _open_browser,
                    )
                    if result is False:
                        skip_default = True
                    elif isinstance(result, dict) and result.get("skip_default"):
                        skip_default = True
                except Exception as exc:
                    messagebox.showerror("ND5", f"Lỗi plugin: {exc}", parent=dlg)
                row += 1

            if fields and not skip_default:
                for field in fields:
                    key = field["key"]
                    label = field["label"] or key
                    desc = field.get("description") or "Không có mô tả."
                    default_val = field.get("default", "")
                    var = tk.StringVar(value=str(values.get(key, default_val) or ""))
                    field_vars[key] = var

                    ttk.Label(inner, text=f"{label}:").grid(row=row, column=0, sticky="w", padx=(0, 8), pady=(2, 0))
                    show_char = "*" if field.get("secret") else ""
                    ttk.Entry(inner, textvariable=var, show=show_char).grid(row=row, column=1, sticky="ew", pady=(2, 0))
                    row += 1
                    ttk.Label(inner, text=desc, foreground="#6b7280", wraplength=460, justify="left").grid(
                        row=row, column=1, sticky="w", pady=(0, 8)
                    )
                    row += 1

            btn_row = ttk.Frame(container)
            btn_row.grid(row=1, column=0, columnspan=2, sticky="e", pady=(10, 0))

            def _save():
                _save_values()
                messagebox.showinfo("ND5", "Đã lưu giá trị bổ sung.", parent=dlg)

            ttk.Button(btn_row, text="Lưu", command=_save).pack(side=tk.RIGHT)
            ttk.Button(btn_row, text="Đóng", command=dlg.destroy).pack(side=tk.RIGHT, padx=(0, 8))

            dlg.protocol("WM_DELETE_WINDOW", dlg.destroy)

        def _safe_filename(name: str, default="fanqie_book"):
            cleaned = re.sub(r'[\\\\/:*?"<>|]+', "_", name or "").strip()
            return cleaned or default

        def _build_filename(meta: dict, tpl: str, fmt: str):
            base_tpl = tpl or DEFAULT_ND5_OPTIONS["filename_tpl"]
            try:
                rendered = base_tpl.format(
                    title=meta.get("title", ""),
                    author=meta.get("author", ""),
                    book_id=meta.get("book_id", ""),
                )
            except Exception:
                rendered = meta.get("title", "") or "fanqie_book"
            stem = _safe_filename(rendered, default="fanqie_book")
            ext = f".{fmt.lower()}" if fmt else ".zip"
            return stem + ext

        def _normalize_newlines(text: str):
            text = text.replace("\r\n", "\n").replace("\r", "\n")
            return re.sub(r"\n{2,}", "\n", html.unescape(text))

        def _resolve_output_path(path: str):
            if not os.path.exists(path):
                return path
            filename = os.path.basename(path)
            resp = messagebox.askyesnocancel(
                "File đã tồn tại",
                f"File '{filename}' đã tồn tại.\nYes: Ghi đè\nNo: Đổi tên\nCancel: Thoát",
                parent=win
            )
            if resp is True:
                return path
            if resp is None:
                return None
            root, ext = os.path.splitext(path)
            idx = 1
            new_path = f"{root}({idx}){ext}"
            while os.path.exists(new_path):
                idx += 1
                new_path = f"{root}({idx}){ext}"
            return new_path

        def _content_to_text(content: str):
            if content is None:
                return ""
            text = str(content)
            if "<" in text and ">" in text:
                try:
                    soup = _nd5_beautiful_soup()(text, "html.parser")
                    paragraphs = [p.get_text(" ", strip=True) for p in soup.find_all("p")]
                    if paragraphs:
                        return _normalize_newlines("\n\n".join(p for p in paragraphs if p))
                    return _normalize_newlines(soup.get_text("\n", strip=True))
                except Exception:
                    return _normalize_newlines(text)
            return _normalize_newlines(text)

        def _content_to_html(content: str):
            if content is None:
                return ""
            text = str(content)
            if "<" in text and ">" in text:
                return text
            lines = [line.strip() for line in re.split(r"\r?\n+", text) if line.strip()]
            escaped = [html.escape(line) for line in lines]
            return "<p>" + "</p><p>".join(escaped) + "</p>" if escaped else ""

        def _req_with_retry(url: str, method: str = "get", **kwargs):
            ctx = _build_ctx()
            return ctx.request_with_retry(url, method=method, **kwargs)

        def _pick_output():
            path = filedialog.askdirectory(title="Chọn thư mục lưu", initialdir=out_dir_var.get() or BASE_DIR)
            if path:
                out_dir_var.set(path)
                _persist_nd5_options()

        def _set_info(text: str):
            info_text.config(state="normal")
            info_text.delete("1.0", tk.END)
            if text:
                info_text.insert("1.0", text)
                try:
                    info_text.tag_configure("nd5_info_title", font=("TkDefaultFont", 12, "bold"), foreground="#111827")
                    info_text.tag_configure("nd5_info_author", font=("TkDefaultFont", 11, "bold"), foreground="#111827")
                    for label, tag in (("Tên truyện:", "nd5_info_title"), ("Tác giả:", "nd5_info_author")):
                        start = info_text.search(label, "1.0", tk.END)
                        while start:
                            line_end = f"{start} lineend"
                            info_text.tag_add(tag, start, line_end)
                            start = info_text.search(label, f"{line_end}+1c", tk.END)
                except Exception:
                    pass
            info_text.config(state="disabled")

        def _set_cover_image(data: Optional[bytes]):
            if not data:
                cover_label.config(image="", text="Không có bìa")
                cover_photo["image"] = None
                return
            try:
                _ensure_pillow_heif_opener()
                from PIL import Image, ImageTk

                img = Image.open(io.BytesIO(data))
                img.thumbnail((140, 200), Image.LANCZOS)
                photo = ImageTk.PhotoImage(img)
            except Exception:
                try:
                    photo = tk.PhotoImage(data=data)
                except Exception:
                    cover_label.config(image="", text="Không có bìa")
                    cover_photo["image"] = None
                    return
            cover_label.config(image=photo, text="")
            cover_photo["image"] = photo

        def _update_info_header(meta: Optional[dict]):
            if not meta:
                book_title_var.set("")
                book_meta_var.set("")
                book_status_var.set("")
                _set_cover_image(None)
                return
            title = meta.get("title", "")
            author = meta.get("author", "")
            status = meta.get("status")
            if not status and "ongoing" in meta:
                ongoing = meta.get("ongoing")
                if isinstance(ongoing, bool):
                    status = "Đang ra" if ongoing else "Hoàn thành"
            meta_lines = []
            if author:
                meta_lines.append(f"Tác giả: {author}")
            book_title_var.set(title)
            book_meta_var.set("\n".join(meta_lines))
            book_status_var.set(f"Trạng thái: {status}" if status else "")

        def _update_status(msg: str):
            status_var.set(msg)

        def _update_api_status(msg: str, also_log=False):
            api_status_var.set(msg)
            if also_log:
                try:
                    self.log(f"[ND5][{ext_var.get()}] {msg}")
                except Exception:
                    pass

        progress_state = {"active": False, "mode": "determinate", "token": 0}

        def _toggle_progress(active: bool, mode: str = "determinate"):
            if active:
                progress_state["active"] = True
                progress_state["mode"] = mode
                progress.grid()
                try:
                    # Đảm bảo không còn timer indeterminate cũ gây nhấp nháy khi chạy lại.
                    progress.stop()
                except Exception:
                    pass
                progress.config(mode=mode)
                if mode == "indeterminate":
                    progress.start(90)
                else:
                    progress.config(value=0)
            else:
                progress_state["active"] = False
                progress_state["mode"] = "determinate"
                try:
                    progress.stop()
                except Exception:
                    pass
                progress.grid_remove()
                progress.config(mode="determinate", value=0, maximum=1)

        def _start_progress(mode: str = "determinate") -> int:
            progress_state["token"] += 1
            token = progress_state["token"]
            _toggle_progress(True, mode)
            return token

        def _stop_progress(token: int):
            if token != progress_state["token"]:
                return
            _toggle_progress(False)

        btn_start_download = {"ref": None}
        btn_stop_download = {"ref": None}

        def _sync_download_buttons():
            running = bool(download_state.get("running"))
            btn_start = btn_start_download.get("ref")
            btn_stop = btn_stop_download.get("ref")
            try:
                if btn_start:
                    if running:
                        btn_start.state(["disabled"])
                    else:
                        btn_start.state(["!disabled"])
            except Exception:
                pass
            try:
                if btn_stop:
                    if running:
                        btn_stop.state(["!disabled"])
                    else:
                        btn_stop.state(["disabled"])
            except Exception:
                pass

        def _request_stop_download():
            if not download_state.get("running"):
                return
            try:
                download_state["stop_event"].set()
            except Exception:
                pass
            try:
                _update_status("Đang dừng tải...")
            except Exception:
                pass
            # Nếu đang sync job Reader thì dừng queue bên Reader theo book hiện tại.
            try:
                reader_book_id = str(download_state.get("reader_book_id") or "").strip()
                if reader_book_id:
                    threading.Thread(
                        target=lambda: self._nd5_reader_stop_download_jobs_for_book(reader_book_id),
                        daemon=True,
                    ).start()
            except Exception:
                pass

        allow_save_out_dir = out_dir_override is None

        def _persist_nd5_options():
            try:
                delay_min = max(0.0, float(req_delay_min_var.get()))
            except Exception:
                delay_min = DEFAULT_ND5_OPTIONS["req_delay_min"]
            try:
                delay_max = max(delay_min, float(req_delay_max_var.get()))
            except Exception:
                delay_max = delay_min
            try:
                timeout_val = max(1.0, float(req_timeout_var.get()))
            except Exception:
                timeout_val = DEFAULT_ND5_OPTIONS["request_timeout"]
            try:
                retries_val = max(1, int(req_retries_var.get()))
            except Exception:
                retries_val = DEFAULT_ND5_OPTIONS["request_retries"]
            try:
                threads_val = max(1, min(self._nd5_max_batch_size(), int(download_threads_var.get())))
            except Exception:
                threads_val = DEFAULT_ND5_OPTIONS["batch_size"]
            self.nd5_options = {
                "include_info": include_info_var.get(),
                "include_cover": include_cover_var.get(),
                "heading_in_zip": heading_in_zip_var.get(),
                "prefer_cache": prefer_cache_var.get(),
                "batch_size": threads_val,
                "format": fmt_var.get(),
                "title_tpl": title_tpl_var.get(),
                "range": range_var.get(),
                "out_dir": out_dir_var.get() if allow_save_out_dir else self.nd5_options.get("out_dir", ""),
                "req_delay_min": delay_min,
                "req_delay_max": delay_max,
                "request_timeout": timeout_val,
                "filename_tpl": filename_tpl_var.get(),
                "request_retries": retries_val,
            }
            self.app_config['novel_downloader5'] = dict(self.nd5_options)
            try:
                self.save_config()
            except Exception:
                pass

        def _parse_range(raw: str, max_num: Optional[int] = None):
            raw = (raw or "").replace(" ", "").lower()
            if not raw:
                return []
            if max_num is not None:
                try:
                    max_num = int(max_num)
                except Exception:
                    max_num = None
                if max_num is not None and max_num <= 0:
                    max_num = None
            result = set()
            for part in raw.split(","):
                if not part:
                    continue
                if "-" in part:
                    try:
                        start_s, end_s = part.split("-", 1)
                        if not start_s and not end_s:
                            continue
                        start_i = int(start_s) if start_s else 1
                        end_i = int(end_s) if end_s else (max_num if max_num is not None else start_i)
                        if end_i is None:
                            end_i = start_i
                        if end_i < start_i:
                            start_i, end_i = end_i, start_i
                        if max_num is not None:
                            if start_i > max_num:
                                continue
                            end_i = min(end_i, max_num)
                        if end_i < start_i:
                            continue
                        for i in range(start_i, end_i + 1):
                            result.add(i)
                    except Exception:
                        continue
                else:
                    try:
                        result.add(int(part))
                    except Exception:
                        continue
            return sorted(result)

        def _check_backend():
            plugin = _current_plugin()
            if not plugin:
                _update_api_status("Không tìm thấy plugin đã chọn.", also_log=True)
                return False
            if not getattr(plugin, "requires_bridge", False):
                _update_api_status("Dùng HTTP trực tiếp (không cần bridge).")
                return True
            if not self._ensure_fanqie_bridge_ready():
                _update_api_status("Bridge chưa chạy hoặc thiếu tools/fanqie_bridge_win.exe.", also_log=True)
                return False
            try:
                timeout_val = max(5.0, float(req_timeout_var.get() or 0))
                health_url = self._fanqie_bridge_url("/healthz")
                resp = _req_with_retry(
                    health_url,
                    headers=build_fanqie_bridge_headers(health_url, "GET", {"Accept": "application/json"}),
                    timeout=timeout_val,
                    proxies=None,
                )
                if resp.ok:
                    data = resp.json() if resp.headers.get("content-type", "").startswith("application/json") else {}
                    iid = data.get("install_id") or "unknown"
                    _update_api_status(f"Bridge đang chạy (port={self._get_fanqie_bridge_port()}, install_id={iid})", also_log=True)
                else:
                    _update_api_status(f"Bridge phản hồi mã {resp.status_code}", also_log=True)
            except Exception as exc:
                _update_api_status(f"Bridge không phản hồi: {exc}", also_log=True)
            return True

        def _start_bridge_async():
            if not _plugin_requires_bridge():
                _update_api_status("Plugin này không cần bridge.")
                return
            _update_api_status("Đang bật bridge (nền)...")

            def runner():
                started = self._ensure_fanqie_bridge_ready()
                if not started:
                    self.after(0, lambda: _update_api_status("Không chạy được fanqie_bridge_win.exe.", also_log=True))
                    return
                timeout_val = max(5.0, float(req_timeout_var.get() or 0))
                attempts = 5
                for _ in range(attempts):
                    try:
                        health_url = self._fanqie_bridge_url("/healthz")
                        resp = _req_with_retry(
                            health_url,
                            headers=build_fanqie_bridge_headers(health_url, "GET", {"Accept": "application/json"}),
                            timeout=timeout_val,
                            proxies=None,
                        )
                        if resp.ok:
                            data = resp.json() if resp.headers.get("content-type", "").startswith("application/json") else {}
                            iid = data.get("install_id") or "unknown"
                            self.after(0, lambda: _update_api_status(f"Bridge đang chạy (port={self._get_fanqie_bridge_port()}, install_id={iid})", also_log=True))
                            return
                        else:
                            self.after(0, lambda code=resp.status_code: _update_api_status(f"Bridge phản hồi mã {code}", also_log=True))
                            return
                    except Exception:
                        time.sleep(0.8)
                self.after(0, lambda: _update_api_status("Bridge không phản hồi sau khi khởi động.", also_log=True))

            threading.Thread(target=runner, daemon=True).start()
            return

        def _fetch_cover_bytes(url: str, ctx: ND5Context):
            if not url:
                return None
            try:
                resp = ctx.request_with_retry(url)
                resp.raise_for_status()
                return _normalize_nd5_cover_bytes(resp.content)
            except Exception as exc:
                ctx.log(f"Không tải được ảnh bìa: {exc}")
                return None

        def _format_info(meta: dict, toc: list):
            lines = []
            title = (meta or {}).get("title", "")
            author = (meta or {}).get("author", "")
            status = (meta or {}).get("status")
            if not status and "ongoing" in (meta or {}):
                ongoing = meta.get("ongoing")
                if isinstance(ongoing, bool):
                    status = "Đang ra" if ongoing else "Hoàn thành"
            if title:
                lines.append(f"Tên truyện: {title}")
            if author:
                lines.append(f"Tác giả: {author}")
            if status:
                lines.append(f"Trạng thái: {status}")
            if lines:
                lines.append("")
            detail = (meta or {}).get("detail")
            if detail:
                detail_text = str(detail)
                detail_text = detail_text.replace("<br/>", "\n").replace("<br />", "\n").replace("<br>", "\n")
                detail_lines = [line.strip() for line in detail_text.splitlines() if line.strip()]
                if detail_lines:
                    lines.append("Chi tiết:")
                    lines.extend(detail_lines)
                    lines.append("")
            intro = (meta or {}).get("intro") or ""
            intro = str(intro).strip()
            if intro:
                lines.append("Giới thiệu:")
                lines.extend(intro.splitlines())
                lines.append("")
            if meta.get("cover"):
                lines.append(f"Link ảnh bìa: {meta.get('cover')}")
                lines.append("")
            lines.append("Mục lục (đánh số từ trên xuống):")
            vip_map = (meta or {}).get("chapter_vip_map") or {}
            for item in toc:
                cid = str(item.get("id", "?"))
                is_vip = bool(item.get("vip")) if "vip" in item else bool(vip_map.get(cid))
                vip_mark = " [VIP]" if is_vip else ""
                lines.append(f"{item['num']:>4}: {item.get('title', '')} [ID: {cid}]{vip_mark}")
            if include_info_var.get():
                lines.append("\n* Sẽ thêm chương 0: Thông tin sách (nếu chọn).")
            return "\n".join(lines).strip()

        def _download_batch(book: dict, ids: list, fmt: str, fallback_titles: dict, ctx: ND5Context):
            if not ids:
                return {}
            plugin = _current_plugin()
            if not plugin:
                return {}
            try:
                vip_map = (book or {}).get("chapter_vip_map") or {}
                vip_loader = getattr(plugin, "download_vip_chapter_batch", None)
                if vip_map and callable(vip_loader):
                    vip_ids = [cid for cid in ids if vip_map.get(str(cid))]
                    normal_ids = [cid for cid in ids if not vip_map.get(str(cid))]
                    results = {}
                    if normal_ids:
                        results.update(plugin.download_chapter_batch(book, normal_ids, fmt, fallback_titles, ctx))
                    if vip_ids:
                        results.update(vip_loader(book, vip_ids, fmt, fallback_titles, ctx))
                    return results
                return plugin.download_chapter_batch(book, ids, fmt, fallback_titles, ctx)
            except Exception as exc:
                ctx.log(f"Lỗi tải batch {ids}: {exc}")
                return {}

        def _write_txt(chapters: list, meta: dict, out_dir: str, title_tpl: str, fname_tpl: str):
            filename = _build_filename(meta, fname_tpl, "txt")
            path = _resolve_output_path(os.path.join(out_dir, filename))
            if not path:
                return None
            os.makedirs(out_dir, exist_ok=True)
            parts = [
                meta.get("title", ""),
                f"Tác giả: {meta.get('author', '')}",
                meta.get("intro", "").strip(),
                "",
            ]
            for ch in chapters:
                try:
                    title_line = title_tpl.format(num=ch["num"], title=ch["title"])
                except Exception:
                    title_line = f"{ch['num']}. {ch['title']}"
                parts.append(title_line)
                parts.append(_content_to_text(ch.get("content") or ""))
                parts.append("")
            with open(path, "w", encoding="utf-8") as f:
                f.write("\n".join(parts))
            return path

        def _write_zip(chapters: list, meta: dict, out_dir: str, cover_bytes: bytes = None, add_heading: bool = True, title_tpl: str = "{num}. {title}", fname_tpl: str = ""):
            filename = _build_filename(meta, fname_tpl, "zip")
            path = _resolve_output_path(os.path.join(out_dir, filename))
            if not path:
                return None
            os.makedirs(out_dir, exist_ok=True)
            with zipfile.ZipFile(path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
                if cover_bytes:
                    zf.writestr("cover.jpg", cover_bytes)
                for ch in chapters:
                    name = f"{ch['num']:04d}-{_safe_filename(ch['title'] or str(ch['num']))}.txt"
                    content_text = _content_to_text(ch.get("content") or "")
                    if add_heading:
                        try:
                            heading = title_tpl.format(num=ch["num"], title=ch["title"])
                        except Exception:
                            heading = f"{ch['num']}. {ch['title']}"
                        content_text = f"{heading}\n\n{content_text}"
                    zf.writestr(name, content_text)
            return path

        def _write_epub(chapters: list, meta: dict, out_dir: str, cover_bytes: bytes = None, fname_tpl: str = ""):
            filename = _build_filename(meta, fname_tpl, "epub")
            path = _resolve_output_path(os.path.join(out_dir, filename))
            if not path:
                return None
            os.makedirs(out_dir, exist_ok=True)
            with zipfile.ZipFile(path, "w") as zf:
                zf.writestr("mimetype", "application/epub+zip", compress_type=zipfile.ZIP_STORED)
                container_xml = """<?xml version="1.0" encoding="UTF-8"?>
<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
  <rootfiles>
    <rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/>
  </rootfiles>
</container>"""
                zf.writestr("META-INF/container.xml", container_xml)

                manifest_items = []
                spine_items = []
                nav_entries = []
                for idx, ch in enumerate(chapters):
                    href = f"chap{idx:05d}.xhtml"
                    cid = f"c{idx}"
                    title = ch.get("title") or f"{ch.get('num')}"
                    display_title = f"0. {title}" if ch.get("num") == 0 else f"{ch.get('num')}. {title}"
                    body_html = _content_to_html(ch.get("content") or "")
                    chapter_html = f"""<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml">
  <head><title>{html.escape(display_title)}</title></head>
  <body>
    <h2>{html.escape(display_title)}</h2>
    {body_html}
  </body>
</html>"""
                    zf.writestr(f"OEBPS/{href}", chapter_html)
                    manifest_items.append(f'<item id="{cid}" href="{href}" media-type="application/xhtml+xml"/>')
                    spine_items.append(f'<itemref idref="{cid}"/>')
                    nav_label = f"0. {title}" if ch.get("num") == 0 else f"{ch.get('num')}. {title}"
                    nav_entries.append(f'<li><a href="{href}">{html.escape(nav_label)}</a></li>')

                if cover_bytes:
                    zf.writestr("OEBPS/cover.jpg", cover_bytes)
                    manifest_items.append('<item id="cover-image" href="cover.jpg" media-type="image/jpeg"/>')
                    cover_meta = '<meta name="cover" content="cover-image"/>'
                else:
                    cover_meta = ""

                nav_body = "\n        ".join(nav_entries)
                nav_html = f"""<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops">
  <head><title>Nav</title></head>
  <body>
    <nav epub:type="toc">
      <h1>{html.escape(meta.get('title','Mục lục'))}</h1>
      <ol>
        {nav_body}
      </ol>
    </nav>
  </body>
</html>"""
                zf.writestr("OEBPS/nav.xhtml", nav_html)
                manifest_items.append('<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>')

                manifest_text = "\n    ".join(manifest_items)
                spine_text = "\n    ".join(spine_items)
                opf = f"""<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" unique-identifier="BookId" version="3.0">
  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
    <dc:identifier id="BookId">{html.escape(meta.get('book_id','fanqie'))}</dc:identifier>
    <dc:title>{html.escape(meta.get('title','Fanqie'))}</dc:title>
    <dc:creator>{html.escape(meta.get('author',''))}</dc:creator>
    <dc:language>zh</dc:language>
    {cover_meta}
  </metadata>
  <manifest>
    {manifest_text}
  </manifest>
  <spine>
    {spine_text}
  </spine>
</package>"""
                zf.writestr("OEBPS/content.opf", opf)
            return path

        def _fetch_info():
            plugin = _current_plugin()
            if not plugin:
                messagebox.showerror("Plugin ND5", "Không tìm thấy plugin đã chọn.", parent=win)
                return
            if _plugin_requires_reader_server() and (not self._nd5_require_reader_server_for_vbook(show_message=True)):
                _update_status("Cần mở Reader Server để dùng ext vBook.")
                return
            book_url = url_var.get().strip()
            if not book_url:
                messagebox.showinfo("Thiếu URL", "Nhập URL truyện trước.", parent=win)
                return
            if not _plugin_matches_url(plugin, book_url):
                matched = _find_plugin_for_url(book_url)
                if matched and matched.id != ext_var.get():
                    ext_var.set(matched.id)
                    _refresh_plugin_ui()
                    plugin = matched
                    _update_status(f"Đã tự đổi nguồn sang {matched.id}.")
                elif not matched:
                    use_anyway = messagebox.askyesno(
                        "Không khớp nguồn",
                        "Link không khớp với nguồn hiện tại.\nBạn có muốn tiếp tục dùng nguồn hiện tại không?",
                        parent=win,
                    )
                    if not use_anyway:
                        open_store = messagebox.askyesno(
                            "Cài thêm plugin",
                            "Không tìm thấy plugin phù hợp.\nMở Cài đặt ND5 để thêm plugin?",
                            parent=win,
                        )
                        if open_store:
                            _open_settings_dialog()
                        _update_status("Chọn lại nguồn hoặc link.")
                        return
            loaded_book_url = str(current_book.get("book_url") or "").strip()
            if range_var.get() and (not loaded_book_url or loaded_book_url != book_url):
                range_var.set("")
            _persist_nd5_options()
            _update_status("Đang lấy thông tin truyện...")
            progress_token = _start_progress("indeterminate")

            def worker():
                ctx = _build_ctx()
                cache_key_hint = self._nd5_make_book_cache_key(plugin.id, book_url=book_url, meta=None)
                try:
                    if getattr(plugin, "requires_reader_server", False) and (not self._nd5_require_reader_server_for_vbook(show_message=False)):
                        self.after(0, lambda: _update_status("Cần mở Reader Server để dùng ext vBook."))
                        return
                    if getattr(plugin, "requires_bridge", False) and not _check_backend():
                        return
                    meta, toc = plugin.fetch_book_and_toc(book_url, ctx)
                    if meta is not None and not meta.get("chapter_vip_map"):
                        inferred_vip = {
                            str(item.get("id")): bool(item.get("vip"))
                            for item in (toc or [])
                            if "vip" in item
                        }
                        if inferred_vip:
                            meta["chapter_vip_map"] = inferred_vip
                    cover_cache["bytes"] = None
                    cover_bytes = None
                    if meta.get("cover"):
                        cover_bytes = _fetch_cover_bytes(meta.get("cover"), ctx)
                        cover_cache["bytes"] = cover_bytes
                    cache_key = self._nd5_save_book_cache(
                        plugin.id,
                        book_url=book_url,
                        meta=meta,
                        toc=toc,
                    )
                    current_book["meta"] = meta
                    current_book["toc"] = toc
                    current_book["cache_key"] = cache_key
                    current_book["book_url"] = book_url
                    info_text_content = _format_info(meta, toc)
                    self.after(0, lambda: _update_info_header(meta))
                    self.after(0, lambda: _set_cover_image(cover_bytes))
                    self.after(0, lambda: _set_info(info_text_content))
                    self.after(0, lambda: _update_status(f"Đã lấy {len(toc)} chương. Sẵn sàng tải."))
                except Exception as exc:
                    ctx.log(f"Lỗi lấy thông tin: {exc}")
                    cached = self._nd5_load_book_cache(cache_key_hint) or {}
                    cached_meta = cached.get("meta") if isinstance(cached.get("meta"), dict) else None
                    cached_toc = cached.get("toc") if isinstance(cached.get("toc"), list) else None
                    if cached_meta and cached_toc:
                        current_book["meta"] = cached_meta
                        current_book["toc"] = cached_toc
                        current_book["cache_key"] = str(cached.get("cache_key") or cache_key_hint)
                        current_book["book_url"] = str(cached.get("book_url") or book_url)
                        info_text_content = _format_info(cached_meta, cached_toc)
                        cover_cache["bytes"] = None
                        self.after(0, lambda: _update_info_header(cached_meta))
                        self.after(0, lambda: _set_cover_image(None))
                        self.after(0, lambda: _set_info(info_text_content))
                        self.after(0, lambda: _update_status(f"Lỗi API, đã nạp cache local ({len(cached_toc)} chương)."))
                    else:
                        self.after(0, lambda exc=exc: messagebox.showerror("Lỗi", f"Lấy thông tin thất bại: {exc}", parent=win))
                        self.after(0, lambda: _update_status("Lỗi khi lấy thông tin."))
                finally:
                    self.after(0, lambda t=progress_token: _stop_progress(t))

            threading.Thread(target=worker, daemon=True).start()

        def _start_download():
            plugin = _current_plugin()
            if not plugin:
                messagebox.showerror("Plugin ND5", "Không tìm thấy plugin đã chọn.", parent=win)
                return
            if download_state.get("running"):
                messagebox.showinfo("Đang tải", "Đang có tiến trình tải, hãy dừng trước khi chạy tiến trình mới.", parent=win)
                return
            if _plugin_requires_reader_server() and (not self._nd5_require_reader_server_for_vbook(show_message=True)):
                _update_status("Cần mở Reader Server để dùng ext vBook.")
                return
            meta = current_book.get("meta")
            toc = current_book.get("toc") or []
            if not meta or not toc:
                messagebox.showinfo("Thiếu dữ liệu", "Hãy Lấy thông tin trước khi tải.", parent=win)
                return
            max_num = None
            if toc:
                try:
                    max_num = max(item.get("num", 0) for item in toc)
                except Exception:
                    max_num = None
            numbers = _parse_range(range_var.get(), max_num=max_num)
            num_set = set(numbers) if numbers else set(item["num"] for item in toc)
            include_info = include_info_var.get()
            if include_info:
                num_set.add(0)
            out_dir = out_dir_var.get().strip() or BASE_DIR
            fmt = (fmt_var.get() or "zip").lower()

            _update_status("Đang chuẩn bị tải...")
            progress_token = _start_progress("determinate")
            progress.config(maximum=max(1, len(num_set)), value=0)
            download_state["running"] = True
            download_state["stop_event"] = threading.Event()
            download_state["reader_book_id"] = ""
            download_state["background_mode"] = False
            download_state["close_after_stop"] = False
            _sync_download_buttons()

            def worker():
                ctx = _build_ctx()
                try:
                    _persist_nd5_options()
                    if getattr(plugin, "requires_reader_server", False) and (not self._nd5_require_reader_server_for_vbook(show_message=False)):
                        self.after(0, lambda: _update_status("Cần mở Reader Server để dùng ext vBook."))
                        return
                    if getattr(plugin, "requires_bridge", False) and not _check_backend():
                        return
                    plugin_runtime_cfg = self._nd5_runtime_options_for_plugin(
                        plugin.id,
                        is_vbook_bridge=bool(getattr(plugin, "is_vbook_bridge", False)),
                        plugin_values=_get_plugin_values(plugin.id),
                        global_overrides=_current_runtime_overrides(),
                    )
                    max_attempts = int(plugin_runtime_cfg.get("request_retries") or DEFAULT_ND5_OPTIONS["request_retries"])
                    max_attempts = max(1, min(99, max_attempts))
                    tpl = title_tpl_var.get().strip()
                    if fmt in ("txt", "zip") or (fmt == "epub" and heading_in_zip_var.get()):
                        if not tpl:
                            raise ValueError("Template tiêu đề không được rỗng.")
                        if "{num}" not in tpl and "{title}" not in tpl:
                            raise ValueError("Template phải chứa {num} hoặc {title}.")
                    book_id = (meta or {}).get("book_id") or (meta or {}).get("id") or ""
                    use_progress_cache = ext_var.get() == "fanqie" and bool(book_id)
                    progress_data = {}
                    progress_chapters = {}
                    if use_progress_cache:
                        progress_data = self._fanqie_load_progress(book_id) or {}
                        progress_chapters = progress_data.get("chapters", {})
                    cache_url = str(current_book.get("book_url") or url_var.get().strip() or "")
                    cache_key = str(
                        current_book.get("cache_key")
                        or self._nd5_make_book_cache_key(plugin.id, book_url=cache_url, meta=meta)
                    )
                    cache_entry = self._nd5_load_book_cache(cache_key) or {}
                    if getattr(plugin, "is_vbook_bridge", False):
                        try:
                            sync_result = self._nd5_sync_vbook_download_to_reader(
                                plugin=plugin,
                                book_url=cache_url,
                                selected_numbers={int(x) for x in num_set if isinstance(x, int) and int(x) > 0},
                            )
                            if isinstance(sync_result, dict):
                                download_state["reader_book_id"] = str(sync_result.get("book_id") or "").strip()
                        except Exception as sync_exc:
                            ctx.log(f"[ND5] Khong dong bo duoc download sang Reader: {sync_exc}")
                    stop_event = download_state.get("stop_event")
                    reader_book_id = str(download_state.get("reader_book_id") or "").strip()
                    if reader_book_id:
                        def _poll_reader_queue():
                            while download_state.get("running") and (stop_event is not None) and (not stop_event.is_set()):
                                try:
                                    jobs = self._nd5_reader_list_download_jobs(timeout=4.0)
                                    target = None
                                    for row in jobs:
                                        if str(row.get("book_id") or "").strip() == reader_book_id:
                                            target = row
                                            break
                                    if target is None:
                                        time.sleep(1.2)
                                        continue
                                    downloaded_val = int(target.get("downloaded_chapters") or 0)
                                    total_val = int(target.get("total_chapters") or 0)
                                    status_val = str(target.get("status") or "").strip()
                                    self.after(
                                        0,
                                        lambda d=downloaded_val, t=total_val, s=status_val: _update_status(
                                            f"Reader queue: {d}/{t} ({s})"
                                        ),
                                    )
                                except Exception:
                                    pass
                                time.sleep(1.4)
                        threading.Thread(target=_poll_reader_queue, daemon=True).start()
                    prefer_cache = bool(prefer_cache_var.get())
                    cached_chapters = cache_entry.get("chapters") if (prefer_cache and isinstance(cache_entry, dict)) else {}
                    fetched = {}
                    fetched_lock = threading.Lock()
                    if prefer_cache:
                        if isinstance(cached_chapters, dict):
                            for cid, payload in cached_chapters.items():
                                if not isinstance(payload, dict):
                                    continue
                                content = payload.get("content")
                                if content in (None, ""):
                                    continue
                                chapter_id = str(cid or "").strip()
                                if not chapter_id:
                                    continue
                                fetched[chapter_id] = {
                                    "title": str(payload.get("title") or ""),
                                    "content": content,
                                }
                        if isinstance(progress_chapters, dict):
                            for cid, payload in progress_chapters.items():
                                chapter_id = str(cid or "").strip()
                                if not chapter_id:
                                    continue
                                if isinstance(payload, dict):
                                    content = payload.get("content")
                                    if content in (None, ""):
                                        continue
                                    fetched[chapter_id] = {
                                        "title": str(payload.get("title") or ""),
                                        "content": content,
                                    }
                    tasks = []
                    if include_info and 0 in num_set:
                        info_content = (
                            f"{meta.get('title','')}\nTác giả: {meta.get('author','')}\n\n{meta.get('intro','')}"
                        )
                        tasks.append({"num": 0, "id": "book-info", "title": "Thông tin sách", "content": info_content})
                        if use_progress_cache and book_id:
                            progress_chapters["book-info"] = {"title": "Thông tin sách", "content": info_content}
                        fetched["book-info"] = {"title": "Thông tin sách", "content": info_content}
                    id_map = {}
                    for item in toc:
                        if not num_set or item["num"] in num_set:
                            tasks.append(
                                {
                                    "num": item["num"],
                                    "id": str(item.get("id") or item["num"]),
                                    "title": item.get("title"),
                                    "vip": bool(item.get("vip")),
                                }
                            )
                            id_map[str(item.get("id") or item["num"])] = item.get("title")
                    total = len(tasks)
                    done = 0
                    self.after(0, lambda: progress.config(maximum=max(1, total)))

                    real_chapters = [t for t in tasks if t["num"] != 0]
                    batch_size = plugin_runtime_cfg.get("batch_size")
                    if batch_size in (None, "", 0):
                        batch_size = getattr(plugin, "batch_size", 0)
                    try:
                        batch_size = int(batch_size)
                    except Exception:
                        batch_size = 0
                    if batch_size <= 0:
                        batch_size = DEFAULT_ND5_OPTIONS["batch_size"]
                    vip_map = (meta or {}).get("chapter_vip_map") or {}
                    def _download_one_batch(batch_rows: list[dict]):
                        ids = [x["id"] for x in batch_rows]
                        with fetched_lock:
                            missing = [cid for cid in ids if str(cid) not in fetched or not fetched.get(str(cid), {}).get("content")]
                        for attempt in range(1, max_attempts + 1):
                            if not missing:
                                break
                            if stop_event is not None and stop_event.is_set():
                                return ids, missing, {}
                            partial = _download_batch(meta, missing, fmt, id_map, ctx)
                            got = partial if isinstance(partial, dict) else {}
                            with fetched_lock:
                                for k, v in got.items():
                                    fetched[str(k)] = v
                                missing = [
                                    cid for cid in ids
                                    if str(cid) not in fetched
                                    or not fetched.get(str(cid), {}).get("content")
                                ]
                            if missing and attempt < max_attempts:
                                try:
                                    ctx.log(f"[ND5] Thiếu nội dung {len(missing)} chương, thử lại ({attempt}/{max_attempts})...")
                                except Exception:
                                    pass
                                try:
                                    ctx.sleep_between_requests()
                                except Exception:
                                    pass
                        return ids, missing, {}

                    batches = [real_chapters[i:i + batch_size] for i in range(0, len(real_chapters), batch_size)]
                    for batch in batches:
                        if stop_event is not None and stop_event.is_set():
                            raise RuntimeError("Đã dừng tải theo yêu cầu.")
                        ids, missing, _ = _download_one_batch(batch)
                        if missing:
                            vip_missing = [cid for cid in missing if vip_map.get(str(cid))]
                            if vip_missing:
                                raise RuntimeError(
                                    f"Không tải được nội dung {len(missing)} chương sau {max_attempts} lần thử. "
                                    f"Có {len(vip_missing)} chương VIP, hãy kiểm tra token Android."
                                )
                            raise RuntimeError(f"Không tải được nội dung {len(missing)} chương sau {max_attempts} lần thử.")
                        if use_progress_cache and book_id:
                            progress_chapters.update({str(k): v for k, v in fetched.items()})
                            progress_data["chapters"] = progress_chapters
                            progress_data["meta"] = meta
                            self._fanqie_save_progress(book_id, progress_data)
                        try:
                            self._nd5_save_book_cache(
                                plugin.id,
                                book_url=cache_url,
                                meta=meta,
                                toc=toc,
                                chapters=fetched,
                                cache_key=cache_key,
                            )
                        except Exception as cache_exc:
                            ctx.log(f"[ND5] Không lưu được cache truyện: {cache_exc}")
                        done += len(ids)
                        self.after(0, lambda d=done, tot=total: (progress.config(value=d), _update_status(f"Đang tải {d}/{tot}...")))

                    for idx, ch in enumerate(tasks):
                        if ch["num"] == 0:
                            continue
                        payload = fetched.get(str(ch["id"]))
                        if payload:
                            ch["title"] = payload.get("title") or ch.get("title") or f"Chương {ch['num']}"
                            ch["content"] = payload.get("content") or ""
                        else:
                            ch["content"] = ""
                    tasks.sort(key=lambda x: x["num"])
                    final_chapter_cache = {}
                    if isinstance(fetched, dict):
                        for cid, payload in fetched.items():
                            chapter_id = str(cid or "").strip()
                            if not chapter_id or not isinstance(payload, dict):
                                continue
                            content = payload.get("content")
                            if content in (None, ""):
                                continue
                            final_chapter_cache[chapter_id] = {
                                "title": str(payload.get("title") or ""),
                                "content": content,
                            }
                    for ch in tasks:
                        chapter_id = str(ch.get("id") or "").strip()
                        if not chapter_id:
                            continue
                        content = ch.get("content")
                        if content in (None, ""):
                            continue
                        final_chapter_cache[chapter_id] = {
                            "title": str(ch.get("title") or ""),
                            "content": content,
                        }
                    try:
                        cache_key = self._nd5_save_book_cache(
                            plugin.id,
                            book_url=cache_url,
                            meta=meta,
                            toc=toc,
                            chapters=final_chapter_cache,
                            cache_key=cache_key,
                        )
                        current_book["cache_key"] = cache_key
                        current_book["book_url"] = cache_url
                    except Exception as cache_exc:
                        ctx.log(f"[ND5] Không lưu được cache cuối: {cache_exc}")

                    cover_bytes = cover_cache.get("bytes") if include_cover_var.get() else None
                    if include_cover_var.get() and cover_bytes is None and meta.get("cover"):
                        cover_bytes = _fetch_cover_bytes(meta["cover"], ctx)

                    title_tpl = title_tpl_var.get().strip() or "{num}. {title}"
                    saved_path = None
                    fname_tpl = filename_tpl_var.get().strip() or DEFAULT_ND5_OPTIONS["filename_tpl"]
                    if fmt == "txt":
                        saved_path = _write_txt(tasks, meta, out_dir, title_tpl, fname_tpl)
                    elif fmt == "zip":
                        saved_path = _write_zip(
                            tasks,
                            meta,
                            out_dir,
                            cover_bytes if include_cover_var.get() else None,
                            heading_in_zip_var.get(),
                            title_tpl,
                            fname_tpl
                        )
                    else:
                        saved_path = _write_epub(tasks, meta, out_dir, cover_bytes if include_cover_var.get() else None, fname_tpl=fname_tpl)

                    if not saved_path:
                        self.after(0, lambda: _update_status("Đã hủy lưu file."))
                        return

                    try:
                        self.log(f"[ND5][{plugin.id}] Đã tải xong {len(tasks)} mục. Lưu tại: {saved_path}")
                    except Exception:
                        pass
                    self.after(0, lambda: _update_status(f"Đã lưu: {saved_path}"))
                    if not download_state.get("background_mode"):
                        self.after(0, lambda: messagebox.showinfo("Hoàn tất", f"Tải xong. File: {saved_path}", parent=win))
                except Exception as exc:
                    if download_state.get("stop_event") is not None and download_state["stop_event"].is_set():
                        ctx.log("Đã dừng tải theo yêu cầu.")
                        self.after(0, lambda: _update_status("Đã dừng tải."))
                    else:
                        ctx.log(f"Lỗi tải: {exc}")
                        if not download_state.get("background_mode"):
                            self.after(0, lambda exc=exc: messagebox.showerror("Lỗi tải", f"{exc}", parent=win))
                        self.after(0, lambda: _update_status("Tải thất bại."))
                finally:
                    download_state["running"] = False
                    download_state["reader_book_id"] = ""
                    self.after(0, _sync_download_buttons)
                    self.after(0, lambda t=progress_token: _stop_progress(t))
                    if download_state.get("close_after_stop"):
                        def _destroy_hidden_window():
                            try:
                                if getattr(self, "_nd5_downloader_win", None) is win:
                                    self._nd5_downloader_win = None
                            except Exception:
                                pass
                            try:
                                if win.winfo_exists():
                                    win.destroy()
                            except Exception:
                                pass
                        self.after(0, _destroy_hidden_window)

            th = threading.Thread(target=worker, daemon=True)
            download_state["worker"] = th
            th.start()

        # UI layout
        top_frame = ttk.Frame(win, padding=(10, 8))
        top_frame.grid(row=0, column=0, sticky="ew")
        top_frame.columnconfigure(1, weight=1)
        top_frame.columnconfigure(2, weight=1)
        top_frame.columnconfigure(3, weight=0)
        top_frame.columnconfigure(4, weight=0)
        plugin_ids = [p.id for p in plugins]
        source_desc_var = tk.StringVar(value=f"{_plugin_label()} | {_plugin_sample()}")
        url_label_var = tk.StringVar(value=f"URL {_plugin_label()}:")
        url_sample_var = tk.StringVar(value=_plugin_sample())
        ttk.Label(top_frame, text="Nguồn:").grid(row=0, column=0, sticky="w", padx=(0, 6))
        source_combo = ttk.Combobox(top_frame, state="readonly", width=14, values=plugin_ids, textvariable=ext_var)
        source_combo.grid(row=0, column=1, sticky="w")
        ttk.Label(top_frame, textvariable=source_desc_var, foreground="#6b7280").grid(row=0, column=2, sticky="w", padx=(10, 0))
        settings_btn = ttk.Button(top_frame, text="Cài đặt", command=_open_settings_dialog)
        settings_btn.grid(row=0, column=3, sticky="e")
        vbook_settings_btn = ttk.Button(top_frame, text="Cài đặt ext vBook", command=_open_vbook_ext_settings_dialog)
        vbook_settings_btn.grid(row=0, column=4, sticky="e", padx=(6, 0))
        vbook_settings_btn.grid_remove()
        extra_btn = ttk.Button(top_frame, text="Giá trị bổ sung", command=_open_extra_values_dialog)
        extra_btn.grid(row=1, column=1, sticky="w", pady=(4, 0))
        extra_btn.grid_remove()

        backend_frame = ttk.Frame(win, padding=(10, 2))
        backend_frame.grid(row=1, column=0, sticky="ew")
        backend_frame.columnconfigure(1, weight=1)
        ttk.Label(backend_frame, textvariable=api_status_var, foreground="#3b82f6").grid(row=0, column=0, sticky="w", pady=(4, 0))
        bridge_settings_btn = ttk.Button(
            backend_frame,
            text="Fanqie Setting",
            command=lambda: self._open_fanqie_bridge_settings(parent=win),
        )
        bridge_settings_btn.grid(row=0, column=1, sticky="e", padx=(6, 0), pady=(4, 0))

        url_frame = ttk.Frame(win, padding=(10, 4))
        url_frame.grid(row=2, column=0, sticky="ew")
        url_frame.columnconfigure(1, weight=1)
        ttk.Label(url_frame, textvariable=url_label_var).grid(row=0, column=0, sticky="w", padx=(0, 6))
        ttk.Entry(url_frame, textvariable=url_var).grid(row=0, column=1, sticky="ew")
        ttk.Button(url_frame, text="Lấy thông tin", command=_fetch_info).grid(row=0, column=2, padx=(6, 0))
        search_btn = ttk.Button(url_frame, text="Tìm kiếm", command=_open_search_dialog)
        search_btn.grid(row=0, column=3, padx=(6, 0))
        ttk.Label(url_frame, textvariable=url_sample_var, foreground="#6b7280").grid(row=1, column=1, sticky="w", pady=(2, 0))

        def _refresh_plugin_ui(event=None):
            source_desc_var.set(f"{_plugin_label()} | {_plugin_sample()}")
            url_label_var.set(f"URL {_plugin_label()}:")
            url_sample_var.set(_plugin_sample())
            if _plugin_requires_bridge():
                bridge_settings_btn.grid()
                api_status_var.set("Chưa kiểm tra bridge.")
            else:
                bridge_settings_btn.grid_remove()
                if _plugin_is_vbook_bridge():
                    api_status_var.set("Dùng Reader Server vBook bridge.")
                else:
                    api_status_var.set("Dùng HTTP trực tiếp (không cần bridge).")
            if _plugin_is_vbook_bridge():
                vbook_settings_btn.grid()
            else:
                vbook_settings_btn.grid_remove()
            if _plugin_supports_search():
                if _plugin_requires_reader_server() and (not self._nd5_reader_server_alive(timeout=0.6)):
                    search_btn.state(["disabled"])
                else:
                    search_btn.state(["!disabled"])
            else:
                search_btn.state(["disabled"])
            current_book["meta"] = None
            current_book["toc"] = []
            current_book["cache_key"] = ""
            current_book["book_url"] = ""
            cover_cache["bytes"] = None
            _update_info_header(None)
            _set_info("")
            _update_status("Nhập URL và bấm Lấy thông tin.")
            if _plugin_has_extra_values():
                extra_btn.grid()
            else:
                extra_btn.grid_remove()
        source_combo.bind("<<ComboboxSelected>>", _refresh_plugin_ui)

        opt_frame = ttk.LabelFrame(win, text="Tuỳ chọn", padding=10)
        opt_frame.grid(row=3, column=0, sticky="ew", padx=10, pady=(4, 4))
        for c in range(0, 6):
            opt_frame.columnconfigure(c, weight=0)
        opt_frame.columnconfigure(1, weight=2)
        opt_frame.columnconfigure(3, weight=1)
        ttk.Checkbutton(opt_frame, text="Tải thông tin sách (chương 0)", variable=include_info_var).grid(row=0, column=0, sticky="w")
        ttk.Checkbutton(opt_frame, text="Tải ảnh bìa", variable=include_cover_var).grid(row=0, column=1, sticky="w", padx=(10, 0))
        zip_heading_chk = ttk.Checkbutton(opt_frame, text="Ghi tiêu đề vào mỗi file (ZIP)", variable=heading_in_zip_var)
        zip_heading_chk.grid(row=0, column=2, sticky="w", padx=(10, 0))
        fmt_frame = ttk.Frame(opt_frame)
        fmt_frame.grid(row=0, column=3, sticky="e", padx=(10, 0))
        ttk.Label(fmt_frame, text="Định dạng:").pack(side=tk.LEFT, padx=(0, 4))
        fmt_combo = ttk.Combobox(fmt_frame, values=["epub", "txt", "zip"], width=8, state="readonly", textvariable=fmt_var)
        fmt_combo.pack(side=tk.LEFT)
        def _toggle_zip_heading(event=None):
            fmt = fmt_var.get().lower()
            if fmt == "zip":
                zip_heading_chk.grid()
            else:
                zip_heading_chk.grid_remove()
        fmt_combo.bind("<<ComboboxSelected>>", _toggle_zip_heading)
        _toggle_zip_heading()

        range_frame = ttk.Frame(opt_frame)
        range_frame.grid(row=1, column=0, columnspan=2, sticky="ew", pady=(8, 0))
        range_frame.columnconfigure(1, weight=1)
        ttk.Label(range_frame, text="Phạm vi tải:").grid(row=0, column=0, sticky="w")
        range_entry = ttk.Entry(range_frame, textvariable=range_var, width=18)
        range_entry.grid(row=0, column=1, sticky="ew", padx=(6, 12))
        ttk.Label(
            range_frame,
            text="Ví dụ: 1-10,15, -5,10-; trống = tất cả",
            foreground="#6b7280",
            justify="left",
            wraplength=360,
        ).grid(row=1, column=1, sticky="w", padx=(6, 12), pady=(2, 0))

        ttk.Label(opt_frame, text="Thư mục lưu:").grid(row=1, column=2, sticky="w", pady=(8, 0))
        out_entry = ttk.Entry(opt_frame, textvariable=out_dir_var)
        out_entry.grid(row=1, column=3, sticky="ew", padx=(6, 0), pady=(8, 0))
        ttk.Button(opt_frame, text="Chọn...", command=_pick_output).grid(row=1, column=4, sticky="w", padx=(6, 0), pady=(8, 0))

        info_frame = ttk.LabelFrame(win, text="Thông tin truyện", padding=10)
        info_frame.grid(row=4, column=0, sticky="nsew", padx=10, pady=(4, 4))
        info_frame.columnconfigure(1, weight=1)
        info_frame.rowconfigure(0, weight=1)

        cover_frame = ttk.Frame(info_frame)
        cover_frame.grid(row=0, column=0, sticky="nsw", padx=(0, 12))
        cover_frame.columnconfigure(0, weight=1)
        cover_label = ttk.Label(cover_frame, text="Không có bìa", anchor="center", width=18)
        cover_label.grid(row=0, column=0, sticky="n")

        title_label = ttk.Label(cover_frame, textvariable=book_title_var, font=("TkDefaultFont", 13, "bold"), wraplength=190, justify="left")
        title_label.grid(row=1, column=0, sticky="w", pady=(8, 0))
        meta_label = ttk.Label(cover_frame, textvariable=book_meta_var, font=("TkDefaultFont", 11, "bold"), foreground="#374151", justify="left", wraplength=190)
        meta_label.grid(row=2, column=0, sticky="w", pady=(4, 0))
        status_label = ttk.Label(cover_frame, textvariable=book_status_var, foreground="#2563eb", justify="left", wraplength=180)
        status_label.grid(row=3, column=0, sticky="w", pady=(4, 0))

        info_body = ttk.Frame(info_frame)
        info_body.grid(row=0, column=1, sticky="nsew")
        info_body.columnconfigure(0, weight=1)
        info_body.rowconfigure(0, weight=1)

        info_text = scrolledtext.ScrolledText(info_body, wrap=tk.WORD, state="disabled", height=12)
        info_text.grid(row=0, column=0, sticky="nsew")
        _refresh_plugin_ui()

        progress_frame = ttk.Frame(win, padding=(10, 6))
        progress_frame.grid(row=5, column=0, sticky="ew")
        progress_frame.columnconfigure(0, weight=1)
        progress = ttk.Progressbar(progress_frame, mode="determinate")
        progress.grid(row=0, column=0, sticky="ew")
        progress.grid_remove()
        ttk.Label(progress_frame, textvariable=status_var).grid(row=1, column=0, sticky="w", pady=(4, 0))
        action_inline = ttk.Frame(progress_frame)
        action_inline.grid(row=1, column=1, sticky="e", pady=(4, 0))
        btn_stop = ttk.Button(action_inline, text="Dừng tải chương", command=_request_stop_download)
        btn_stop.pack(side=tk.RIGHT, padx=(0, 6))
        btn_start = ttk.Button(action_inline, text="Bắt đầu tải", command=_start_download)
        btn_start.pack(side=tk.RIGHT, padx=(0, 6))
        btn_close = ttk.Button(action_inline, text="Đóng")
        btn_close.pack(side=tk.RIGHT)
        btn_start_download["ref"] = btn_start
        btn_stop_download["ref"] = btn_stop
        _sync_download_buttons()

        def _start_download_from_enter(event=None):
            widget = getattr(event, "widget", None)
            try:
                widget_class = widget.winfo_class() if widget else ""
            except Exception:
                widget_class = ""
            if isinstance(widget, tk.Text) or widget_class in {"TButton", "Button", "TCombobox", "Combobox"}:
                return None
            if download_state.get("running"):
                return "break"
            loaded_book_url = str(current_book.get("book_url") or "").strip()
            current_url = url_var.get().strip()
            if not current_book.get("meta") or not current_book.get("toc") or loaded_book_url != current_url:
                return None
            _start_download()
            return "break"

        win.bind("<Return>", _start_download_from_enter)

        self.after(200, _start_bridge_async)
        def _on_close_downloader():
            if download_state.get("running"):
                choice = messagebox.askyesnocancel(
                    "ND5 đang tải",
                    "Yes: Dừng tải và đóng.\nNo: Cho chạy ngầm.\nCancel: Quay lại cửa sổ.",
                    parent=win,
                )
                if choice is None:
                    return
                if choice is False:
                    download_state["background_mode"] = True
                    download_state["close_after_stop"] = False
                    _persist_nd5_options()
                    try:
                        _update_status("ND5 đang chạy ngầm...")
                    except Exception:
                        pass
                    try:
                        win.withdraw()
                    except Exception:
                        pass
                    return
                download_state["background_mode"] = True
                download_state["close_after_stop"] = True
                try:
                    _request_stop_download()
                except Exception:
                    pass
                _persist_nd5_options()
                try:
                    win.withdraw()
                except Exception:
                    pass
                return
            _persist_nd5_options()
            try:
                self._nd5_downloader_win = None
            except Exception:
                pass
            win.destroy()
        btn_close.config(command=_on_close_downloader)
        win.protocol("WM_DELETE_WINDOW", _on_close_downloader)

    def _nd5_delay_range(self):
        opts = getattr(self, "nd5_options", {}) or {}
        try:
            min_v = float(opts.get("req_delay_min", DEFAULT_ND5_OPTIONS["req_delay_min"]))
            max_v = float(opts.get("req_delay_max", DEFAULT_ND5_OPTIONS["req_delay_max"]))
        except Exception:
            min_v, max_v = DEFAULT_ND5_OPTIONS["req_delay_min"], DEFAULT_ND5_OPTIONS["req_delay_max"]
        min_v = max(0.0, min_v)
        max_v = max(min_v, max_v)
        return min_v, max_v

    def _nd5_sleep_between_requests(self, plugin_id: Optional[str] = None, extra: Optional[dict] = None):
        mn = None
        mx = None
        if isinstance(extra, dict):
            if "nd5_effective_delay_min" in extra or "nd5_effective_delay_max" in extra:
                mn = self._nd5_parse_float(extra.get("nd5_effective_delay_min", 0.0), 0.0, 0.0)
                mx = self._nd5_parse_float(extra.get("nd5_effective_delay_max", mn), mn, mn)
        if mn is None or mx is None:
            pid = str(plugin_id or "").strip()
            runtime_cfg = self._nd5_runtime_options_for_plugin(
                pid,
                is_vbook_bridge=pid.startswith("vbook_ext::"),
            )
            mn = self._nd5_parse_float(runtime_cfg.get("req_delay_min", 0.0), 0.0, 0.0)
            mx = self._nd5_parse_float(runtime_cfg.get("req_delay_max", mn), mn, mn)
        if mx < mn:
            mx = mn
        if mx <= 0:
            return
        delay = random.uniform(mn, mx)
        if delay > 0:
            time.sleep(delay)

    def _get_fanqie_headers(self):
        headers = dict(DEFAULT_API_SETTINGS.get("fanqie_headers", {}))
        custom = self.api_settings.get("fanqie_headers") if isinstance(self.api_settings, dict) else {}
        if isinstance(custom, dict):
            for k, v in custom.items():
                if v:
                    headers[k] = v
        return headers

    def _ensure_fanqie_bridge_ready(self, attempts: int = 6, delay: float = 0.8) -> bool:
        """Khởi chạy bridge nếu cần và đợi healthz phản hồi."""
        health = self._fanqie_bridge_health(timeout=2.0)
        if health.get("ok"):
            return True
        started = self._ensure_fanqie_bridge_running()
        if not started:
            return False
        for _ in range(max(1, attempts)):
            try:
                health_url = self._fanqie_bridge_url("/healthz")
                resp = _nd5_requests().get(
                    health_url,
                    headers=build_fanqie_bridge_headers(health_url, "GET", {"Accept": "application/json"}),
                    proxies=None,
                    timeout=10,
                )
                if resp.ok:
                    return True
            except Exception:
                pass
            time.sleep(max(0.1, delay))
        return False

    def _fanqie_extract_book_id(self, raw_url: str):
        if not raw_url:
            return None
        m = re.search(r"/(?:page|book|reader)/(\d+)", raw_url)
        if m:
            return m.group(1)
        m = re.search(r"(\d{6,})", raw_url)
        return m.group(1) if m else None

    def _fanqie_request_with_retry(self, url: str, headers=None, proxies=None, timeout: float = None, retries: int = None):
        if retries is None:
            try:
                retries = int((self.nd5_options or {}).get("request_retries", DEFAULT_ND5_OPTIONS["request_retries"]))
            except Exception:
                retries = DEFAULT_ND5_OPTIONS["request_retries"]
        retries = max(1, retries)
        if timeout is None:
            try:
                timeout = float((self.nd5_options or {}).get("request_timeout", DEFAULT_ND5_OPTIONS["request_timeout"]))
            except Exception:
                timeout = DEFAULT_ND5_OPTIONS["request_timeout"]
        timeout = max(5.0, timeout)
        last_exc = None
        for attempt in range(1, retries + 1):
            try:
                return _nd5_requests().get(url, headers=headers, proxies=proxies, timeout=timeout)
            except Exception as exc:
                last_exc = exc
                if attempt >= retries:
                    break
                try:
                    self.log(f"[Fanqie] Thử lại ({attempt}/{retries}) {url}: {exc}")
                except Exception:
                    pass
                time.sleep(0.5)
        if last_exc:
            raise last_exc
        raise RuntimeError("Request thất bại không rõ lý do")

    def _fanqie_fetch_toc(self, book_id: str, proxies=None, headers=None):
        """Lấy mục lục Fanqie gồm id và tiêu đề."""
        if not book_id:
            return []
        url = f"https://fanqienovel.com/page/{book_id}"
        hdrs = dict(self._get_fanqie_headers())
        if isinstance(headers, dict):
            for k, v in headers.items():
                if v:
                    hdrs[k] = v
        resp = self._fanqie_request_with_retry(url, headers=hdrs, proxies=proxies)
        resp.raise_for_status()
        soup = _nd5_beautiful_soup()(resp.text, "html.parser")
        nodes = soup.select(".page-directory-content .chapter-item") or soup.select(".page-directory-content a.chapter-item-title")
        toc = []
        if nodes:
            for idx, node in enumerate(nodes, start=1):
                a_tag = node if getattr(node, "name", "") == "a" else node.select_one("a.chapter-item-title") or node.select_one("a")
                href = a_tag.get("href", "") if a_tag else ""
                cid_match = re.search(r"/reader/(\d+)", href) if href else None
                cid = cid_match.group(1) if cid_match else None
                title = a_tag.get_text(strip=True) if a_tag else (node.get_text(strip=True) if hasattr(node, "get_text") else f"Chương {idx}")
                toc.append({"num": idx, "id": cid or str(idx), "title": title})
        if not toc:
            self.log("[Fanqie] Không tìm thấy mục lục bằng selector mặc định.")
        return toc

    def _fanqie_extract_chapter_payload(self, raw: dict, ids: list, fallback_titles: dict):
        """Chuyển response bridge thành dict {cid: {title, content}}."""
        results = {}
        candidates = []
        if isinstance(raw, dict):
            if isinstance(raw.get("chapters"), dict):
                candidates.append(raw["chapters"])
            if isinstance(raw.get("data"), dict):
                candidates.append(raw["data"])
            if not candidates:
                candidates.append(raw)
        for cand in candidates:
            if not isinstance(cand, dict):
                continue
            for cid in ids:
                entry = cand.get(cid) or cand.get(str(cid))
                if entry is None:
                    continue
                if isinstance(entry, str):
                    title = fallback_titles.get(cid) or fallback_titles.get(str(cid))
                    results[str(cid)] = {"title": title or f"Chương {cid}", "content": entry}
                    continue
                if isinstance(entry, dict):
                    title = entry.get("title") or entry.get("chapter_title") or fallback_titles.get(cid) or fallback_titles.get(str(cid)) or f"Chương {cid}"
                    content = (
                        entry.get("content")
                        or entry.get("data", {}).get("content")
                        or entry.get("chapter", {}).get("content")
                        or entry.get("text")
                        or entry.get("value")
                    )
                    results[str(cid)] = {"title": title, "content": content}
        if results:
            return results
        data_list = raw.get("data") if isinstance(raw, dict) else None
        if isinstance(data_list, list):
            for entry in data_list:
                if not isinstance(entry, dict):
                    continue
                cid = str(entry.get("item_id") or entry.get("chapter_id") or entry.get("cid") or entry.get("id") or "")
                if not cid:
                    continue
                title = entry.get("title") or fallback_titles.get(cid) or f"Chương {cid}"
                content = entry.get("content") or entry.get("data", {}).get("content")
                results[cid] = {"title": title, "content": content}
        return results

    def _fanqie_download_batch(self, ids: list, fallback_titles: dict):
        if not ids:
            return {}
        try:
            url = f"{self._fanqie_bridge_url('/content')}?item_id={','.join(ids)}"
            if self._fanqie_bridge_supports_format_txt():
                url += "&format=txt"
            self._nd5_sleep_between_requests()
            resp = self._fanqie_request_with_retry(
                url,
                headers=build_fanqie_bridge_headers(url, "GET", {"Accept": "application/json"}),
                proxies=None,
            )
            resp.raise_for_status()
            payload = resp.json()
            return self._fanqie_extract_chapter_payload(payload, ids, fallback_titles)
        except Exception as exc:
            self.log(f"[Fanqie] Lỗi tải batch {ids}: {exc}")
            return {}

    def _fanqie_content_to_text(self, content: str):
        if content is None:
            return ""
        text = str(content)
        if "<" in text and ">" in text:
            try:
                soup = _nd5_beautiful_soup()(text, "html.parser")
                paragraphs = [p.get_text(" ", strip=True) for p in soup.find_all("p")]
                if paragraphs:
                    return re.sub(r"\n{2,}", "\n", "\n\n".join(p for p in paragraphs if p))
                return re.sub(r"\n{2,}", "\n", soup.get_text("\n", strip=True))
            except Exception:
                text = text.replace("\r\n", "\n").replace("\r", "\n")
                return re.sub(r"\n{2,}", "\n", html.unescape(text))
        text = text.replace("\r\n", "\n").replace("\r", "\n")
        return re.sub(r"\n{2,}", "\n", html.unescape(text))

    def _prepare_auto_update_dir(self, book_id: str):
        root = getattr(self, "_auto_update_temp_root", os.path.join(BASE_DIR, "tmp_auto_update"))
        os.makedirs(root, exist_ok=True)
        safe = re.sub(r"[^A-Za-z0-9_-]+", "_", book_id or "auto")
        target = os.path.join(root, safe)
        try:
            if os.path.isdir(target):
                shutil.rmtree(target, ignore_errors=True)
            os.makedirs(target, exist_ok=True)
        except Exception:
            pass
        return target

    def _should_auto_credit(self) -> bool:
        return bool((self.api_settings or {}).get("auto_credit", True))
