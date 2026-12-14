"""Clean Python wrapper around native signer DLL for Fanqie Bridge requests."""
from __future__ import annotations

import ctypes
import os
import sys
import threading
from typing import Any, Dict, Mapping, Optional, Tuple
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

from app.paths import BASE_DIR, RESOURCE_DIR

_DLL_LOCK = threading.Lock()
_SIGN_FN = None
_SIGN_FN_TRIED = False


def _candidate_dll_paths() -> list[str]:
    paths: list[str] = []
    for root in (BASE_DIR, RESOURCE_DIR):
        if root:
            paths.append(os.path.join(root, "tools", "ns_bridge_client.dll"))
    if getattr(sys, "frozen", False):
        exe_dir = os.path.dirname(sys.executable)
        paths.append(os.path.join(exe_dir, "tools", "ns_bridge_client.dll"))
        paths.append(os.path.join(exe_dir, "_internal", "tools", "ns_bridge_client.dll"))
    uniq: list[str] = []
    for p in paths:
        norm = os.path.abspath(p)
        if norm not in uniq:
            uniq.append(norm)
    return uniq


def _load_sign_fn():
    global _SIGN_FN, _SIGN_FN_TRIED
    if _SIGN_FN is not None:
        return _SIGN_FN
    with _DLL_LOCK:
        if _SIGN_FN is not None:
            return _SIGN_FN
        if _SIGN_FN_TRIED and sys.platform != "win32":
            return None
        _SIGN_FN_TRIED = True
        if sys.platform != "win32":
            return None
        for path in _candidate_dll_paths():
            if not os.path.isfile(path):
                continue
            try:
                lib = ctypes.WinDLL(path)
                fn = lib.ns_py_sign_request
                fn.argtypes = [
                    ctypes.c_char_p,
                    ctypes.c_size_t,
                    ctypes.c_char_p,
                    ctypes.c_size_t,
                    ctypes.c_void_p,
                    ctypes.c_size_t,
                    ctypes.POINTER(ctypes.c_size_t),
                    ctypes.c_void_p,
                    ctypes.c_size_t,
                    ctypes.POINTER(ctypes.c_size_t),
                ]
                fn.restype = ctypes.c_int
                _SIGN_FN = fn
                return _SIGN_FN
            except Exception:
                continue
        return None


def _append_params(url: str, params: Any) -> str:
    if not params:
        return url
    parts = urlsplit(url)
    existing = parse_qsl(parts.query, keep_blank_values=True)
    if isinstance(params, Mapping):
        extra = [(str(k), "" if v is None else str(v)) for k, v in params.items() if v is not None]
    else:
        extra = [(str(k), "" if v is None else str(v)) for k, v in params if v is not None]
    merged_query = urlencode(existing + extra, doseq=True)
    return urlunsplit((parts.scheme, parts.netloc, parts.path or "/", merged_query, parts.fragment))


def prepare_bridge_url_and_headers(
    url: str,
    method: str = "GET",
    params: Any = None,
    headers: Optional[Mapping[str, str]] = None,
) -> Tuple[str, Dict[str, str]]:
    """Return `(final_url, headers_with_sig)` using native bridge signer DLL when available."""
    final_url = _append_params(str(url or ""), params)
    merged: Dict[str, str] = dict(headers or {})
    fn = _load_sign_fn()
    if fn is None:
        return final_url, merged

    parts = urlsplit(final_url)
    path_part = parts.path or "/"
    path_and_query = f"{path_part}?{parts.query}" if parts.query else path_part
    method_bytes = (method or "GET").strip().upper().encode("ascii", errors="ignore")
    url_bytes = path_and_query.encode("utf-8")

    hdr_name_buf = ctypes.create_string_buffer(64)
    hdr_name_len = ctypes.c_size_t(0)
    hdr_val_buf = ctypes.create_string_buffer(256)
    hdr_val_len = ctypes.c_size_t(0)

    try:
        rc = fn(
            method_bytes,
            len(method_bytes),
            url_bytes,
            len(url_bytes),
            ctypes.cast(hdr_name_buf, ctypes.c_void_p),
            ctypes.sizeof(hdr_name_buf),
            ctypes.byref(hdr_name_len),
            ctypes.cast(hdr_val_buf, ctypes.c_void_p),
            ctypes.sizeof(hdr_val_buf),
            ctypes.byref(hdr_val_len),
        )
        if rc == 1 and hdr_name_len.value > 0 and hdr_val_len.value > 0:
            hdr_name = hdr_name_buf.raw[: hdr_name_len.value].decode("ascii", errors="ignore")
            hdr_val = hdr_val_buf.raw[: hdr_val_len.value].decode("ascii", errors="ignore")
            if hdr_name and hdr_val:
                merged[hdr_name] = hdr_val
    except Exception:
        pass
    return final_url, merged


def build_fanqie_bridge_headers(
    url: str,
    method: str = "GET",
    headers: Optional[Mapping[str, str]] = None,
) -> Dict[str, str]:
    """Build HTTP headers including signed Fanqie Bridge auth header."""
    _, merged = prepare_bridge_url_and_headers(url, method=method, params=None, headers=headers)
    return merged


__all__ = ["prepare_bridge_url_and_headers", "build_fanqie_bridge_headers"]
