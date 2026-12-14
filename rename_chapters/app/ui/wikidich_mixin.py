import os
import re
import io
import time
import html
import json
import threading
import random
import subprocess
import shutil
import sys
import webbrowser
from datetime import datetime, timedelta
from typing import Optional
from urllib.parse import urlparse, urljoin, quote, unquote, parse_qs

import tkinter as tk
import tkinter.font as tkfont
from tkinter import ttk, filedialog, messagebox, scrolledtext, simpledialog

import requests
from bs4 import BeautifulSoup
from PIL import Image, ImageTk
from concurrent.futures import ThreadPoolExecutor, as_completed

from app.core import renamer as logic
from app.core.browser_cookies import load_browser_cookie_jar
from app.core.fanqie_bridge_auth import prepare_bridge_url_and_headers
from app.core.text_ops import TextOperations
from app.paths import BASE_DIR
from app.ui.constants import DEFAULT_API_SETTINGS, DEFAULT_UPLOAD_SETTINGS, ONLINE_SOURCES, WD_SORT_OPTIONS, SOURCE_BY_ID, WIKIDICH_COLUMNS_CONFIG, DEFAULT_VISIBLE_COLUMNS
from extensions import wikidich_ext, jjwxc_ext, po18_ext, qidian_ext, fanqienovel_ext, ihuaben_ext, douban_ext, qimao_ext
from tkinter import colorchooser

try:
    import pythoncom
except Exception:
    pythoncom = None


class WikidichCancelled(Exception):
    """Được ném ra khi người dùng hủy tác vụ Wikidich."""
    pass


class WikidichMixin:

    def create_wikidich_tab(self):
        initial_filters = dict(self.wikidich_filters)
        initial_data = self.wikidich_data
        initial_filtered = getattr(self, "wikidich_filtered", [])
        initial_new = dict(self.wd_new_chapters)
        initial_new_cache = dict(getattr(self, "wd_new_chapter_cache", {}) or {})
        initial_fanqie_chapter_cache = dict(getattr(self, "wd_fanqie_chapter_cache", {}) or {})
        self._wd_autoupdate_version = 1
        self._wd_autoupdate_marked_ids = []
        self._wd_autoupdate_history_entries = []
        self._wd_data_store = {}
        self._wd_filtered_store = {}
        self._wd_new_chapters_store = {}
        for site in ("wikidich", "koanchay"):
            if site == "koanchay":
                self.wikidich_data = {"username": None, "book_ids": [], "books": {}, "synced_at": None}
                # Load filters riêng cho Koanchay nếu có trong config
                kc_cfg = getattr(self, "app_config", {}).get("koanchay", {})
                self.wikidich_filters = dict(kc_cfg.get("advanced_filter", initial_filters))
                self.wikidich_filtered = []
                self.wd_new_chapters = {}
                self.wd_new_chapter_cache = {}
                self.wd_fanqie_chapter_cache = {}
            tab = ttk.Frame(self.notebook, padding="10")
            self._wd_tabs[site] = tab
            tab_label = "Koanchay" if site == "koanchay" else "Wikidich"
            self.notebook.add(tab, text=tab_label)
            if site == "koanchay":
                self.notebook.tab(tab, state="hidden")
            self._build_wikidich_tab_ui(tab, site)
            self._wd_contexts[site] = self._wd_capture_context()
            self._wd_site_states[site] = self._wd_capture_site_state()
            # Capture UI state mapping
            self._wd_capture_ui_state(site)
            # Init stores
            self._wd_data_store[site] = self.wikidich_data
            self._wd_filtered_store[site] = self.wikidich_filtered
            self._wd_new_chapters_store[site] = self.wd_new_chapters

        self.wd_new_chapters = initial_new
        self.wd_new_chapter_cache = initial_new_cache
        self.wd_fanqie_chapter_cache = initial_fanqie_chapter_cache
        # Initialize filter store from config
        wd_cfg = getattr(self, "app_config", {}).get("wikidich", {})
        kc_cfg = getattr(self, "app_config", {}).get("koanchay", {})
        self._wd_filters_store = {
            "wikidich": dict(wd_cfg.get("advanced_filter", initial_filters)),
            "koanchay": dict(kc_cfg.get("advanced_filter", initial_filters))
        }
        
        self.wikidich_data = initial_data
        self.wikidich_filtered = list(initial_filtered) if initial_filtered else []
        self._wd_set_active_site("wikidich", skip_save=True)
        self._wd_update_site_button_visibility()
        self._wd_load_autoupdate_state()
        self._wd_update_auto_menu_state()

    def _build_wikidich_tab_ui(self, tab, site: str):
        self.wd_site = site
        other_site = "koanchay" if site == "wikidich" else "wikidich"
        tab.columnconfigure(0, weight=1)
        tab.rowconfigure(3, weight=1)
        self.wd_missing_only_var = tk.BooleanVar(value=True)
        self.wd_detail_scope_var = tk.StringVar(value="filtered")
        self.wd_scan_volume_names_var = tk.BooleanVar(value=False)
        self._wd_adv_section_visible = False
        self._wd_pending_categories = []
        self._wd_category_options = []
        self._wd_all_category_options = []

        header = ttk.Frame(tab)
        header.grid(row=0, column=0, sticky="ew")
        header.columnconfigure(6, weight=0) # Reset weight 
        self.wd_user_label = ttk.Label(header, text="Chưa kiểm tra đăng nhập", width=25, anchor="w")
        self.wd_user_label.grid(row=0, column=0, sticky="w")
        
        sync_mb = ttk.Menubutton(header, text="Sync ▾", style="TButton")
        sync_menu = tk.Menu(sync_mb, tearoff=0)
        sync_menu.add_command(label="Cập nhật", command=self._wd_start_update_works)
        sync_menu.add_command(label="Tải work", command=self._wd_start_fetch_works)
        sync_menu.add_command(label="Tải Works (không chính chủ)", command=self._wd_prompt_fetch_foreign_works)
        sync_menu.add_command(label="Tải chi tiết", command=self._wd_prompt_detail_fetch)
        sync_mb.config(menu=sync_menu)
        sync_mb.grid(row=0, column=1, padx=(10, 0))
        self.wd_sync_menu = sync_menu

        tools_mb = ttk.Menubutton(header, text="Công cụ ▾", style="TButton")
        tools_menu = tk.Menu(tools_mb, tearoff=0)
        tools_menu.add_command(label="Liên kết", command=self._wd_open_global_links)
        tools_menu.add_command(label="Ghi chú", command=self._wd_open_global_notes)
        tools_menu.add_command(label="Thông tin", command=self._wd_open_row_color_info)
        tools_mb.config(menu=tools_menu)
        tools_mb.grid(row=0, column=2, padx=(6, 0))
        self.wd_tools_menu = tools_menu

        auto_mb = ttk.Menubutton(header, text="Auto Update ▾", style="TButton")
        auto_menu = tk.Menu(auto_mb, tearoff=0)
        auto_menu.add_command(label="Đánh dấu", command=self._wd_open_auto_mark_dialog)
        auto_menu.add_command(label="Tự động", command=self._wd_start_marked_auto_update, state=tk.DISABLED)
        auto_menu.add_command(label="Tiếp tục", command=self._wd_start_continue_auto_update, state=tk.DISABLED)
        auto_menu.add_command(label="Lịch sử", command=self._wd_open_auto_history_dialog)
        auto_mb.config(menu=auto_menu)
        auto_mb.grid(row=0, column=3, padx=(6, 0))
        self.wd_auto_menu = auto_menu

        # Group Buttons into a toolbar frame
        tools_frame = ttk.Frame(header)
        tools_frame.grid(row=0, column=4, columnspan=3, padx=(6, 0))

        if hasattr(self, "_lib_open_library_window"):
             ttk.Button(tools_frame, text="Thư viện", command=self._lib_open_library_window).pack(side=tk.LEFT, padx=(2, 2))

        ttk.Button(tools_frame, text="Cài đặt", command=self._open_api_settings_dialog).pack(side=tk.LEFT, padx=(2, 0))
        
        # Profile Select
        self.wd_profile_var = tk.StringVar(value="Profile 1")
        ttk.Label(header, text="Profile:").grid(row=0, column=7, padx=(10, 2))
        self.wd_profile_cb = ttk.Combobox(header, textvariable=self.wd_profile_var, width=15, state="readonly")
        self.wd_profile_cb.grid(row=0, column=8, padx=(0, 6))
        self.wd_profile_cb.bind("<<ComboboxSelected>>", self._wd_on_profile_change)
        
        header.columnconfigure(9, weight=1)
        header_spacer = ttk.Frame(header)
        header_spacer.grid(row=0, column=9, sticky="ew")
        

        self.wd_refresh_btn = ttk.Button(header, text="↻", width=2, command=self._wd_refresh_table_from_ram)
        self.wd_refresh_btn.grid(row=0, column=10, padx=(0, 2), sticky="e")
        
        self.wd_count_var = tk.StringVar(value="Số truyện: 0")
        self._wd_count_header_label = ttk.Label(header, textvariable=self.wd_count_var)
        self._wd_count_header_label.grid(row=0, column=11, padx=(0, 8), sticky="e")
        self.wd_basic_toggle_btn = ttk.Button(header, text="Thu gọn lọc cơ bản", command=self._wd_toggle_basic_section)
        self.wd_basic_toggle_btn.grid(row=0, column=12, padx=(6, 0))
        self.wd_site_button = ttk.Button(header, text=other_site.capitalize(), command=lambda s=other_site: self._wd_switch_site(s))
        self.wd_site_button.grid(row=0, column=13, padx=(12, 0))

        progress_frame = ttk.Frame(tab)
        progress_frame.grid(row=1, column=0, sticky="ew", pady=(6, 4))
        progress_frame.columnconfigure(1, weight=1)
        ttk.Label(progress_frame, text="Tiến độ:").grid(row=0, column=0, sticky="w")
        self.wd_progress = ttk.Progressbar(progress_frame, mode="determinate")
        self.wd_progress.grid(row=0, column=1, sticky="ew", padx=(6, 6))
        self.wd_progress_label = ttk.Label(progress_frame, text="Chờ thao tác...")
        self.wd_progress_label.grid(row=0, column=2, sticky="w")
        self.wd_cancel_btn = ttk.Button(progress_frame, text="X", width=1, command=self._wd_request_cancel, state=tk.DISABLED)
        self.wd_cancel_btn.grid(row=0, column=3, padx=(6, 0))
        self.wd_progress_frame = progress_frame
        self._wd_progress_visible = False
        progress_frame.grid_remove()

        # Scrollable Filter Container
        self._wd_filter_container = ttk.LabelFrame(tab, text="Bộ lọc cơ bản", padding=2)
        self._wd_filter_container.grid(row=2, column=0, sticky="ew")
        self._wd_filter_container.columnconfigure(0, weight=1)
        self._wd_filter_container.rowconfigure(0, weight=1)
        
        # Max height for filter area (limit overflow when mở lọc nâng cao)
        self._wd_filter_max_height = 220
        filter_canvas = tk.Canvas(self._wd_filter_container, height=160, bd=0, highlightthickness=0)
        filter_scrollbar = ttk.Scrollbar(self._wd_filter_container, orient="vertical", command=filter_canvas.yview)

        self._wd_filter_frame = ttk.Frame(filter_canvas) # Inner frame
        self._wd_filter_canvas = filter_canvas
        self._wd_filter_window_id = filter_canvas.create_window((0, 0), window=self._wd_filter_frame, anchor="nw")
        self._wd_filter_scroll_job = None
        filter_canvas.configure(yscrollcommand=filter_scrollbar.set)
        
        filter_canvas.grid(row=0, column=0, sticky="nsew")
        filter_scrollbar.grid(row=0, column=1, sticky="ns")
        
        # Check mousewheel
        def _on_filter_frame_configure(_event):
            self._wd_schedule_filter_scroll()

        def _on_filter_canvas_configure(event):
            filter_canvas.itemconfigure(self._wd_filter_window_id, width=event.width)
            self._wd_schedule_filter_scroll()

        def _on_filter_mousewheel(event):
            if event.delta:
                filter_canvas.yview_scroll(int(-1 * (event.delta / 120)), "units")
            elif getattr(event, "num", None) == 4:
                filter_canvas.yview_scroll(-3, "units")
            elif getattr(event, "num", None) == 5:
                filter_canvas.yview_scroll(3, "units")

        self._wd_filter_frame.bind("<Configure>", _on_filter_frame_configure)
        filter_canvas.bind("<Configure>", _on_filter_canvas_configure)
        filter_canvas.bind("<Enter>", lambda _e: filter_canvas.focus_set())
        filter_canvas.bind("<MouseWheel>", _on_filter_mousewheel)
        filter_canvas.bind("<Button-4>", _on_filter_mousewheel)
        filter_canvas.bind("<Button-5>", _on_filter_mousewheel)
        self._wd_filter_frame.bind("<MouseWheel>", _on_filter_mousewheel)
        self._wd_filter_frame.bind("<Button-4>", _on_filter_mousewheel)
        self._wd_filter_frame.bind("<Button-5>", _on_filter_mousewheel)

        filter_frame = self._wd_filter_frame # Alias for existing code
        filter_frame.columnconfigure(0, weight=1)
        filter_frame.columnconfigure(1, weight=0)
        
        # Grid opts for the container (used for hiding/showing if needed, though we probably just grid/forget the container now)
        # Input Frame (Left side)
        input_frame = ttk.Frame(filter_frame)
        input_frame.grid(row=0, column=0, sticky="nsew", padx=(0, 5))
        input_frame.columnconfigure(1, weight=1)
        input_frame.columnconfigure(3, weight=1)

        lbl_title = ttk.Label(input_frame, text="Tiêu đề / Tác giả:")
        lbl_title.grid(row=0, column=0, sticky="w")
        self.wd_search_var = tk.StringVar(value=self.wikidich_filters.get('search', ''))
        entry_title = ttk.Entry(input_frame, textvariable=self.wd_search_var)
        entry_title.grid(row=0, column=1, sticky="ew", padx=(4, 10))
        lbl_status = ttk.Label(input_frame, text="Trạng thái:")
        lbl_status.grid(row=0, column=2, sticky="w")
        self.wd_status_var = tk.StringVar(value=self.wikidich_filters.get('status', 'all'))
        status_values = ["all"] + wikidich_ext.STATUS_OPTIONS
        status_combo = ttk.Combobox(input_frame, state="readonly", textvariable=self.wd_status_var, values=status_values, width=18)
        status_combo.grid(row=0, column=3, sticky="w")

        lbl_summary = ttk.Label(input_frame, text="Tìm trong văn án:")
        lbl_summary.grid(row=1, column=0, sticky="w", pady=(6, 0))
        self.wd_summary_var = tk.StringVar(value=self.wikidich_filters.get('summarySearch', ''))
        entry_summary = ttk.Entry(input_frame, textvariable=self.wd_summary_var)
        entry_summary.grid(row=1, column=1, sticky="ew", padx=(4, 10), pady=(6, 0))
        lbl_sort = ttk.Label(input_frame, text="Sắp xếp:")
        lbl_sort.grid(row=1, column=2, sticky="w", pady=(6, 0))
        self._wd_sort_value_to_label = {value: label for value, label in WD_SORT_OPTIONS}
        self._wd_sort_label_to_value = {label: value for value, label in WD_SORT_OPTIONS}
        initial_sort_label = self._wd_sort_value_to_label.get(self.wikidich_filters.get('sortBy', 'recent'), WD_SORT_OPTIONS[0][1])
        self.wd_sort_label_var = tk.StringVar(value=initial_sort_label)
        sort_combo = ttk.Combobox(input_frame, state="readonly", textvariable=self.wd_sort_label_var,
                     values=[label for _, label in WD_SORT_OPTIONS], width=18)
        sort_combo.grid(row=1, column=3, sticky="w", pady=(6, 0))

        lbl_extra = ttk.Label(input_frame, text="Link bổ sung:")
        lbl_extra.grid(row=2, column=0, sticky="w", pady=(6, 0))
        self.wd_extra_link_var = tk.StringVar(value=self.wikidich_filters.get('extraLinkSearch', ''))
        entry_extra = ttk.Entry(input_frame, textvariable=self.wd_extra_link_var)
        entry_extra.grid(row=2, column=1, sticky="ew", padx=(4, 10), pady=(6, 0))
        lbl_volume_name = ttk.Label(input_frame, text="Tên quyển:")
        lbl_volume_name.grid(row=2, column=2, sticky="w", pady=(6, 0))
        self.wd_volume_name_var = tk.StringVar(value=self.wikidich_filters.get('volumeNameSearch', ''))
        entry_volume_name = ttk.Entry(input_frame, textvariable=self.wd_volume_name_var)
        entry_volume_name.grid(row=2, column=3, sticky="ew", pady=(6, 0))

        flag_labels = {
            "embedLink": "Có nhúng link",
            "embedFile": "Có nhúng file"
        }
        lbl_flags = ttk.Label(input_frame, text="Thuộc tính:")
        lbl_flags.grid(row=3, column=0, sticky="nw", pady=(8, 0))
        self.wd_flag_vars = {flag: tk.BooleanVar(value=flag in self.wikidich_filters.get('flags', [])) for flag in flag_labels}
        flag_frame = ttk.Frame(input_frame)
        flag_frame.grid(row=3, column=1, columnspan=3, sticky="w", pady=(8, 0))
        for flag, label in flag_labels.items():
            ttk.Checkbutton(flag_frame, text=label, variable=self.wd_flag_vars[flag]).pack(side=tk.LEFT, padx=(0, 12))

        # Action Frame (Right side)
        action_frame = ttk.Frame(filter_frame)
        action_frame.grid(row=0, column=1, sticky="ne")
        action_frame.columnconfigure(0, weight=1)
        apply_btn = ttk.Button(action_frame, text="Áp dụng", command=self._wd_apply_filters)
        apply_btn.grid(row=0, column=0, sticky="ew")
        check_update_btn = ttk.Button(action_frame, text="Kiểm tra cập nhật", command=self._wd_prompt_check_updates)
        check_update_btn.grid(row=1, column=0, sticky="ew", pady=(6, 0))
        self.wd_adv_toggle_btn = ttk.Button(action_frame, text="Hiện lọc nâng cao", command=self._wd_toggle_advanced_section)
        self.wd_adv_toggle_btn.grid(row=2, column=0, sticky="ew", pady=(10, 0))
        
        # New: Advanced Status Label under the toggle button
        self.wd_basic_status_var = tk.StringVar(value="")
        self.wd_adv_status_var = tk.StringVar(value="")

        # Advanced status text now shown via ticker only (avoid duplicate lines)
        self.wd_adv_status_label = ttk.Label(action_frame, textvariable=self.wd_adv_status_var, foreground="blue", wraplength=140, anchor="c")
        self.wd_adv_status_label.grid(row=3, column=0, sticky="ew", pady=(4, 0))
        self.wd_adv_status_label.grid_remove()
        self.wd_status_ticker_var = tk.StringVar(value="")
        self._wd_status_ticker_window = 36
        self._wd_status_ticker_job = None
        self._wd_status_ticker_index = 0
        self._wd_status_ticker_delay = 80
        ticker_label = ttk.Label(
            action_frame,
            textvariable=self.wd_status_ticker_var,
            width=36,
            anchor="w",
            foreground="#16a34a"
        )
        ticker_label.grid(row=4, column=0, sticky="ew", pady=(4, 0))

        # No longer used in this block as it was moved into input_frame logic above.
        # But we need to remove the old flag UI code lines as they are replaced.
        # Check original code structure.
        pass

        # Thu gọn lọc cơ bản mặc định để mở rộng bảng
        self._wd_basic_collapsed = False
        self._wd_collapse_basic_section()

        self.wd_adv_container = ttk.LabelFrame(filter_frame, text="Lọc nâng cao", padding=8)
        self.wd_adv_container.grid(row=4, column=0, columnspan=6, sticky="ew", pady=(12, 0))
        self.wd_adv_container.columnconfigure(0, weight=1)

        self.wd_from_date_var = tk.StringVar(value=self.wikidich_filters.get('fromDate', ''))
        self.wd_to_date_var = tk.StringVar(value=self.wikidich_filters.get('toDate', ''))
        adv_header = ttk.Frame(self.wd_adv_container)
        adv_header.grid(row=0, column=0, sticky="ew")
        ttk.Label(adv_header, text="Khoảng ngày cập nhật (YYYY-MM-DD)").pack(side=tk.LEFT)
        ttk.Button(adv_header, text="Đặt lại bộ lọc", command=self._wd_reset_filters).pack(side=tk.RIGHT)
        date_frame = ttk.Frame(self.wd_adv_container)
        date_frame.grid(row=1, column=0, sticky="ew", pady=(4, 10))
        from_row = ttk.Frame(date_frame)
        from_row.pack(fill=tk.X, pady=2)
        ttk.Label(from_row, text="Từ:").pack(side=tk.LEFT)
        ttk.Entry(from_row, textvariable=self.wd_from_date_var, state="readonly", width=12).pack(side=tk.LEFT, padx=(4, 4))
        ttk.Button(from_row, text="Chọn", command=lambda: self._wd_open_date_picker(self.wd_from_date_var, "Chọn ngày bắt đầu")).pack(side=tk.LEFT, padx=(0, 4))
        ttk.Button(from_row, text="Xóa", command=lambda: self._wd_clear_date(self.wd_from_date_var)).pack(side=tk.LEFT)
        to_row = ttk.Frame(date_frame)
        to_row.pack(fill=tk.X, pady=2)
        ttk.Label(to_row, text="Đến:").pack(side=tk.LEFT)
        ttk.Entry(to_row, textvariable=self.wd_to_date_var, state="readonly", width=12).pack(side=tk.LEFT, padx=(4, 4))
        ttk.Button(to_row, text="Chọn", command=lambda: self._wd_open_date_picker(self.wd_to_date_var, "Chọn ngày kết thúc")).pack(side=tk.LEFT, padx=(0, 4))
        ttk.Button(to_row, text="Xóa", command=lambda: self._wd_clear_date(self.wd_to_date_var)).pack(side=tk.LEFT)

        ttk.Label(self.wd_adv_container, text="Thể loại / tag").grid(row=2, column=0, sticky="w", pady=(4, 2))
        category_mode_frame = ttk.Frame(self.wd_adv_container)
        category_mode_frame.grid(row=3, column=0, sticky="w", pady=(0, 4))
        self.wd_category_mode_var = tk.StringVar(value=self.wikidich_filters.get("categoryMode", "and") or "and")
        ttk.Label(category_mode_frame, text="Khi chọn nhiều tag:").pack(side=tk.LEFT)
        ttk.Radiobutton(
            category_mode_frame,
            text="Đủ tất cả (AND)",
            variable=self.wd_category_mode_var,
            value="and",
            command=self._wd_update_adv_status,
        ).pack(side=tk.LEFT, padx=(8, 0))
        ttk.Radiobutton(
            category_mode_frame,
            text="Bất kỳ (OR)",
            variable=self.wd_category_mode_var,
            value="or",
            command=self._wd_update_adv_status,
        ).pack(side=tk.LEFT, padx=(8, 0))
        category_tools = ttk.Frame(self.wd_adv_container)
        category_tools.grid(row=4, column=0, sticky="ew", pady=(0, 4))
        category_tools.columnconfigure(1, weight=1)
        ttk.Label(category_tools, text="Nhóm:").grid(row=0, column=0, sticky="w")
        self.wd_category_group_var = tk.StringVar(value="Tất cả")
        self.wd_category_group_combo = ttk.Combobox(
            category_tools,
            textvariable=self.wd_category_group_var,
            values=["Tất cả", "Tính chất", "Giới tính", "Thời đại", "Loại hình", "Khác"],
            state="readonly",
            width=14,
        )
        self.wd_category_group_combo.grid(row=0, column=1, sticky="w", padx=(4, 12))
        ttk.Label(category_tools, text="Tìm tag:").grid(row=0, column=2, sticky="w")
        self.wd_category_search_var = tk.StringVar(value="")
        self.wd_category_search_entry = ttk.Entry(category_tools, textvariable=self.wd_category_search_var)
        self.wd_category_search_entry.grid(row=0, column=3, sticky="ew", padx=(4, 0))
        category_tools.columnconfigure(3, weight=1)
        self.wd_category_listbox = tk.Listbox(self.wd_adv_container, selectmode=tk.MULTIPLE, height=6, exportselection=False)
        self.wd_category_listbox.grid(row=5, column=0, sticky="ew")
        self.wd_category_listbox.bind("<<ListboxSelect>>", lambda _e: self._wd_update_pending_categories_from_visible())
        self.wd_category_group_combo.bind("<<ComboboxSelected>>", lambda _e: self._wd_refresh_category_options())
        self.wd_category_search_var.trace_add("write", lambda *_: self._wd_refresh_category_options())

        selected_category_frame = ttk.Frame(self.wd_adv_container)
        selected_category_frame.grid(row=6, column=0, sticky="ew", pady=(6, 0))
        selected_category_frame.columnconfigure(0, weight=1)
        self.wd_selected_category_listbox = tk.Listbox(selected_category_frame, selectmode=tk.MULTIPLE, height=3, exportselection=False)
        self.wd_selected_category_listbox.grid(row=0, column=0, rowspan=2, sticky="ew")
        ttk.Button(
            selected_category_frame,
            text="Bỏ tag chọn",
            command=self._wd_remove_selected_categories_from_preview,
        ).grid(row=0, column=1, sticky="ew", padx=(6, 0))
        ttk.Button(
            selected_category_frame,
            text="Xóa tất cả tag",
            command=self._wd_clear_selected_categories,
        ).grid(row=1, column=1, sticky="ew", padx=(6, 0), pady=(4, 0))

        ttk.Label(self.wd_adv_container, text="Vai trò của bạn").grid(row=7, column=0, sticky="w", pady=(8, 2))
        roles_frame = ttk.Frame(self.wd_adv_container)
        roles_frame.grid(row=8, column=0, sticky="w")
        role_labels = {
            "poster": "Tôi là người đăng",
            "managerOwner": "Đồng quản lý - chủ",
            "managerGuest": "Đồng quản lý - khách",
            "editorOwner": "Biên tập - chủ",
            "editorGuest": "Biên tập - khách"
        }
        self.wd_role_vars = {role: tk.BooleanVar(value=role in self.wikidich_filters.get('roles', [])) for role in wikidich_ext.ROLE_OPTIONS}
        for role in wikidich_ext.ROLE_OPTIONS:
            ttk.Checkbutton(roles_frame, text=role_labels.get(role, role), variable=self.wd_role_vars[role]).pack(anchor="w")

        self.wd_adv_container.grid_remove()

        self._wd_sync_filter_controls_from_filters()

        main_pane = ttk.PanedWindow(tab, orient=tk.HORIZONTAL)
        main_pane.grid(row=3, column=0, sticky="nsew", pady=(8, 0))

        detail_container = ttk.Frame(main_pane)
        detail_container.columnconfigure(0, weight=1)
        detail_container.rowconfigure(1, weight=1)
        main_pane.add(detail_container, weight=3)

        header_frame = ttk.Frame(detail_container, padding=(6, 6, 6, 0))
        header_frame.grid(row=0, column=0, sticky="ew")
        header_frame.columnconfigure(0, weight=1)
        self.wd_title_text = tk.Text(header_frame, height=2, wrap=tk.WORD, font=("Segoe UI", 11, "bold"), relief="flat", bd=0)
        self.wd_title_text.grid(row=0, column=0, sticky="ew")
        self._wd_make_text_readonly(self.wd_title_text)
        self._wd_set_text_content(self.wd_title_text, "Chưa chọn truyện")
        # Flowing buttons layout (auto wrap by width)
        self.wd_btn_flow = ttk.Frame(header_frame)
        self.wd_btn_flow.grid(row=1, column=0, sticky="ew", pady=(6, 0))
        self._wd_flow_buttons = []
        self._wd_flow_padx = 8
        self._wd_flow_pady = 4

        def _register_flow_btn(btn, visible=True):
            btn._wd_flow_hidden = not visible
            self._wd_flow_buttons.append(btn)

        b1 = ttk.Button(self.wd_btn_flow, text="Mở trang truyện", command=self._wd_open_book_in_browser)
        _register_flow_btn(b1, True)

        self.wd_auto_update_btn = ttk.Button(self.wd_btn_flow, text="Auto update", command=self._wd_auto_update_fanqie, state=tk.DISABLED)
        _register_flow_btn(self.wd_auto_update_btn, False)

        self.wd_edit_book_btn = ttk.Button(self.wd_btn_flow, text="Chỉnh sửa", command=self._wd_open_wiki_edit_uploader, state=tk.DISABLED)
        _register_flow_btn(self.wd_edit_book_btn, True)

        self.wd_chapter_list_btn = ttk.Button(self.wd_btn_flow, text="DS Chương", command=self._wd_open_chapter_list, state=tk.DISABLED)
        _register_flow_btn(self.wd_chapter_list_btn, True)

        self.wd_update_button = ttk.Button(self.wd_btn_flow, text="Cập nhật chương", command=self._wd_open_update_dialog, state=tk.DISABLED)
        _register_flow_btn(self.wd_update_button, True)

        self.wd_note_button = ttk.Button(self.wd_btn_flow, text="Ghi chú", command=self._wd_open_local_note, state=tk.DISABLED)
        _register_flow_btn(self.wd_note_button, True)

        self.wd_delete_button = ttk.Button(self.wd_btn_flow, text="Xóa", command=self._wd_delete_book, state=tk.DISABLED)
        _register_flow_btn(self.wd_delete_button, True)

        self.wd_add_lib_btn = ttk.Button(self.wd_btn_flow, text="Thêm thư viện", command=self._wd_add_to_library, state=tk.DISABLED)
        _register_flow_btn(self.wd_add_lib_btn, True)

        self._wd_flow_layout_job = None
        self._wd_flow_layouting = False
        self.wd_btn_flow.bind("<Configure>", lambda _e: self._wd_schedule_flow_layout())
        self._wd_schedule_flow_layout()

        content_container = ttk.Frame(detail_container, padding=(6, 0, 6, 6))
        content_container.grid(row=1, column=0, sticky="nsew")
        content_container.rowconfigure(0, weight=1)
        content_container.columnconfigure(0, weight=1)

        theme_bg = getattr(self, "_theme_colors", {}).get('card', None) if hasattr(self, "_theme_colors") else None
        self.wd_detail_canvas = tk.Canvas(
            content_container,
            highlightthickness=0,
            bd=0,
            background=theme_bg or self._base_bg
        )
        detail_scrollbar = ttk.Scrollbar(content_container, orient="vertical", command=self.wd_detail_canvas.yview)
        self.wd_detail_canvas.configure(yscrollcommand=detail_scrollbar.set)
        self.wd_detail_canvas.pack(side=tk.LEFT, fill=tk.BOTH, expand=True)
        detail_scrollbar.pack(side=tk.RIGHT, fill=tk.Y)

        detail_frame = ttk.Frame(self.wd_detail_canvas, padding=6)
        detail_window = self.wd_detail_canvas.create_window((0, 0), window=detail_frame, anchor="nw")
        detail_frame.columnconfigure(1, weight=1)
        detail_frame.rowconfigure(3, weight=1)

        def _configure_detail(event=None):
            bbox = self.wd_detail_canvas.bbox("all")
            if bbox:
                self.wd_detail_canvas.configure(scrollregion=bbox)
            self.wd_detail_canvas.itemconfigure(detail_window, width=self.wd_detail_canvas.winfo_width())
        detail_frame.bind("<Configure>", _configure_detail)
        self.wd_detail_canvas.bind("<Configure>", lambda e: self.wd_detail_canvas.itemconfigure(detail_window, width=e.width))
        self.wd_detail_canvas.bind("<MouseWheel>", lambda e: self.wd_detail_canvas.yview_scroll(int(-1 * (e.delta / 120)), "units"))
        detail_frame.bind("<MouseWheel>", lambda e: self.wd_detail_canvas.yview_scroll(int(-1 * (e.delta / 120)), "units"))
        self.wd_detail_canvas.bind("<Button-4>", lambda e: self.wd_detail_canvas.yview_scroll(-1, "units"))
        self.wd_detail_canvas.bind("<Button-5>", lambda e: self.wd_detail_canvas.yview_scroll(1, "units"))
        detail_frame.bind("<Button-4>", lambda e: self.wd_detail_canvas.yview_scroll(-1, "units"))
        detail_frame.bind("<Button-5>", lambda e: self.wd_detail_canvas.yview_scroll(1, "units"))

        cover_frame = ttk.Frame(detail_frame)
        cover_frame.grid(row=0, column=0, rowspan=2, sticky="nw", pady=(6, 0))
        self.wd_cover_label = tk.Label(cover_frame, text="(Bìa)", bd=0)
        self.wd_cover_label.pack()
        self.wd_cover_refresh_btn = tk.Button(
            cover_frame,
            text="⟳",
            width=2,
            height=1,
            command=self._wd_refresh_current_cover,
            takefocus=0,
        )
        self.wd_cover_refresh_btn.place(x=2, y=2)
        self.wd_cover_refresh_btn.place_forget()

        def _show_cover_actions(_event=None):
            if hasattr(self, "wd_cover_refresh_btn"):
                try:
                    self.wd_cover_refresh_btn.place(x=2, y=2)
                except Exception:
                    pass

        def _hide_cover_actions(_event=None):
            if hasattr(self, "wd_cover_refresh_btn"):
                try:
                    self.wd_cover_refresh_btn.place_forget()
                except Exception:
                    pass

        cover_frame.bind("<Enter>", _show_cover_actions)
        cover_frame.bind("<Leave>", _hide_cover_actions)

        info_frame = ttk.Frame(detail_frame)
        info_frame.grid(row=0, column=1, sticky="new", padx=(10, 0), pady=(6, 0))
        info_frame.columnconfigure(1, weight=1)
        self.wd_info_vars = {
            'author': tk.StringVar(value=""),
            'status': tk.StringVar(value=""),
            'updated': tk.StringVar(value=""),
            'chapters': tk.StringVar(value=""),
            'collections': tk.StringVar(value=""),
            'flags': tk.StringVar(value="")
        }
        ttk.Label(info_frame, text="Tác giả:").grid(row=0, column=0, sticky="w")
        self.wd_author_entry = ttk.Entry(info_frame, textvariable=self.wd_info_vars['author'], state="readonly")
        self.wd_author_entry.grid(row=0, column=1, sticky="ew")
        ttk.Label(info_frame, text="Trạng thái:").grid(row=1, column=0, sticky="w")
        self.wd_status_entry = ttk.Entry(info_frame, textvariable=self.wd_info_vars['status'], state="readonly")
        self.wd_status_entry.grid(row=1, column=1, sticky="ew")
        ttk.Label(info_frame, text="Cập nhật:").grid(row=2, column=0, sticky="w")
        self.wd_updated_entry = ttk.Entry(info_frame, textvariable=self.wd_info_vars['updated'], state="readonly")
        self.wd_updated_entry.grid(row=2, column=1, sticky="ew")
        ttk.Label(info_frame, text="Số chương:").grid(row=3, column=0, sticky="w")
        self.wd_chapters_entry = ttk.Entry(info_frame, textvariable=self.wd_info_vars['chapters'], state="readonly")
        self.wd_chapters_entry.grid(row=3, column=1, sticky="ew")
        ttk.Label(info_frame, text="Thể loại/Tag:").grid(row=4, column=0, sticky="nw", pady=(4, 0))
        self.wd_collections_text = scrolledtext.ScrolledText(info_frame, wrap=tk.WORD, height=3)
        self.wd_collections_text.grid(row=4, column=1, sticky="ew", pady=(4, 0))
        self._wd_make_text_readonly(self.wd_collections_text)
        ttk.Label(info_frame, text="Vai trò/Thuộc tính:").grid(row=5, column=0, sticky="nw", pady=(4, 0))
        self.wd_flags_text = scrolledtext.ScrolledText(info_frame, wrap=tk.WORD, height=3)
        self.wd_flags_text.grid(row=5, column=1, sticky="ew", pady=(4, 0))
        self._wd_make_text_readonly(self.wd_flags_text)

        links_frame = ttk.LabelFrame(detail_frame, text="Link bổ sung", padding=6)
        links_frame.grid(row=1, column=1, sticky="ew", padx=(10, 0), pady=(6, 0))
        links_frame.columnconfigure(0, weight=1)
        self.wd_links_listbox = tk.Listbox(links_frame, height=3)
        self.wd_links_listbox.grid(row=0, column=0, sticky="ew")
        self.wd_links_listbox.bind("<Double-Button-1>", self._wd_open_extra_link)
        self.wd_current_links = []
        self.wd_manage_links_btn = ttk.Button(
            links_frame,
            text="Quản lý...",
            command=self._wd_open_extra_links_manager,
            state=tk.DISABLED,
        )
        self.wd_manage_links_btn.grid(row=0, column=1, sticky="ns", padx=(6, 0))
        origin_row = ttk.Frame(links_frame)
        origin_row.grid(row=1, column=0, columnspan=2, sticky="ew", pady=(6, 0))
        origin_row.columnconfigure(1, weight=1)
        self.wd_manual_origin_var = tk.StringVar(value="")
        ttk.Label(origin_row, text="Web gốc:").grid(row=0, column=0, sticky="w")
        self.wd_manual_origin_entry = ttk.Entry(origin_row, textvariable=self.wd_manual_origin_var, state="readonly")
        self.wd_manual_origin_entry.grid(row=0, column=1, sticky="ew", padx=(6, 6))
        self.wd_manual_origin_btn = ttk.Button(origin_row, text="Nhập...", command=self._wd_set_manual_origin_link_from_ui, state=tk.DISABLED)
        self.wd_manual_origin_btn.grid(row=0, column=2, sticky="e")
        self.wd_manual_origin_clear_btn = ttk.Button(origin_row, text="Xóa", command=self._wd_clear_manual_origin_link_from_ui, state=tk.DISABLED)
        self.wd_manual_origin_clear_btn.grid(row=0, column=3, sticky="e", padx=(6, 0))

        link_frame = ttk.LabelFrame(detail_frame, text="Liên kết", padding=6)
        link_frame.grid(row=2, column=0, columnspan=2, sticky="ew", padx=(0, 0), pady=(6, 0))
        link_frame.columnconfigure(1, weight=1)
        self.wd_link_frame = link_frame
        self._wd_link_frame_grid = link_frame.grid_info()
        self.wd_link_path_var = tk.StringVar(value="Chưa liên kết")
        ttk.Label(link_frame, text="Thư mục:").grid(row=0, column=0, sticky="w")
        ttk.Label(link_frame, textvariable=self.wd_link_path_var).grid(row=0, column=1, sticky="w")
        btn_row = ttk.Frame(link_frame)
        btn_row.grid(row=0, column=2, sticky="e")
        ttk.Button(btn_row, text="Liên kết", command=self._wd_choose_link_folder).pack(side=tk.LEFT)
        self.wd_auto_pick_btn = ttk.Button(btn_row, text="Chọn tự động", command=self._wd_auto_pick_linked, state=tk.DISABLED)
        self.wd_auto_pick_btn.pack(side=tk.LEFT, padx=(6, 0))
        self.wd_open_link_btn = ttk.Button(btn_row, text="Mở thư mục...", command=self._wd_open_current_linked_folder, state=tk.DISABLED)
        self.wd_open_link_btn.pack(side=tk.LEFT, padx=(6, 0))
        self.wd_download_btn = ttk.Button(btn_row, text="Download", command=self._wd_open_nd5_with_linked, state=tk.DISABLED)
        self.wd_download_btn.pack(side=tk.LEFT, padx=(6, 0))
        mode_frame = ttk.Frame(link_frame)
        mode_frame.grid(row=1, column=0, columnspan=3, sticky="ew", pady=(6, 0))
        mode_frame.columnconfigure(1, weight=1)
        ttk.Label(mode_frame, text="Chế độ:").grid(row=0, column=0, sticky="w")
        mode_options = {
            "extract_then_pick": "Giải nén rồi chọn",
            "pick_latest": "Chọn thư mục mới nhất",
        }
        self._wd_mode_labels = mode_options
        self._wd_mode_reverse = {v: k for k, v in mode_options.items()}
        display_default = mode_options.get(getattr(self, "wikidich_auto_pick_mode", "extract_then_pick"), "Giải nén rồi chọn")
        self.wd_auto_mode_var = tk.StringVar(value=display_default)
        mode_combo = ttk.Combobox(
            mode_frame,
            state="readonly",
            width=24,
            values=list(mode_options.values()),
            textvariable=self.wd_auto_mode_var
        )
        mode_combo.grid(row=0, column=1, sticky="w", padx=(6, 0))
        mode_combo.bind("<<ComboboxSelected>>", lambda e: self._wd_change_auto_mode(self._wd_mode_reverse.get(self.wd_auto_mode_var.get(), "extract_then_pick")))
        ttk.Label(mode_frame, text="Giải nén rồi chọn: lấy file nén mới nhất -> giải nén -> chọn\nChọn thư mục mới nhất: lấy thư mục con mới tạo nhất.", justify="left").grid(row=1, column=0, columnspan=3, sticky="w", pady=(4, 0))

        summary_frame = ttk.LabelFrame(detail_frame, text="Văn án", padding=6)
        summary_frame.grid(row=3, column=0, columnspan=2, sticky="nsew", pady=(8, 0))
        summary_frame.columnconfigure(0, weight=1)
        summary_frame.rowconfigure(0, weight=1)
        self.wd_summary_text = scrolledtext.ScrolledText(summary_frame, wrap=tk.WORD, height=12)
        self.wd_summary_text.grid(row=0, column=0, sticky="nsew")
        self._wd_make_text_readonly(self.wd_summary_text)
        volume_frame = ttk.LabelFrame(detail_frame, text="Tên quyển hiện có", padding=6)
        volume_frame.grid(row=4, column=0, columnspan=2, sticky="nsew", pady=(8, 0))
        volume_frame.columnconfigure(0, weight=1)
        volume_frame.rowconfigure(1, weight=1)
        self.wd_volume_names_var = tk.StringVar(value="Chưa quét tên quyển.")
        ttk.Label(volume_frame, textvariable=self.wd_volume_names_var, anchor="w").grid(row=0, column=0, sticky="ew", pady=(0, 4))
        self.wd_volume_names_text = scrolledtext.ScrolledText(volume_frame, wrap=tk.WORD, height=5)
        self.wd_volume_names_text.grid(row=1, column=0, sticky="nsew")
        self._wd_make_text_readonly(self.wd_volume_names_text)

        fanqie_chapter_frame = ttk.LabelFrame(detail_frame, text="Danh sách chương Fanqie (tiếng Trung)", padding=6)
        fanqie_chapter_frame.grid(row=5, column=0, columnspan=2, sticky="nsew", pady=(8, 0))
        fanqie_chapter_frame.columnconfigure(0, weight=1)
        fanqie_chapter_frame.rowconfigure(1, weight=1)
        self.wd_fanqie_chapter_status_var = tk.StringVar(value="Chọn truyện có link Fanqie để xem cache mục lục.")
        ttk.Label(
            fanqie_chapter_frame,
            textvariable=self.wd_fanqie_chapter_status_var,
            anchor="w",
        ).grid(row=0, column=0, columnspan=2, sticky="ew", pady=(0, 4))
        self.wd_fanqie_chapter_tree = ttk.Treeview(
            fanqie_chapter_frame,
            columns=("num", "title", "character_count", "state"),
            show="headings",
            height=10,
            selectmode="browse",
        )
        self.wd_fanqie_chapter_tree.heading("num", text="STT")
        self.wd_fanqie_chapter_tree.heading("title", text="Tên chương tiếng Trung")
        self.wd_fanqie_chapter_tree.heading("character_count", text="Số ký tự")
        self.wd_fanqie_chapter_tree.heading("state", text="Trạng thái")
        self.wd_fanqie_chapter_tree.column("num", width=58, minwidth=48, anchor="center", stretch=False)
        self.wd_fanqie_chapter_tree.column("title", width=440, minwidth=220, anchor="w")
        self.wd_fanqie_chapter_tree.column("character_count", width=100, minwidth=80, anchor="e", stretch=False)
        self.wd_fanqie_chapter_tree.column("state", width=120, minwidth=100, anchor="center", stretch=False)
        self.wd_fanqie_chapter_tree.tag_configure("changed", foreground="#dc2626")
        self.wd_fanqie_chapter_tree.grid(row=1, column=0, sticky="nsew")
        fanqie_chapter_scroll = ttk.Scrollbar(
            fanqie_chapter_frame,
            orient="vertical",
            command=self.wd_fanqie_chapter_tree.yview,
        )
        self.wd_fanqie_chapter_tree.configure(yscrollcommand=fanqie_chapter_scroll.set)
        fanqie_chapter_scroll.grid(row=1, column=1, sticky="ns")

        tree_frame = ttk.Frame(main_pane)
        main_pane.add(tree_frame, weight=2)
        tree_frame.columnconfigure(0, weight=1)
        tree_frame.rowconfigure(0, weight=1)

        visible_cols = self.app_config.get('wikidich_visible_columns', list(DEFAULT_VISIBLE_COLUMNS))
        column_order = ['stt', 'title', 'status', 'updated', 'chapters', 'new_chapters', 'notes', 'views', 'rating', 'author']
        visible_cols = [col for col in column_order if col in (visible_cols or []) and col in WIKIDICH_COLUMNS_CONFIG]
        if 'title' not in visible_cols:
            if 'stt' in visible_cols:
                visible_cols.insert(1, 'title')
            else:
                visible_cols.insert(0, 'title')
        if 'stt' in visible_cols:
            visible_cols = ['stt', 'title'] + [col for col in visible_cols if col not in ('stt', 'title')]
        else:
            visible_cols = ['title'] + [col for col in visible_cols if col != 'title']
        columns = tuple(col for col in visible_cols if col in WIKIDICH_COLUMNS_CONFIG)
        self._wd_visible_columns = list(columns)  # Save for refresh
        self.wd_tree = ttk.Treeview(tree_frame, columns=columns, show="headings", selectmode="browse")
        for col in columns:
            label, width, _ = WIKIDICH_COLUMNS_CONFIG[col]
            self.wd_tree.heading(col, text=label)
            self.wd_tree.column(col, width=width, anchor="w")
        self.wd_tree.tag_configure("has_new", foreground="#16a34a")
        self.wd_tree.tag_configure("not_found", foreground="#ef4444")
        self.wd_tree.tag_configure("server_lower", foreground="#f97316")
        self.wd_tree.tag_configure("auto_marked_new", foreground="#38bdf8")
        self.wd_tree.tag_configure("origin_completed", foreground="#7c3aed")
        self.wd_tree.tag_configure("fanqie_changed", foreground="#db2777")
        self.wd_tree.grid(row=0, column=0, sticky="nsew")
        self.wd_tree.bind("<<TreeviewSelect>>", self._wd_on_select)
        self._wd_tree_fit_job = None
        self.wd_tree.bind("<Configure>", self._wd_on_tree_configure_fit)
        tree_scroll = ttk.Scrollbar(tree_frame, orient="vertical", command=self.wd_tree.yview)
        self.wd_tree.configure(yscrollcommand=tree_scroll.set)
        tree_scroll.grid(row=0, column=1, sticky="ns")

        self._wd_scan_profiles()
        self._wd_sync_profiles_all_sites()
        self._wd_sync_profiles_all_sites()
        self._wd_update_user_label()
        self._wd_apply_filters()
        self.after(50, self._wd_fit_tree_columns)
        
    def _wd_scan_profiles(self):
        # Scan BASE_DIR for qt_browser_profile*
        try:
            profiles = []
            default_dir = os.path.join(BASE_DIR, "qt_browser_profile")
            if os.path.isdir(default_dir):
                profiles.append("Profile 1")
            for name in os.listdir(BASE_DIR):
                full = os.path.join(BASE_DIR, name)
                if os.path.isdir(full) and name.startswith("qt_browser_profile_"):
                    pname = name.replace("qt_browser_profile_", "")
                    pname = pname.replace("_", " ") # restore spaces
                    if pname not in profiles:
                        profiles.append(pname)
            
            # Sort: Profile 1 first, then alphabetical
            profiles.sort(key=lambda x: (0 if x == "Profile 1" else 1, x))
            deleted = self._wd_get_deleted_profile_names()
            if deleted:
                profiles = [p for p in profiles if p not in deleted]
            if not profiles:
                profiles = ["Profile 1"]
            
            if hasattr(self, "wd_profile_cb"):
                 self.wd_profile_cb['values'] = profiles
                 current = self.wd_profile_var.get()
                 if current not in profiles:
                     self.wd_profile_var.set(profiles[0] if profiles else "Profile 1")
        except Exception:
            pass

    def _wd_sync_profiles_all_sites(self, profiles=None):
        try:
            if profiles is None:
                profiles = self._wd_list_existing_profiles()
            if not profiles:
                profiles = ["Profile 1"]
            for site in ("wikidich", "koanchay"):
                ctx = (self._wd_contexts or {}).get(site, {})
                cb = ctx.get("wd_profile_cb") or getattr(self, "wd_profile_cb", None)
                var = ctx.get("wd_profile_var") or getattr(self, "wd_profile_var", None)
                if cb:
                    cb["values"] = profiles
                if var:
                    current = var.get()
                    if current not in profiles:
                        var.set(profiles[0])
        except Exception:
            pass
    
    def _wd_capture_ui_state(self, site):
        if not hasattr(self, "_wd_ui_state"):
            self._wd_ui_state = {}
        # List of attributes to save/restore per site
        attrs = [
            "wd_search_var", "wd_status_var", "wd_summary_var", "wd_sort_label_var",
            "wd_extra_link_var", "wd_basic_status_var", "wd_adv_status_var", "wd_status_ticker_var",
            "wd_from_date_var", "wd_to_date_var", "wd_link_path_var", "wd_auto_mode_var",
            "wd_count_var", "wd_info_vars", "wd_flag_vars", "wd_role_vars",
            "wd_user_label", "_wd_count_header_label", "wd_basic_toggle_btn", "wd_site_button",
            "wd_progress", "wd_progress_label", "wd_cancel_btn", "wd_progress_frame",
            "_wd_filter_frame", "wd_adv_toggle_btn", "wd_adv_container", "wd_category_group_var",
            "wd_category_group_combo", "wd_category_search_var", "wd_category_search_entry",
            "wd_category_mode_var", "wd_category_listbox", "wd_selected_category_listbox",
            "wd_title_text", "wd_summary_text", "wd_collections_text", "wd_flags_text",
            "wd_links_listbox", "wd_current_links", "wd_manage_links_btn", "wd_auto_pick_btn", "wd_open_link_btn",
            "wd_download_btn", "wd_tree", "_wd_tree_index",
            "wd_author_entry", "wd_status_entry", "wd_updated_entry", "wd_chapters_entry",
            "wd_cover_label", "wd_detail_canvas", "wd_detail_scope_var", "wd_missing_only_var",
            "wd_scan_volume_names_var", "wd_volume_name_var", "wd_volume_names_var", "wd_volume_names_text",
            "wd_fanqie_chapter_status_var", "wd_fanqie_chapter_tree",
            "wd_cover_label", "wd_detail_canvas", "wd_detail_scope_var", "wd_missing_only_var",
            "wd_auto_update_btn", "wd_edit_book_btn", "wd_chapter_list_btn",
            "wd_update_button", "wd_note_button", "wd_delete_button", "wd_profile_var"
        ]
        state = {}
        for attr in attrs:
            if hasattr(self, attr):
                state[attr] = getattr(self, attr)
        self._wd_ui_state[site] = state

    def _wd_restore_ui_state(self, site):
        if not hasattr(self, "_wd_ui_state") or site not in self._wd_ui_state:
            return
        state = self._wd_ui_state[site]
        for attr, val in state.items():
            setattr(self, attr, val)
        # Also swap filters dict (use copy to prevent shared reference)
        if hasattr(self, "_wd_filters_store"):
            if site not in self._wd_filters_store:
                 self._wd_filters_store[site] = dict(self.wikidich_filters) if hasattr(self, "wikidich_filters") else {}
            self.wikidich_filters = dict(self._wd_filters_store[site])
        # Sync UI controls from restored filters
        self._wd_sync_filter_controls_from_filters()
    
    def _wd_switch_site(self, site):
        if site == "koanchay" and not self._wd_show_koanchay_enabled():
            messagebox.showinfo("Koanchay đang ẩn", "Bật 'Hiện Koanchay' trong tab Cài đặt để dùng lại.")
            return
        if site == getattr(self, "wd_site", ""):
            return
        # Save current filters to store before switching (use copy)
        current_site = getattr(self, "wd_site", "wikidich")
        if hasattr(self, "_wd_filters_store") and hasattr(self, "wikidich_filters"):
            self._wd_filters_store[current_site] = dict(self.wikidich_filters)

        self._wd_set_active_site(site)


    def _wd_make_text_readonly(self, widget: tk.Text):
        try:
            bg = widget.master.cget("background")
            if not bg:
                bg = self._base_bg
            widget.configure(background=bg)
        except Exception:
            widget.configure(background=self._base_bg)
        widget.configure(state="normal", cursor="arrow")
        widget.bind("<Key>", self._wd_block_text_edit)
        widget.bind("<<Paste>>", lambda e: "break")
        widget.bind("<<Cut>>", lambda e: "break")
        widget.bind("<Button-1>", lambda e: widget.focus_set())
        widget.bind("<Button-2>", lambda e: "break")
        widget.bind("<Button-3>", lambda e: widget.focus_set())

    def _wd_get_configured_domain(self, site: Optional[str] = None) -> str:
        site_name = (site or getattr(self, "wd_site", "wikidich") or "wikidich").strip().lower()
        cfg = self.api_settings if isinstance(getattr(self, "api_settings", None), dict) else {}
        if site_name == "koanchay":
            raw = (cfg.get("koanchay_domain") or DEFAULT_API_SETTINGS.get("koanchay_domain") or "https://koanchay.org/").strip()
        else:
            raw = (cfg.get("wikidich_domain") or DEFAULT_API_SETTINGS.get("wikidich_domain") or "https://wikicv.net/").strip()
        if not raw:
            raw = "https://koanchay.org/" if site_name == "koanchay" else "https://wikicv.net/"
        if "://" not in raw:
            raw = "https://" + raw
        parsed = urlparse(raw)
        scheme = parsed.scheme or "https"
        netloc = parsed.netloc or parsed.path
        netloc = (netloc or "").strip().strip("/")
        if not netloc:
            netloc = "koanchay.org" if site_name == "koanchay" else "wikicv.net"
        return f"{scheme}://{netloc}"

    def _wd_get_base_url(self) -> str:
        return self._wd_get_configured_domain()

    def _wd_get_known_hosts_for_site(self, site: Optional[str] = None) -> set:
        site_name = (site or getattr(self, "wd_site", "wikidich") or "wikidich").strip().lower()
        hosts = set()
        if site_name == "koanchay":
            hosts.update({"koanchay.org", "www.koanchay.org", "koanchay.net", "www.koanchay.net"})
        else:
            hosts.update({"wikicv.net", "www.wikicv.net"})
        cfg_host = (urlparse(self._wd_get_configured_domain(site_name)).hostname or "").lower()
        if cfg_host:
            hosts.add(cfg_host)
            hosts.add(cfg_host.lstrip("www."))
            hosts.add("www." + cfg_host.lstrip("www."))
        return hosts

    def _wd_get_cookie_domains(self):
        site = getattr(self, "wd_site", "wikidich")
        cfg_host = (urlparse(self._wd_get_configured_domain(site)).hostname or "").lower()
        domains = []
        if cfg_host:
            domains.append(cfg_host)
            bare_host = cfg_host.lstrip("www.")
            if bare_host and bare_host != cfg_host:
                domains.append(bare_host)
        # unique giữ thứ tự
        out = []
        for d in domains:
            if d and d not in out:
                out.append(d)
        return out

    def _wd_normalize_url_for_site(self, url: str) -> str:
        """Đảm bảo URL phù hợp domain theo tab hiện tại (wikidich/koanchay)."""
        url = (url or "").strip()
        if not url:
            return ""
        try:
            base = self._wd_get_base_url()
            base_parts = urlparse(base)
            parts = urlparse(url)
            if parts.netloc and parts.netloc != base_parts.netloc:
                parts = parts._replace(scheme=base_parts.scheme or "https", netloc=base_parts.netloc)
                return parts.geturl()
        except Exception:
            return url
        return url

    def _wd_default_headers(self) -> dict:
        base_url = self._wd_get_base_url()
        base_host = (urlparse(base_url).hostname or "").lower()
        # Bắt đầu từ template mặc định
        headers = {
            "Accept": DEFAULT_API_SETTINGS['wiki_headers'].get("Accept"),
            "Accept-Language": DEFAULT_API_SETTINGS['wiki_headers'].get("Accept-Language"),
            "Cache-Control": "max-age=0",
            "Pragma": "no-cache",
            "Upgrade-Insecure-Requests": "1",
            "Sec-Fetch-Dest": "document",
            "Sec-Fetch-Mode": "navigate",
            "Sec-Fetch-Site": "none",
            "Sec-Fetch-User": "?1",
            "Referer": base_url + "/",
            "Priority": "u=0, i",
            "sec-ch-ua": '"Not:A-Brand";v="24", "Chromium";v="134"',
            "sec-ch-ua-mobile": "?0",
            "sec-ch-ua-platform": '"Windows"',
        }
        # Gộp headers bắt được từ trình duyệt tích hợp (ưu tiên)
        spy_headers = {}
        host_candidates = []
        if base_host:
            host_candidates.append(base_host)
            bare_host = base_host.lstrip("www.")
            if bare_host and bare_host != base_host:
                host_candidates.append(bare_host)
            if bare_host:
                host_candidates.append("www." + bare_host)
        for host in host_candidates:
            candidate = (self._browser_headers or {}).get(host, {})
            if isinstance(candidate, dict) and candidate:
                spy_headers = candidate
                break
        if spy_headers:
            for key, val in spy_headers.items():
                if not key or not val:
                    continue
                lower = key.lower()
                if lower in ("host", "origin", "content-length"):
                    continue
                headers[key] = val
                if lower == "user-agent":
                    self._browser_user_agent = val
        # UA ưu tiên browser -> default (bỏ qua UA trong config để tránh lẫn)
        ua = self._browser_user_agent or DEFAULT_API_SETTINGS['wiki_headers'].get("User-Agent")
        if ua:
            headers["User-Agent"] = ua
        # self.log(f"[Wikidich] Using UA: {headers.get('User-Agent', '')}")
        # Loại bỏ các key gây nghi ngờ
        for bad in ("X-Requested-With", "x-requested-with", "Connection", "connection"):
            headers.pop(bad, None)
        # Clean None values
        headers = {k: v for k, v in headers.items() if v}
        wiki_headers = self.api_settings.get('wiki_headers') if isinstance(self.api_settings, dict) else {}
        if isinstance(wiki_headers, dict):
            for k, v in wiki_headers.items():
                if not v:
                    continue
                lower = k.lower()
                if lower in ("x-requested-with", "connection", "user-agent"):
                    continue
                if k not in headers:
                    headers[k] = v
        return headers

    def _wd_build_wiki_session(self, include_user=True):
        proxies = self._get_proxy_for_request('fetch_titles')
        cookies = load_browser_cookie_jar(
            self._wd_get_cookie_domains(),
            cookie_db_path=self._wd_get_cookie_db_path()
        )
        if not cookies:
            return None, None, proxies
        session = wikidich_ext.build_session_with_cookies(cookies, proxies=proxies)
        # Dedupe cookie trùng tên (ưu tiên domain của site hiện tại, giá trị không bị bọc ")
        # Xác định domain ưu tiên dựa trên site hiện tại
        preferred_domain = (urlparse(self._wd_get_base_url()).hostname or "").lower()
        try:
            cleaned = requests.cookies.RequestsCookieJar()
            keep: dict[str, requests.cookies.Cookie] = {}
            for c in session.cookies:
                name_lower = c.name.lower()
                cur = keep.get(name_lower)
                preferred = cur
                if cur is None:
                    preferred = c
                else:
                    cur_bad_quote = str(cur.value or "").startswith('"') and str(cur.value or "").endswith('"')
                    cand_bad_quote = str(c.value or "").startswith('"') and str(c.value or "").endswith('"')
                    # Ưu tiên domain phù hợp với site hiện tại
                    cur_good_domain = str(cur.domain or "").endswith(preferred_domain)
                    cand_good_domain = str(c.domain or "").endswith(preferred_domain)
                    if cand_good_domain and not cur_good_domain:
                        preferred = c
                    elif cur_good_domain == cand_good_domain:
                        if cur_bad_quote and not cand_bad_quote:
                            preferred = c
                        elif len(str(c.value or "")) > len(str(cur.value or "")):
                            preferred = c
                keep[name_lower] = preferred
            for c in keep.values():
                cleaned.set(c.name, c.value, domain=c.domain, path=c.path)
            session.cookies = cleaned
        except Exception:
            pass
        wiki_headers = self.api_settings.get('wiki_headers') if isinstance(self.api_settings, dict) else {}
        merged_headers = self._wd_default_headers()
        if isinstance(wiki_headers, dict):
            for k, v in wiki_headers.items():
                if v and k not in merged_headers and k.lower() not in ("x-requested-with", "connection"):
                    merged_headers[k] = v
        session.headers.clear()
        session.headers.update(merged_headers)
        current_user = None
        if include_user:
            try:
                current_user = self.wikidich_data.get('username') or wikidich_ext.fetch_current_user(
                    session, base_url=self._wd_get_base_url(), proxies=proxies
                ) or ""
            except Exception:
                current_user = self.wikidich_data.get('username') or ""
        return session, current_user, proxies

    def _wd_log_request_headers(self, resp: requests.Response, label: str):
        try:
            req = resp.request
            hdrs = dict(req.headers or {})
            # avoid dumping cookies
            hdrs.pop("Cookie", None)
            hdrs.pop("cookie", None)
            # self.log(f"[Wikidich] {label} headers -> {hdrs}")
        except Exception:
            pass

    def _wd_block_text_edit(self, event):
        navigation_keys = {"Left", "Right", "Up", "Down", "Home", "End", "Next", "Prior"}
        if event.keysym in ("Tab", "ISO_Left_Tab"):
            try:
                (event.widget.tk_focusPrev() if event.keysym == "ISO_Left_Tab" or event.state & 0x1 else event.widget.tk_focusNext()).focus_set()
            except Exception:
                pass
            return "break"
        if event.keysym in navigation_keys or event.keysym.startswith("Shift") or event.keysym.startswith("Control"):
            return None
        if (event.state & 0x4) and event.keysym.lower() in ("c", "a"):
            return None
        return "break"

    def _wd_set_text_content(self, widget: tk.Text, content: str):
        widget.configure(state="normal")
        widget.delete("1.0", tk.END)
        widget.insert("1.0", content or "")
        widget.see("1.0")

    def _wd_sync_prompt(self, func):
        """Chạy hộp thoại trong thread UI và chờ kết quả."""
        result = {}
        event = threading.Event()

        def wrapper():
            try:
                result["value"] = func()
            finally:
                event.set()
        self.after(0, wrapper)
        event.wait()
        return result.get("value")

    def _wd_prompt_multiline_text(self, title: str, prompt: str, initial_text: str = "") -> Optional[str]:
        win = tk.Toplevel(self)
        self._apply_window_icon(win)
        win.title(title or "Nhập nội dung")
        win.geometry("760x360")
        win.minsize(620, 300)
        win.transient(self)
        win.grab_set()
        win.columnconfigure(0, weight=1)
        win.rowconfigure(1, weight=1)

        ttk.Label(win, text=prompt or "", justify="left", anchor="w").grid(row=0, column=0, sticky="ew", padx=10, pady=(10, 6))

        body = ttk.Frame(win)
        body.grid(row=1, column=0, sticky="nsew", padx=10, pady=(0, 10))
        body.columnconfigure(0, weight=1)
        body.rowconfigure(0, weight=1)

        text = scrolledtext.ScrolledText(body, wrap=tk.WORD, height=10)
        text.grid(row=0, column=0, sticky="nsew")
        if initial_text:
            text.insert("1.0", initial_text)
        text.focus_set()

        actions = ttk.Frame(win)
        actions.grid(row=2, column=0, sticky="e", padx=10, pady=(0, 10))

        result = {"value": None}

        def _ok():
            result["value"] = text.get("1.0", tk.END).strip()
            win.destroy()

        def _cancel():
            result["value"] = None
            win.destroy()

        ttk.Button(actions, text="OK", command=_ok).pack(side=tk.RIGHT)
        ttk.Button(actions, text="Cancel", command=_cancel).pack(side=tk.RIGHT, padx=(0, 6))
        win.protocol("WM_DELETE_WINDOW", _cancel)
        win.wait_window()
        return result.get("value")

    def _wd_update_user_label(self):
        if hasattr(self, "wd_user_label"):
            username = self.wikidich_data.get("username") or ""
            text = f"Tài khoản: {username}" if username else "Chưa kiểm tra đăng nhập"
            color = "#ec4899" if getattr(self, "wd_site", "wikidich") == "koanchay" else ""
            self.wd_user_label.config(text=text, foreground=color)

    def _wd_set_progress(self, message: str, current: int = 0, total: int = 0):
        target_site = getattr(self, "_wd_loading_site", None) or getattr(self, "wd_site", "wikidich")

        def _update():
            state = (getattr(self, "_wd_ui_state", {}) or {}).get(target_site, {})
            progress = state.get("wd_progress") or getattr(self, "wd_progress", None)
            label = state.get("wd_progress_label") or getattr(self, "wd_progress_label", None)
            frame = state.get("wd_progress_frame") or getattr(self, "wd_progress_frame", None)
            cancel_btn = state.get("wd_cancel_btn") or getattr(self, "wd_cancel_btn", None)
            if not progress or not label:
                return

            label.config(text=message)
            running_map = getattr(self, "_wd_progress_running_by_site", {})
            running = running_map.get(target_site, False)
            if total > 0:
                progress.config(mode="determinate", maximum=total, value=min(current, total))
                if running:
                    progress.stop()
                    running = False
            else:
                progress.config(mode="indeterminate", maximum=100, value=0)
                if not running:
                    progress.start(12)
                    running = True

            running_map[target_site] = running
            self._wd_progress_running_by_site = running_map
            if target_site == getattr(self, "wd_site", "wikidich"):
                self._wd_progress_running = running
            self._wd_update_progress_visibility_for_site(target_site, message, frame, cancel_btn)
        self.after(0, _update)

    def _wd_update_progress_visibility(self, message: str):
        frame = getattr(self, "wd_progress_frame", None)
        cancel_btn = getattr(self, "wd_cancel_btn", None)
        self._wd_update_progress_visibility_for_site(
            getattr(self, "wd_site", "wikidich"),
            message,
            frame,
            cancel_btn
        )

    def _wd_update_progress_visibility_for_site(self, site: str, message: str, frame=None, cancel_btn=None):
        if not frame:
            return
        visible_map = getattr(self, "_wd_progress_visible_by_site", {})
        visible = visible_map.get(site, False)
        loading_site = getattr(self, "_wd_loading_site", None)
        active = bool(
            (message and message.strip() and message != "Chờ thao tác...")
            or (self._wd_loading and loading_site == site)
        )
        if cancel_btn:
            cancel_btn_state = tk.NORMAL if active and self._wd_loading and loading_site == site else tk.DISABLED
            cancel_btn.config(state=cancel_btn_state)
        if active and not visible:
            frame.grid()
            visible_map[site] = True
        elif not active and visible:
            frame.grid_remove()
            visible_map[site] = False
        self._wd_progress_visible_by_site = visible_map
        if site == getattr(self, "wd_site", "wikidich"):
            self._wd_progress_visible = visible_map.get(site, False)

    def _wd_request_cancel(self):
        if not self._wd_loading:
            return
        self._wd_cancel_requested = True
        self._wd_set_progress("Đang hủy tác vụ...", 0, 0)

    def _wd_mark_cancelled(self):
        self._wd_set_progress("Đã hủy", 0, 1)
        self.after(800, lambda: (not self._wd_loading) and self._wd_set_progress("Chờ thao tác...", 0, 1))

    def _wd_progress_callback(self, stage: str, current: int, total: int, message: str):
        if getattr(self, "_wd_cancel_requested", False):
            raise WikidichCancelled()
        self._wd_report_progress(stage, current, total, message)

    def _wd_ensure_not_cancelled(self):
        if getattr(self, "_wd_cancel_requested", False):
            raise WikidichCancelled()

    def _wd_report_progress(self, stage: str, current: int, total: int, message: str):
        self._wd_set_progress(message, current, total)
        try:
            # Ghi log tiến độ (giảm spam bằng cách chỉ log khi message thay đổi hoặc ở mốc 0/100)
            if not hasattr(self, "_wd_last_log_msg"):
                self._wd_last_log_msg = ""
            if message != self._wd_last_log_msg or current in (0, total):
                self.log(f"[Wikidich] {message}")
                self._wd_last_log_msg = message
        except Exception:
            pass

    def _wd_collect_advanced_filter_values(self):
        if not hasattr(self, "wd_flag_vars"):
            return
        # Thu thập giá trị lọc cơ bản trước khi lưu/apply
        self.wikidich_filters['search'] = self.wd_search_var.get().strip()
        self.wikidich_filters['summarySearch'] = self.wd_summary_var.get().strip()
        self.wikidich_filters['extraLinkSearch'] = getattr(self, "wd_extra_link_var", tk.StringVar(value="")).get().strip() if hasattr(self, "wd_extra_link_var") else ""
        self.wikidich_filters['volumeNameSearch'] = getattr(self, "wd_volume_name_var", tk.StringVar(value="")).get().strip() if hasattr(self, "wd_volume_name_var") else ""
        self.wikidich_filters['status'] = self.wd_status_var.get()
        self.wikidich_filters['flags'] = [flag for flag, var in self.wd_flag_vars.items() if var.get()]
        self.wikidich_filters['roles'] = [role for role, var in self.wd_role_vars.items() if var.get()]
        self.wikidich_filters['categories'] = self._wd_get_selected_categories()
        self.wikidich_filters['categoryMode'] = self._wd_get_category_mode()
        self.wikidich_filters['fromDate'] = self.wd_from_date_var.get().strip()
        self.wikidich_filters['toDate'] = self.wd_to_date_var.get().strip()
        self.wikidich_filters['sortBy'] = self._wd_get_sort_value()

    def _wd_get_sort_value(self):
        if not hasattr(self, "wd_sort_label_var"):
            return "recent"
        return self._wd_sort_label_to_value.get(self.wd_sort_label_var.get(), "recent")

    def _wd_set_sort_label_from_value(self, value):
        if not hasattr(self, "wd_sort_label_var"):
            return
        label = self._wd_sort_value_to_label.get(value, WD_SORT_OPTIONS[0][1])
        self.wd_sort_label_var.set(label)

    def _wd_sync_filter_controls_from_filters(self):
        if not hasattr(self, "wd_flag_vars"):
            return
        
        # NEW: Đọc filter từ Controller nếu có
        current_site = getattr(self, "wd_site", "wikidich")
        if hasattr(self, "_wd_controllers") and current_site in self._wd_controllers:
            filters = self._wd_controllers[current_site].state.filters
        else:
            filters = self.wikidich_filters
        
        if hasattr(self, "wd_search_var"):
            self.wd_search_var.set(filters.get('search', ''))
        if hasattr(self, "wd_status_var"):
            self.wd_status_var.set(filters.get('status', 'all'))
        if hasattr(self, "wd_summary_var"):
             self.wd_summary_var.set(filters.get('summarySearch', ''))
        for flag, var in self.wd_flag_vars.items():
            var.set(flag in filters.get('flags', []))
        for role, var in self.wd_role_vars.items():
            var.set(role in filters.get('roles', []))
        self.wd_from_date_var.set(filters.get('fromDate', ''))
        self.wd_to_date_var.set(filters.get('toDate', ''))
        if hasattr(self, "wd_extra_link_var"):
            self.wd_extra_link_var.set(filters.get('extraLinkSearch', ''))
        if hasattr(self, "wd_volume_name_var"):
            self.wd_volume_name_var.set(filters.get('volumeNameSearch', ''))
        if hasattr(self, "wd_category_mode_var"):
            mode = str(filters.get('categoryMode') or 'and').lower()
            self.wd_category_mode_var.set(mode if mode in ('and', 'or') else 'and')
        self._wd_select_categories(filters.get('categories', []))
        self._wd_set_sort_label_from_value(filters.get('sortBy', 'recent'))
        self._wd_toggle_advanced_section(show=self._wd_has_advanced_filters())
        self._wd_update_adv_status()
        self._wd_update_basic_status()

    def _wd_reset_filters(self):
        if not hasattr(self, "wd_flag_vars"):
            return
        for var in self.wd_flag_vars.values():
            var.set(False)
        for var in self.wd_role_vars.values():
            var.set(False)
        self._wd_select_categories([])
        if hasattr(self, "wd_category_mode_var"):
            self.wd_category_mode_var.set("and")
        self.wd_from_date_var.set("")
        self.wd_to_date_var.set("")
        if hasattr(self, "wd_extra_link_var"):
            self.wd_extra_link_var.set("")
        if hasattr(self, "wd_volume_name_var"):
            self.wd_volume_name_var.set("")
        self._wd_apply_filters()

    def _wd_apply_filters(self):
        if not hasattr(self, "wd_tree"):
            return
        self._wd_apply_not_found_flags()
        self._wd_collect_advanced_filter_values()
        self.wikidich_filters.setdefault('categories', [])
        self.wikidich_filters.setdefault('categoryMode', 'and')
        self.wikidich_filters.setdefault('roles', [])
        self.wikidich_filters.setdefault('flags', [])
        self.wikidich_filters.setdefault('fromDate', '')
        self.wikidich_filters.setdefault('toDate', '')
        self.wikidich_filters.setdefault('volumeNameSearch', '')
        self.wikidich_filters.update({
            'search': self.wd_search_var.get().strip(),
            'summarySearch': self.wd_summary_var.get().strip(),
            'extraLinkSearch': getattr(self, "wd_extra_link_var", tk.StringVar(value="")).get().strip() if hasattr(self, "wd_extra_link_var") else "",
            'volumeNameSearch': getattr(self, "wd_volume_name_var", tk.StringVar(value="")).get().strip() if hasattr(self, "wd_volume_name_var") else "",
            'categoryMode': self._wd_get_category_mode(),
            'status': self.wd_status_var.get(),
            'sortBy': self._wd_get_sort_value()
        })
        
        # NEW: Sync filters vào Controller để đảm bảo persistence
        current_site = getattr(self, "wd_site", "wikidich")
        if hasattr(self, "_wd_controllers") and current_site in self._wd_controllers:
            self._wd_controllers[current_site].state.filters = dict(self.wikidich_filters)
        
        filtered = wikidich_ext.filter_books(self.wikidich_data, self.wikidich_filters)
        self.wikidich_filtered = filtered
        self._wd_apply_not_found_flags()
        self._wd_update_adv_status()
        self._wd_update_basic_status()
        self._wd_refresh_tree(filtered)
        self._wd_update_foreign_mode_ui()

    def _wd_get_selected_categories(self):
        self._wd_update_pending_categories_from_visible()
        return list(getattr(self, "_wd_pending_categories", []))

    def _wd_get_category_mode(self):
        mode_var = getattr(self, "wd_category_mode_var", None)
        mode = mode_var.get().strip().lower() if mode_var else str(self.wikidich_filters.get("categoryMode") or "and").lower()
        return mode if mode in ("and", "or") else "and"

    def _wd_update_pending_categories_from_visible(self):
        listbox = getattr(self, "wd_category_listbox", None)
        visible_options = list(getattr(self, "_wd_category_options", []) or [])
        if not listbox or not visible_options:
            return
        pending = [cat for cat in getattr(self, "_wd_pending_categories", []) or [] if cat not in visible_options]
        seen = set(pending)
        for idx in listbox.curselection():
            if 0 <= idx < len(visible_options):
                cat = visible_options[idx]
                if cat not in seen:
                    pending.append(cat)
                    seen.add(cat)
        self._wd_pending_categories = pending
        self._wd_update_category_selection_preview()

    def _wd_select_categories(self, categories):
        pending = []
        seen = set()
        for cat in categories or []:
            if cat and cat not in seen:
                pending.append(cat)
                seen.add(cat)
        self._wd_pending_categories = pending
        listbox = getattr(self, "wd_category_listbox", None)
        if not listbox:
            return
        listbox.selection_clear(0, tk.END)
        if not getattr(self, "_wd_category_options", None):
            self._wd_update_category_selection_preview()
            return
        for idx, cat in enumerate(self._wd_category_options):
            if cat in self._wd_pending_categories:
                listbox.selection_set(idx)
        self._wd_update_category_selection_preview()

    def _wd_update_category_selection_preview(self):
        listbox = getattr(self, "wd_selected_category_listbox", None)
        if not listbox:
            return
        current = list(getattr(self, "_wd_pending_categories", []) or [])
        listbox.delete(0, tk.END)
        for cat in current:
            listbox.insert(tk.END, cat)

    def _wd_remove_selected_categories_from_preview(self):
        preview = getattr(self, "wd_selected_category_listbox", None)
        if not preview:
            return
        remove = set()
        current = list(getattr(self, "_wd_pending_categories", []) or [])
        for idx in preview.curselection():
            if 0 <= idx < len(current):
                remove.add(current[idx])
        if not remove:
            return
        self._wd_select_categories([cat for cat in current if cat not in remove])

    def _wd_clear_selected_categories(self):
        self._wd_select_categories([])

    def _wd_refresh_category_options(self):
        listbox = getattr(self, "wd_category_listbox", None)
        if not listbox:
            return
        self._wd_update_pending_categories_from_visible()
        all_categories = sorted({
            c
            for b in self.wikidich_data.get('books', {}).values()
            for c in list(b.get('collections') or []) + list(b.get('tags') or [])
            if c
        })
        self._wd_all_category_options = all_categories
        group_var = getattr(self, "wd_category_group_var", None)
        search_var = getattr(self, "wd_category_search_var", None)
        group = group_var.get().strip() if group_var else "Tất cả"
        keyword = search_var.get().strip().casefold() if search_var else ""
        categories = []
        for cat in all_categories:
            if group and group != "Tất cả" and self._wd_category_group_for_tag(cat) != group:
                continue
            if keyword and keyword not in str(cat).casefold():
                continue
            categories.append(cat)
        self._wd_category_options = categories
        listbox.delete(0, tk.END)
        for cat in categories:
            listbox.insert(tk.END, cat)
        self._wd_select_categories(getattr(self, "_wd_pending_categories", []) or self.wikidich_filters.get('categories', []))

    def _wd_category_group_for_tag(self, category):
        text = str(category or "").casefold()
        if not text:
            return "Khác"
        grouped_keywords = (
            (
                "Giới tính",
                (
                    "男", "女", "无cp", "無cp", "言情", "耽美", "百合", "女强", "男主", "女主",
                    "1v1", "多男", "多女", "đam mỹ", "bách hợp", "ngôn tình", "nam chủ",
                    "nữ chủ", "nữ cường", "không cp", "vo cp", "vô cp",
                ),
            ),
            (
                "Thời đại",
                (
                    "古代", "现代", "現代", "近代", "未来", "未來", "末世", "民国", "民國",
                    "年代", "历史", "歷史", "架空", "星际", "星際", "cổ đại", "hien dai",
                    "hiện đại", "mạt thế", "mat the", "dân quốc", "dan quoc", "lịch sử",
                ),
            ),
            (
                "Loại hình",
                (
                    "玄幻", "奇幻", "仙侠", "仙俠", "武侠", "武俠", "都市", "科幻", "游戏",
                    "遊戲", "竞技", "競技", "同人", "穿越", "重生", "快穿", "修真", "修仙",
                    "无限", "無限", "轻小说", "輕小說", "huyền huyễn", "huyen huyen",
                    "tiên hiệp", "tien hiep", "võ hiệp", "vo hiep", "đô thị", "do thi",
                    "khoa huyễn", "xuyên", "trọng sinh", "trong sinh", "đồng nhân",
                ),
            ),
            (
                "Tính chất",
                (
                    "爽", "虐", "甜", "宠", "寵", "轻松", "輕鬆", "搞笑", "悬疑", "懸疑",
                    "灵异", "靈異", "热血", "熱血", "无敌", "無敵", "系统", "系統",
                    "升级", "升級", "强强", "強強", "种田", "種田", "经营", "經營",
                    "日常", "sảng", "sang", "ngược", "nguoc", "ngọt", "ngot", "sủng",
                    "sung", "hài", "hai", "kinh dị", "kinh di", "hệ thống", "he thong",
                    "thăng cấp", "thang cap", "vô địch", "vo dich",
                ),
            ),
        )
        for label, keywords in grouped_keywords:
            if any(keyword in text for keyword in keywords):
                return label
        return "Khác"

    def _wd_open_date_picker(self, target_var, title):
        today = datetime.today()
        current_value = target_var.get().strip()
        try:
            current_dt = datetime.fromisoformat(current_value) if current_value else today
        except Exception:
            current_dt = today
        current_dt = min(current_dt, today)
        win = tk.Toplevel(self)
        self._apply_window_icon(win)
        win.title(title)
        frame = ttk.Frame(win, padding=12)
        frame.pack(fill="both", expand=True)
        ttk.Label(frame, text="Chọn ngày (không vượt quá hôm nay)").pack(anchor="w", pady=(0, 6))
        year_var = tk.IntVar(value=current_dt.year)
        month_var = tk.IntVar(value=current_dt.month)
        day_var = tk.IntVar(value=current_dt.day)

        spin_frame = ttk.Frame(frame)
        spin_frame.pack(pady=(0, 8))
        ttk.Label(spin_frame, text="Năm:").grid(row=0, column=0, padx=4)
        ttk.Spinbox(spin_frame, from_=2005, to=today.year, textvariable=year_var, width=6).grid(row=0, column=1)
        ttk.Label(spin_frame, text="Tháng:").grid(row=0, column=2, padx=4)
        ttk.Spinbox(spin_frame, from_=1, to=12, textvariable=month_var, width=4).grid(row=0, column=3)
        ttk.Label(spin_frame, text="Ngày:").grid(row=0, column=4, padx=4)
        ttk.Spinbox(spin_frame, from_=1, to=31, textvariable=day_var, width=4).grid(row=0, column=5)

        btn_frame = ttk.Frame(frame)
        btn_frame.pack(fill=tk.X)

        def _set_today():
            year_var.set(today.year)
            month_var.set(today.month)
            day_var.set(today.day)

        def _apply():
            try:
                selected = datetime(year_var.get(), month_var.get(), day_var.get())
            except ValueError:
                messagebox.showerror("Ngày không hợp lệ", "Vui lòng kiểm tra lại ngày/tháng/năm.", parent=win)
                return
            if selected > today:
                messagebox.showerror("Ngày không hợp lệ", "Không thể chọn ngày ở tương lai.", parent=win)
                return
            target_var.set(selected.strftime("%Y-%m-%d"))
            self._wd_update_adv_status()
            win.destroy()

        ttk.Button(btn_frame, text="Hôm nay", command=_set_today).pack(side=tk.LEFT)
        ttk.Button(btn_frame, text="Đồng ý", command=_apply).pack(side=tk.RIGHT)
        ttk.Button(btn_frame, text="Hủy", command=win.destroy).pack(side=tk.RIGHT, padx=(0, 8))

    def _wd_clear_date(self, target_var):
        target_var.set("")
        self._wd_update_adv_status()

    def _wd_apply_not_found_flags(self):
        """Gắn cờ deleted_404 cho dữ liệu đang có dựa trên wd_not_found."""
        try:
            ids = {b.get("id") for b in (self.wd_not_found or []) if b.get("id")}
            if ids and isinstance(self.wikidich_data.get("books"), dict):
                for bid, book in self.wikidich_data["books"].items():
                    if bid in ids:
                        book["deleted_404"] = True
            if ids and getattr(self, "wikidich_filtered", None):
                for obj in self.wikidich_filtered:
                    if obj.get("id") in ids:
                        obj["deleted_404"] = True
        except Exception:
            pass

    def _wd_clean_updated_text(self, raw: str) -> str:
        if not raw:
            return ""
        text = raw.strip()
        # Lấy phần ngày dạng dd-mm-yyyy hoặc yyyy-mm-dd
        m = re.search(r"(\d{1,2}[/-]\d{1,2}[/-]\d{2,4})", text)
        if not m:
            m = re.search(r"(\d{4}[/-]\d{1,2}[/-]\d{1,2})", text)
        if m:
            return m.group(1)
        return text

    def _wd_date_to_ts(self, text: str) -> int:
        if not text:
            return 0
        cleaned = text.replace(".", "/").replace("-", "/")
        parts = cleaned.split("/")
        try:
            if len(parts) >= 3:
                if len(parts[0]) == 4:
                    dt = datetime(int(parts[0]), int(parts[1]), int(parts[2]))
                else:
                    dt = datetime(int(parts[2]), int(parts[1]), int(parts[0]))
                return int(dt.timestamp() * 1000)
        except Exception:
            return 0
        return 0

    def _wd_get_high_new_style(self):
        cfg = getattr(self, "api_settings", {}) or {}
        try:
            high_thresh = int(cfg.get("wiki_high_new_threshold", 50))
        except Exception:
            high_thresh = 50
        high_thresh = max(1, high_thresh)
        high_color = (cfg.get("wiki_high_new_color") or "#dc2626").strip() or "#dc2626"
        if self._wd_highlight_color_conflict(high_color):
            high_color = "#dc2626"
        return high_thresh, high_color

    def _wd_get_row_color_map(self):
        _, high_color = self._wd_get_high_new_style()
        return {
            "not_found": "#ef4444",
            "server_lower": "#f97316",
            "high_new": high_color,
            "auto_marked_new": "#38bdf8",
            "has_new": "#16a34a",
            "origin_completed": "#7c3aed",
            "fanqie_changed": "#db2777",
        }

    def _wd_highlight_color_conflict(self, color: str):
        normalized = str(color or "").strip().lower()
        reserved = {
            "#ef4444": "truyện nghi bị xóa",
            "#f97316": "server nhỏ hơn local",
            "#38bdf8": "Auto Update có chương mới",
            "#16a34a": "có chương mới",
            "#7c3aed": "truyện gốc đã hoàn thành",
            "#db2777": "chương Fanqie đã thay đổi",
        }
        return reserved.get(normalized)

    def _wd_normalize_origin_status(self, raw_status):
        if raw_status is True:
            return "Hoàn thành", "completed"
        if raw_status is False:
            return "Còn tiếp", "ongoing"
        if isinstance(raw_status, (int, float)):
            if int(raw_status) == 2:
                return "Hoàn thành", "completed"
            if int(raw_status) in (0, 1):
                return "Còn tiếp", "ongoing"
        text = str(raw_status or "").strip()
        if not text:
            return "", ""
        lowered = text.lower()
        norm = wikidich_ext._normalize(text)
        if (
            norm in {"2", "true", "completed", "finished"}
            or any(token in text for token in ("完结", "完本", "已完结", "已完結"))
            or any(token in norm for token in ("hoan thanh", "ket thuc", "da hoan", "da xong", "full"))
        ):
            return "Hoàn thành", "completed"
        if (
            norm in {"pause", "paused", "hiatus"}
            or any(token in text for token in ("暂停", "暫停", "断更", "斷更"))
            or any(token in norm for token in ("tam ngung", "ngung cap nhat", "dung cap nhat", "drop", "dropped"))
        ):
            return "Tạm ngưng", "paused"
        if (
            norm in {"0", "1", "false", "ongoing"}
            or any(token in text for token in ("连载", "連載", "更新中", "未完结", "未完結", "连更"))
            or any(token in norm for token in ("con tiep", "dang cap nhat", "dang ra", "ongoing", "serial", "updating"))
        ):
            return "Còn tiếp", "ongoing"
        return text, norm or lowered

    def _wd_is_origin_completed(self, book: dict) -> bool:
        if not isinstance(book, dict):
            return False
        _, status_norm = self._wd_normalize_origin_status(
            book.get("origin_status_norm") or book.get("origin_status") or ""
        )
        return status_norm == "completed"

    def _wd_is_book_completed(self, book: dict) -> bool:
        if not isinstance(book, dict):
            return False
        for raw_status in (book.get("status_norm"), book.get("status")):
            _, status_norm = self._wd_normalize_origin_status(raw_status)
            if status_norm == "completed":
                return True
        return False

    def _wd_collect_texts(self, doc: BeautifulSoup, selectors):
        texts = []
        for selector in selectors or []:
            for node in doc.select(selector):
                text = node.get_text(" ", strip=True)
                if text:
                    texts.append(text)
        return texts

    def _wd_pick_origin_status_from_texts(self, values):
        for value in values or []:
            label, norm = self._wd_normalize_origin_status(value)
            if norm in ("completed", "ongoing", "paused"):
                return label, norm
        return "", ""

    def _wd_fetch_fanqie_origin_status(self, url: str, proxies=None, headers=None):
        book_id = None
        try:
            if hasattr(self, "_fanqie_extract_book_id"):
                book_id = self._fanqie_extract_book_id(url)
        except Exception:
            book_id = None
        if not book_id:
            match = re.search(r"/(?:page|book|reader)/(\d+)", url or "")
            if match:
                book_id = match.group(1)
        if not book_id:
            return None
        page_url = f"https://fanqienovel.com/page/{book_id}"
        merged_headers = dict(self._get_fanqie_headers()) if hasattr(self, "_get_fanqie_headers") else dict(DEFAULT_API_SETTINGS.get("fanqie_headers", {}))
        if isinstance(headers, dict):
            for key, value in headers.items():
                if value:
                    merged_headers[key] = value
        try:
            if hasattr(self, "_fanqie_request_with_retry"):
                resp = self._fanqie_request_with_retry(page_url, headers=merged_headers, proxies=proxies)
            else:
                resp = requests.get(page_url, headers=merged_headers, timeout=30, proxies=proxies)
            resp.raise_for_status()
            doc = BeautifulSoup(resp.text or "", "html.parser")
            texts = self._wd_collect_texts(
                doc,
                [".page-header-info .info-label-yellow", ".info-label-yellow", ".info-label"],
            )
            label, norm = self._wd_pick_origin_status_from_texts(texts)
            return {
                "origin_status": label,
                "origin_status_norm": norm,
                "origin_source": "Fanqie",
            }
        except Exception:
            return None

    def _wd_fetch_jjwxc_origin_status(self, url: str, proxies=None):
        novel_id = parse_qs(urlparse(url).query).get("novelid", [None])[0]
        if not novel_id:
            match = re.search(r"novelid=(\d+)", url or "", re.I)
            novel_id = match.group(1) if match else None
        if not novel_id:
            return None
        api_url = f"https://app.jjwxc.net/androidapi/novelbasicinfo?novelId={novel_id}"
        headers = {
            "User-Agent": "Mozilla/5.0 (Linux; Android 16; Pixel 9 Pro Build/TP1A.251005.002.B2; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/134.0.6998.109 Mobile Safari/537.36/JINJIANG-Android/381(Pixel9Pro;Scale/3.5;isHarmonyOS/false)",
            "Referer": "http://android.jjwxc.net?v=381",
        }
        try:
            resp = requests.get(api_url, headers=headers, timeout=30, proxies=proxies)
            resp.raise_for_status()
            data = resp.json() if resp.text else {}
            raw_status = (
                data.get("novelStep")
                or data.get("novelStatus")
                or data.get("isFinished")
                or data.get("novelComplete")
            )
            label, norm = self._wd_normalize_origin_status(raw_status)
            return {
                "origin_status": label,
                "origin_status_norm": norm,
                "origin_source": "JJWXC",
            }
        except Exception:
            return None

    def _wd_fetch_qidian_origin_status(self, url: str, proxies=None):
        match = re.search(r"/book/(\d+)", url or "")
        if not match:
            return None
        book_id = match.group(1)
        cookie_db_path = self._wd_get_cookie_db_path()
        cookie_jar = load_browser_cookie_jar(["qidian.com"], required_names=["_csrftoken"], cookie_db_path=cookie_db_path)
        if not cookie_jar:
            return None
        session = requests.Session()
        session.cookies = cookie_jar
        headers = {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Safari/537.36",
            "Referer": "https://www.qidian.com/",
        }
        try:
            resp = session.get(f"https://www.qidian.com/book/{book_id}/", headers=headers, timeout=40, proxies=proxies)
            resp.raise_for_status()
            if any(marker in (resp.text or "").lower() for marker in ("captcha", "tcaptcha", "安全验证", "验证码", "滑动验证")):
                return None
            doc = BeautifulSoup(resp.text or "", "html.parser")
            texts = []
            meta_status = doc.select_one('meta[property="og:novel:status"]')
            if meta_status:
                texts.append((meta_status.get("content") or "").strip())
            texts.extend(self._wd_collect_texts(
                doc,
                [".book-attribute span", ".book-attribute p", ".book-info-tag span", ".book-info-tag a"],
            ))
            label, norm = self._wd_pick_origin_status_from_texts(texts)
            return {
                "origin_status": label,
                "origin_status_norm": norm,
                "origin_source": "Qidian",
            }
        except Exception:
            return None

    def _wd_fetch_po18_origin_status(self, url: str, proxies=None):
        base_url = po18_ext.get_clean_url(url)
        if not base_url:
            return None
        cookie_db_path = self._wd_get_cookie_db_path()
        cookie_jar = load_browser_cookie_jar(["po18.tw", "members.po18.tw"], cookie_db_path=cookie_db_path)
        if not cookie_jar:
            return None
        session = requests.Session()
        session.cookies = cookie_jar
        session.headers.update({"User-Agent": "Mozilla/5.0"})
        try:
            resp = session.get(base_url, timeout=40, proxies=proxies)
            resp.raise_for_status()
            text = resp.text or ""
            if "會員登入" in text or "login.php" in text:
                return None
            doc = BeautifulSoup(text, "html.parser")
            texts = self._wd_collect_texts(doc, [".book_info .statu", ".book_info .status", ".statu", ".status"])
            label, norm = self._wd_pick_origin_status_from_texts(texts)
            return {
                "origin_status": label,
                "origin_status_norm": norm,
                "origin_source": "PO18",
            }
        except Exception:
            return None

    def _wd_fetch_ihuaben_origin_status(self, url: str, proxies=None):
        match = re.search(r"/book/(\d+)", url or "")
        if not match:
            return None
        book_id = match.group(1)
        headers = {
            "User-Agent": "Mozilla/5.0",
            "Referer": f"https://www.ihuaben.com/book/{book_id}.html",
        }
        try:
            resp = requests.get(f"https://www.ihuaben.com/book/{book_id}.html", headers=headers, timeout=30, proxies=proxies)
            resp.raise_for_status()
            doc = BeautifulSoup(resp.text or "", "html.parser")
            texts = self._wd_collect_texts(
                doc,
                [".simpleinfo label", ".infodetail .simpleinfo label", ".simpleinfo .text-muted"],
            )
            label, norm = self._wd_pick_origin_status_from_texts(texts)
            return {
                "origin_status": label,
                "origin_status_norm": norm,
                "origin_source": "Ihuaben",
            }
        except Exception:
            return None

    def _wd_fetch_qimao_origin_status(self, url: str, proxies=None):
        book_id = None
        if hasattr(qimao_ext, "_extract_book_id"):
            try:
                book_id = qimao_ext._extract_book_id(url)
            except Exception:
                book_id = None
        if not book_id:
            match = re.search(r"/shuku/(\d+)", url or "")
            if match:
                book_id = match.group(1)
        if not book_id:
            return None
        headers = {"User-Agent": "Mozilla/5.0"}
        try:
            resp = requests.get(f"https://www.qimao.com/shuku/{book_id}/", headers=headers, timeout=30, proxies=proxies)
            resp.raise_for_status()
            doc = BeautifulSoup(resp.text or "", "html.parser")
            texts = self._wd_collect_texts(
                doc,
                [".book-information .tags-wrap .qm-tag", ".tags-wrap .qm-tag"],
            )
            label, norm = self._wd_pick_origin_status_from_texts(texts)
            return {
                "origin_status": label,
                "origin_status_norm": norm,
                "origin_source": "Qimao",
            }
        except Exception:
            return None

    def _wd_fetch_origin_status(self, book: dict, proxies=None, headers=None):
        if not isinstance(book, dict):
            return None
        source_handlers = [
            ("fanqienovel.com", self._wd_fetch_fanqie_origin_status),
            ("jjwxc.net", self._wd_fetch_jjwxc_origin_status),
            ("qidian.com", self._wd_fetch_qidian_origin_status),
            ("po18.tw", self._wd_fetch_po18_origin_status),
            ("ihuaben.com", self._wd_fetch_ihuaben_origin_status),
            ("qimao.com", self._wd_fetch_qimao_origin_status),
        ]
        handler_map = dict(source_handlers)
        for domain, url in self._wd_iter_supported_extra_links(book, [item[0] for item in source_handlers]):
            handler = handler_map.get(domain)
            if not handler:
                continue
            try:
                if domain == "fanqienovel.com":
                    result = handler(url, proxies=proxies, headers=headers)
                else:
                    result = handler(url, proxies=proxies)
                if result:
                    return result
            except Exception:
                continue
        return None

    def _wd_apply_origin_status_info(self, book: dict, info: dict):
        if not isinstance(book, dict) or not isinstance(info, dict):
            return False
        changed = False
        for key in ("origin_status", "origin_status_norm", "origin_source"):
            if key not in info:
                continue
            new_value = info.get(key) or ""
            if (book.get(key) or "") != new_value:
                book[key] = new_value
                changed = True
        book["origin_status_checked_at"] = datetime.utcnow().isoformat()
        return changed

    def _wd_get_book_row_tag(self, book: dict, new_map=None, marked_ids=None, not_found_ids=None, high_thresh=None):
        if not isinstance(book, dict):
            return ""
        book_id = book.get("id")
        if book_id and not book.get("deleted_404") and isinstance(not_found_ids, set) and book_id in not_found_ids:
            book["deleted_404"] = True
        if book.get("deleted_404"):
            return "not_found"
        if book.get("server_lower"):
            return "server_lower"
        if self._wd_book_has_changed_fanqie_chapters(book):
            return "fanqie_changed"
        if high_thresh is None:
            high_thresh, _ = self._wd_get_high_new_style()
        new_value = None
        if book_id and isinstance(new_map, dict):
            value = new_map.get(book_id)
            if isinstance(value, int) and value > 0:
                new_value = value
        origin_completed = self._wd_is_origin_completed(book) and not self._wd_is_book_completed(book)
        if new_value:
            if new_value >= high_thresh:
                return "high_new"
            if origin_completed:
                return "origin_completed"
            if book_id and isinstance(marked_ids, set) and book_id in marked_ids:
                return "auto_marked_new"
            return "has_new"
        if origin_completed:
            return "origin_completed"
        return ""

    def _wd_get_row_color_legend_entries(self, books=None):
        books = list(books if books is not None else (getattr(self, "wikidich_filtered", []) or []))
        marked_ids = self._wd_get_autoupdate_marked_ids()
        try:
            not_found_ids = {b.get("id") for b in (self.wd_not_found or []) if b.get("id")}
        except Exception:
            not_found_ids = set()
        high_thresh, high_color = self._wd_get_high_new_style()
        counts = {
            "not_found": 0,
            "server_lower": 0,
            "high_new": 0,
            "auto_marked_new": 0,
            "has_new": 0,
            "origin_completed": 0,
            "fanqie_changed": 0,
            "default": 0,
        }
        for book in books:
            tag = self._wd_get_book_row_tag(
                book,
                new_map=getattr(self, "wd_new_chapters", {}),
                marked_ids=marked_ids,
                not_found_ids=not_found_ids,
                high_thresh=high_thresh,
            )
            if tag:
                counts[tag] += 1
            else:
                counts["default"] += 1
        color_map = self._wd_get_row_color_map()
        return [
            {
                "tag": "not_found",
                "title": "Truyện nghi đã bị xóa / trả 404 trên site hiện tại",
                "detail": "Ưu tiên cao nhất. Dòng đỏ này báo truyện trên Wikidich/Koanchay có dấu hiệu không còn truy cập được.",
                "color": color_map["not_found"],
                "count": counts["not_found"],
            },
            {
                "tag": "server_lower",
                "title": "Server báo dữ liệu nhỏ hơn local",
                "detail": "Số chương hoặc ngày cập nhật trên site hiện tại nhỏ hơn dữ liệu local, nên app giữ local và tô màu cảnh báo.",
                "color": color_map["server_lower"],
                "count": counts["server_lower"],
            },
            {
                "tag": "fanqie_changed",
                "title": "Có chương Fanqie thay đổi số ký tự",
                "detail": "Ít nhất một chương Fanqie có số ký tự khác lần lấy trước. Các chương đó được đưa lên đầu bảng mục lục tiếng Trung và ghi 'Đã thay đổi'.",
                "color": color_map["fanqie_changed"],
                "count": counts["fanqie_changed"],
            },
            {
                "tag": "high_new",
                "title": f"Nhiều chương mới (New >= {high_thresh})",
                "detail": f"Màu này lấy trực tiếp từ Cài đặt request. Hiện ngưỡng là {high_thresh} chương mới.",
                "color": high_color,
                "count": counts["high_new"],
            },
            {
                "tag": "auto_marked_new",
                "title": "Đã đánh dấu Auto Update và đang có chương mới",
                "detail": "Chỉ hiện khi truyện đã được đánh dấu Auto Update và cột New hiện > 0 nhưng chưa chạm ngưỡng đỏ.",
                "color": color_map["auto_marked_new"],
                "count": counts["auto_marked_new"],
            },
            {
                "tag": "has_new",
                "title": "Có chương mới",
                "detail": "Truyện có chương mới theo nguồn gốc, nhưng chưa chạm ngưỡng highlight mạnh và chưa nằm trong Auto Update.",
                "color": color_map["has_new"],
                "count": counts["has_new"],
            },
            {
                "tag": "origin_completed",
                "title": "Truyện gốc đã hoàn thành, Wikidich chưa hoàn thành",
                "detail": "Dựa trên trạng thái của truyện gốc (Fanqie, Qidian, JJWXC, PO18, Ihuaben, Qimao...) quét ở lần Kiểm tra cập nhật gần nhất. Khi dòng trên Wikidich đã chuyển sang Hoàn thành, màu tím sẽ tự về màu thường nếu không có cảnh báo/update mạnh hơn.",
                "color": color_map["origin_completed"],
                "count": counts["origin_completed"],
            },
        ]

    def _wd_refresh_tree(self, books):
        self.wd_tree.delete(*self.wd_tree.get_children())
        self._wd_tree_index = {}
        new_map = getattr(self, "wd_new_chapters", {})
        marked_ids = self._wd_get_autoupdate_marked_ids()
        not_found_ids = set()

        high_thresh, high_color = self._wd_get_high_new_style()
        try:
            self.wd_tree.tag_configure("high_new", foreground=high_color)
            self.wd_tree.tag_configure("origin_completed", foreground=self._wd_get_row_color_map()["origin_completed"])
            self.wd_tree.tag_configure("fanqie_changed", foreground=self._wd_get_row_color_map()["fanqie_changed"])
        except Exception:
            pass

        try:
            not_found_ids = {b.get("id") for b in (self.wd_not_found or []) if b.get("id")}
        except Exception:
            not_found_ids = set()
        self._wd_apply_not_found_flags()
        for stt, book in enumerate(books, start=1):
            stats = book.get('stats', {}) or {}
            book_id = book.get('id')
            new_count = ""  # default empty
            if book_id and isinstance(new_map, dict):
                val = new_map.get(book_id)
                if isinstance(val, int) and val > 0:
                    new_count = str(val)
            tag_name = self._wd_get_book_row_tag(
                book,
                new_map=new_map,
                marked_ids=marked_ids,
                not_found_ids=not_found_ids,
                high_thresh=high_thresh,
            )
            tags = (tag_name,) if tag_name else ()
            # Build values dynamically based on visible columns
            visible_cols = getattr(self, '_wd_visible_columns', ['title', 'status', 'updated', 'chapters', 'new_chapters', 'views', 'rating', 'author'])
            row_values = []
            for col in visible_cols:
                if col == 'stt':
                    row_values.append(stt)
                elif col == 'title':
                    row_values.append(book.get('title', ''))
                elif col == 'status':
                    row_values.append(book.get('status', ''))
                elif col == 'updated':
                    row_values.append(book.get('updated_text', ''))
                elif col == 'chapters':
                    row_values.append(book.get('chapters') or "")
                elif col == 'new_chapters':
                    row_values.append(new_count)
                elif col == 'views':
                    row_values.append(stats.get('views') or "")
                elif col == 'rating':
                    row_values.append(stats.get('rating') or "")
                elif col == 'author':
                    row_values.append(book.get('author', ''))
                elif col == 'notes':
                    notes_val = self._wd_get_note_content(book_id).strip()
                    row_values.append(notes_val if notes_val else '<Trống>')
                else:
                    row_values.append("")
            item_id = self.wd_tree.insert(
                "",
                "end",
                tags=tags,
                values=tuple(row_values)
            )
            self._wd_tree_index[item_id] = book_id
        if books:
            first = self.wd_tree.get_children()[0]
            self.wd_tree.selection_set(first)
            self._wd_on_select()
        else:
            self._wd_set_text_content(self.wd_title_text, "Chưa có dữ liệu phù hợp")
            self._wd_set_text_content(self.wd_summary_text, "")
            self._wd_update_volume_names_panel(None)
            self._wd_update_fanqie_chapter_panel(None)
            self.wd_links_listbox.delete(0, tk.END)
            self.wd_current_links = []
            self.wd_info_vars['author'].set("")
            self.wd_info_vars['status'].set("")
            self.wd_info_vars['updated'].set("")
            self.wd_info_vars['chapters'].set("")
            self.wd_info_vars['collections'].set("")
            self.wd_info_vars['flags'].set("")
            self._wd_set_text_content(self.wd_collections_text, "")
            self._wd_set_text_content(self.wd_flags_text, "")
        if hasattr(self, "wd_count_var"):
            self.wd_count_var.set(f"Số truyện: {len(books)}")
        self._wd_update_auto_menu_state()
        # Thu gọn lọc cơ bản theo trạng thái hiện tại (mặc định đã thu gọn sau init)
        if getattr(self, "_wd_basic_collapsed", False):
            try:
                self._wd_toggle_basic_section(collapse=True)
            except Exception:
                pass

    def _wd_on_tree_configure_fit(self, _event=None):
        if not hasattr(self, "wd_tree"):
            return
        if self._wd_tree_fit_job is not None:
            try:
                self.after_cancel(self._wd_tree_fit_job)
            except Exception:
                pass
        self._wd_tree_fit_job = self.after(80, self._wd_fit_tree_columns)

    def _wd_fit_tree_columns(self):
        if not hasattr(self, "wd_tree"):
            return
        visible_cols = getattr(self, "_wd_visible_columns", None)
        if not visible_cols:
            return
        tree_width = self.wd_tree.winfo_width()
        if tree_width <= 1:
            return
        base_widths = {}
        total = 0
        for col in visible_cols:
            label, width, _ = WIKIDICH_COLUMNS_CONFIG.get(col, ("", 80, True))
            base_widths[col] = int(width)
            total += int(width)
        if total <= 0:
            return
        scale = tree_width / total
        widths = {}
        used = 0
        cols = list(visible_cols)
        for col in cols[:-1]:
            base = base_widths[col]
            width = max(int(base * scale), 1)
            widths[col] = width
            used += width
        if cols:
            last_col = cols[-1]
            width = max(tree_width - used, 1)
            widths[last_col] = width
        for col in cols:
            width = widths.get(col, base_widths.get(col, 80))
            self.wd_tree.column(col, width=width, minwidth=1, anchor="w")
    def _wd_select_tree_item(self, book_id: str):
        if not book_id or not hasattr(self, "wd_tree"):
            return
        for item_id, bid in getattr(self, "_wd_tree_index", {}).items():
            if bid == book_id:
                try:
                    self.wd_tree.selection_set(item_id)
                    self.wd_tree.see(item_id)
                except Exception:
                    pass
                break

    def _wd_handle_uploaded_chapters(self, book: dict, added: int):
        """Sau khi upload bổ sung: cập nhật số chương, ngày cập nhật và cột New."""
        if not added or added <= 0 or not book:
            return
        bid = book.get("id")
        if not bid:
            return
        try:
            current = int(book.get("chapters") or 0)
        except Exception:
            current = 0
        new_total = current + added
        today_text = datetime.now().strftime("%d-%m-%Y")
        try:
            book["chapters"] = new_total
            book["updated_text"] = today_text
        except Exception:
            pass
        if isinstance(self.wikidich_data, dict):
            books = self.wikidich_data.get("books") or {}
            if bid in books:
                books[bid]["chapters"] = new_total
                books[bid]["updated_text"] = today_text
        if getattr(self, "wd_selected_book", None) and self.wd_selected_book.get("id") == bid:
            self.wd_selected_book["chapters"] = new_total
            self.wd_selected_book["updated_text"] = today_text
            try:
                self.wd_info_vars["chapters"].set(str(new_total))
            except Exception:
                pass
            try:
                self.wd_info_vars["updated"].set(today_text)
            except Exception:
                pass
        if isinstance(self.wd_new_chapters, dict):
            cur_new = self.wd_new_chapters.get(bid)
            if isinstance(cur_new, int):
                new_diff = cur_new - added
                if new_diff > 0:
                    self.wd_new_chapters[bid] = new_diff
                else:
                    self.wd_new_chapters.pop(bid, None)
        self._wd_reduce_new_chapter_cache(str(bid), int(added or 0))
        try:
            self._wd_save_cache()
        except Exception:
            pass
        filtered = getattr(self, "wikidich_filtered", None)
        if filtered is not None:
            self._wd_refresh_tree(filtered)
        else:
            self._wd_apply_filters()
        self._wd_select_tree_item(bid)
        self._wd_update_update_button_state()

    def _wd_on_select(self, event=None):
        selection = self.wd_tree.selection()
        if not selection:
            # Không tự khóa các nút khi danh sách rỗng; chỉ xóa chi tiết hiển thị
            self._wd_show_detail(None)
            return
        item = selection[0]
        book_id = getattr(self, "_wd_tree_index", {}).get(item)
        book = self.wikidich_data.get('books', {}).get(book_id)
        self._wd_show_detail(book)


    def _wd_add_to_library(self):
        if not getattr(self, "wd_selected_book", None):
            return
        if hasattr(self, "_lib_prompt_add_to_folders"):
            self._lib_prompt_add_to_folders(self.wd_selected_book)
        elif hasattr(self, "_lib_add_book_from_data"):
            self._lib_add_book_from_data(self.wd_selected_book)

    def _wd_show_detail(self, book):
        self.wd_selected_book = book
        if not book:
            self._wd_set_text_content(self.wd_title_text, "Chưa chọn truyện")
            self._wd_set_text_content(self.wd_summary_text, "")
            self._wd_set_text_content(self.wd_collections_text, "")
            self._wd_set_text_content(self.wd_flags_text, "")
            self.wd_links_listbox.delete(0, tk.END)
            self.wd_current_links = []
            if hasattr(self, "wd_manage_links_btn"):
                self.wd_manage_links_btn.config(state=tk.DISABLED)
            self.wd_info_vars['author'].set("")
            self.wd_info_vars['status'].set("")
            self.wd_info_vars['updated'].set("")
            self.wd_info_vars['chapters'].set("")
            self.wd_info_vars['collections'].set("")
            self.wd_info_vars['flags'].set("")
            self._wd_update_volume_names_panel(None)
            self._wd_update_fanqie_chapter_panel(None)
            self._wd_update_update_button_state()
            self._wd_update_delete_button_state()
            if hasattr(self, "wd_add_lib_btn"):
                self.wd_add_lib_btn.config(state=tk.DISABLED)
            if hasattr(self, "wd_edit_book_btn"):
                self.wd_edit_book_btn.config(state=tk.DISABLED)
            btn = getattr(self, "wd_auto_update_btn", None)
            if btn:
                btn.config(state=tk.DISABLED)
                self._wd_set_flow_button_visible(btn, False)
            self._wd_update_link_ui(None)
            self._wd_update_manual_origin_ui(None)
            if not getattr(self, "_wd_foreign_ui_guard", False):
                self._wd_update_foreign_mode_ui()
            return

        self._wd_set_text_content(self.wd_title_text, book.get('title', ''))
        self.wd_info_vars['author'].set(book.get('author', ''))
        self.wd_info_vars['status'].set(book.get('status', ''))
        self.wd_info_vars['updated'].set(book.get('updated_text') or book.get('updated_iso', ''))
        chapters = book.get('chapters')
        self.wd_info_vars['chapters'].set(str(chapters) if chapters not in (None, "") else "")
        collections = book.get('collections') or book.get('tags') or []
        collections_text = ", ".join(collections)
        self.wd_info_vars['collections'].set(collections_text)
        flag_map = {
            "poster": "Người đăng",
            "managerOwner": "Đồng quản lý - chủ",
            "managerGuest": "Đồng quản lý - khách",
            "editorOwner": "Biên tập - chủ",
            "editorGuest": "Biên tập - khách",
            "embedLink": "Nhúng link",
            "embedFile": "Nhúng file"
        }
        if hasattr(self, "wd_add_lib_btn"):
            self.wd_add_lib_btn.config(state=tk.NORMAL)
        flag_labels = [flag_map.get(k, k) for k, v in (book.get('flags') or {}).items() if v]
        if book.get("deleted_404"):
            flag_labels.append("Cảnh báo: truyện có thể đã bị xóa (404)")
        flags_text = ", ".join(flag_labels)
        self.wd_info_vars['flags'].set(flags_text)
        self._wd_set_text_content(self.wd_collections_text, collections_text)
        self._wd_set_text_content(self.wd_flags_text, flags_text)
        self._wd_set_text_content(self.wd_summary_text, book.get('summary', ''))
        self._wd_update_volume_names_panel(book)
        self._wd_update_fanqie_chapter_panel(book)
        self.wd_links_listbox.delete(0, tk.END)
        self.wd_current_links = list(book.get('extra_links') or [])
        for index, link in enumerate(self.wd_current_links, start=1):
            label = link.get('label') or link.get('url')
            self.wd_links_listbox.insert(tk.END, f"{index}. {label}")
        if hasattr(self, "wd_manage_links_btn"):
            self.wd_manage_links_btn.config(state=tk.NORMAL if book.get("id") else tk.DISABLED)
        self._wd_display_cover(book.get('cover_url'))
        self._wd_update_update_button_state()
        self._wd_update_delete_button_state()
        if hasattr(self, "wd_edit_book_btn"):
            flags = book.get("flags") or {}
            editable = bool(flags.get("embedFile"))
            self.wd_edit_book_btn.config(state=tk.NORMAL if editable else tk.DISABLED)
        btn = getattr(self, "wd_auto_update_btn", None)
        if btn:
            has_fanqie = bool(self._wd_get_fanqie_link(book))
            has_linked_folder = bool(self._wd_get_linked_folder(book))
            if has_fanqie or has_linked_folder:
                self._wd_set_flow_button_visible(btn, True)
                btn.config(state=tk.NORMAL)
            else:
                btn.config(state=tk.DISABLED)
                self._wd_set_flow_button_visible(btn, False)
        self._wd_update_link_ui(book)
        self._wd_update_manual_origin_ui(book)
        if not getattr(self, "_wd_foreign_ui_guard", False):
            self._wd_update_foreign_mode_ui()

    def _wd_extract_volume_names_from_book(self, book: dict) -> list:
        if not isinstance(book, dict):
            return []
        names = []
        for raw in (book.get("volume_names") or []):
            name = str(raw or "").strip()
            if name and name not in names:
                names.append(name)
        return names

    def _wd_update_volume_names_panel(self, book: Optional[dict]):
        if not hasattr(self, "wd_volume_names_text"):
            return
        if not isinstance(book, dict):
            if hasattr(self, "wd_volume_names_var"):
                self.wd_volume_names_var.set("Chưa quét tên quyển.")
            self._wd_set_text_content(self.wd_volume_names_text, "")
            return
        names = self._wd_extract_volume_names_from_book(book)
        if names:
            if hasattr(self, "wd_volume_names_var"):
                self.wd_volume_names_var.set(f"Số quyển hiện có: {len(names)}")
            lines = [f"{idx}. {name}" for idx, name in enumerate(names, start=1)]
            self._wd_set_text_content(self.wd_volume_names_text, "\n".join(lines))
            return
        if hasattr(self, "wd_volume_names_var"):
            self.wd_volume_names_var.set("Chưa có dữ liệu tên quyển (bật quét khi Tải chi tiết).")
        self._wd_set_text_content(self.wd_volume_names_text, "")

    def _wd_update_fanqie_chapter_panel(self, book: Optional[dict]):
        tree = getattr(self, "wd_fanqie_chapter_tree", None)
        status_var = getattr(self, "wd_fanqie_chapter_status_var", None)
        if tree is None or status_var is None:
            return
        try:
            tree.delete(*tree.get_children())
        except Exception:
            return
        if not isinstance(book, dict):
            status_var.set("Chọn truyện có link Fanqie để xem cache mục lục.")
            return
        fanqie_url = self._wd_get_fanqie_link(book) or ""
        if not fanqie_url:
            status_var.set("Truyện này không có link Fanqie.")
            return
        entry = self._wd_get_fanqie_chapter_cache_entry(book)
        if not entry:
            status_var.set("Chưa có cache. Chạy Kiểm tra cập nhật hoặc Auto Update để lấy mục lục qua bridge.")
            return
        chapters = [dict(ch) for ch in (entry.get("chapters") or []) if isinstance(ch, dict)]
        chapters.sort(key=lambda ch: (0 if ch.get("changed") else 1, int(ch.get("num") or 0)))
        changed_count = sum(1 for ch in chapters if ch.get("changed"))
        checked_text = str(entry.get("checked_at") or "").replace("T", " ")[:19]
        summary = f"{len(chapters)} chương đã cache"
        if checked_text:
            summary += f" • lấy lúc {checked_text}"
        if changed_count:
            summary += f" • {changed_count} chương đã thay đổi được đưa lên đầu"
        status_var.set(summary)
        for chapter in chapters:
            changed = bool(chapter.get("changed"))
            try:
                character_count = max(0, int(chapter.get("character_count") or 0))
            except Exception:
                character_count = 0
            state_text = ""
            if changed:
                try:
                    previous_count = max(0, int(chapter.get("previous_character_count") or 0))
                except Exception:
                    previous_count = 0
                state_text = "Đã thay đổi"
                if previous_count:
                    state_text += f" ({previous_count:,} → {character_count:,})"
            tree.insert(
                "",
                "end",
                tags=("changed",) if changed else (),
                values=(
                    chapter.get("num") or "",
                    chapter.get("title") or "",
                    f"{character_count:,}" if character_count else "",
                    state_text,
                ),
            )

    def _wd_open_link(self, url: str):
        url = (url or "").strip()
        if not url:
            return
        mode = getattr(self, "wikidich_open_mode", "in_app") or "in_app"
        if mode == "external":
            webbrowser.open(url)
        else:
            self._open_in_app_browser(url)

    def _wd_open_extra_link(self, event=None):
        if not self.wd_current_links:
            return
        try:
            index = self.wd_links_listbox.curselection()[0]
        except IndexError:
            return
        link = self.wd_current_links[index]
        url = (link.get('url') if isinstance(link, dict) else link) or ""
        self._wd_open_link(url)

    def _wd_extra_link_key(self, link) -> str:
        helper = getattr(wikidich_ext, "_additional_link_key", None)
        if callable(helper):
            return helper(link)
        raw = link.get("url") if isinstance(link, dict) else link
        return str(raw or "").strip().rstrip("/").lower()

    def _wd_is_local_extra_link(self, link) -> bool:
        helper = getattr(wikidich_ext, "_is_local_additional_link", None)
        if callable(helper):
            return bool(helper(link))
        if not isinstance(link, dict):
            return False
        return bool(
            str(link.get("source") or "").strip().lower() == "local"
            or link.get("local_only") is True
            or self._wd_is_manual_origin_link(link)
        )

    def _wd_commit_extra_links(self, book: dict, links: list, *, selected_index: Optional[int] = None):
        if not isinstance(book, dict):
            return
        bid = str(book.get("id") or "").strip()
        if not bid:
            return
        normalized = []
        seen = set()
        for raw in links or []:
            item = dict(raw) if isinstance(raw, dict) else {"label": str(raw or ""), "url": str(raw or "")}
            key = self._wd_extra_link_key(item)
            if not key or key in seen:
                continue
            seen.add(key)
            normalized.append(item)

        books = self.wikidich_data.get("books", {}) if isinstance(self.wikidich_data, dict) else {}
        target = books.get(bid) if isinstance(books, dict) else None
        if not isinstance(target, dict):
            target = book
        target["extra_links"] = list(normalized)
        book["extra_links"] = list(normalized)
        if isinstance(books, dict):
            books[bid] = target
        selected = getattr(self, "wd_selected_book", None)
        if isinstance(selected, dict) and str(selected.get("id") or "") == bid:
            selected["extra_links"] = list(normalized)
            self.wd_current_links = list(normalized)
            self.wd_links_listbox.delete(0, tk.END)
            for index, item in enumerate(normalized, start=1):
                label = item.get("label") or item.get("url") or ""
                self.wd_links_listbox.insert(tk.END, f"{index}. {label}")
            self._wd_update_manual_origin_ui(selected)
        self._wd_save_cache()
        self._wd_refresh_extra_links_manager(selected_index=selected_index)

    def _wd_extra_links_manager_alive(self) -> bool:
        try:
            return bool(self._wd_extra_links_win) and bool(self._wd_extra_links_win.winfo_exists())
        except Exception:
            return False

    def _wd_open_extra_links_manager(self):
        book = getattr(self, "wd_selected_book", None)
        if not isinstance(book, dict) or not book.get("id"):
            messagebox.showinfo("Chưa chọn truyện", "Chọn một truyện trước.", parent=self)
            return
        if self._wd_extra_links_manager_alive():
            self._wd_extra_links_book_id = str(book.get("id"))
            self._wd_refresh_extra_links_manager()
            self._wd_extra_links_win.lift()
            return

        win = tk.Toplevel(self)
        self._apply_window_icon(win)
        win.title("Quản lý link bổ sung")
        win.geometry("900x430")
        self._wd_extra_links_win = win
        self._wd_extra_links_book_id = str(book.get("id"))
        container = ttk.Frame(win, padding=10)
        container.pack(fill="both", expand=True)
        container.columnconfigure(0, weight=1)
        container.rowconfigure(1, weight=1)
        ttk.Label(
            container,
            text="Thứ tự từ trên xuống dưới cũng là thứ tự ưu tiên. Link server chỉ được di chuyển; link thêm từ máy này có thể xóa.",
            wraplength=850,
            justify="left",
        ).grid(row=0, column=0, columnspan=2, sticky="w")
        tree = ttk.Treeview(
            container,
            columns=("order", "label", "url", "source"),
            show="headings",
            selectmode="browse",
        )
        tree.heading("order", text="#")
        tree.heading("label", text="Tên")
        tree.heading("url", text="URL")
        tree.heading("source", text="Nguồn")
        tree.column("order", width=45, anchor="center", stretch=False)
        tree.column("label", width=210, anchor="w")
        tree.column("url", width=510, anchor="w")
        tree.column("source", width=85, anchor="center", stretch=False)
        tree.grid(row=1, column=0, sticky="nsew", pady=(8, 0))
        scrollbar = ttk.Scrollbar(container, orient="vertical", command=tree.yview)
        tree.configure(yscrollcommand=scrollbar.set)
        scrollbar.grid(row=1, column=1, sticky="ns", pady=(8, 0))
        tree.bind("<Double-1>", lambda _event: self._wd_open_selected_extra_link())
        tree.bind("<<TreeviewSelect>>", self._wd_update_extra_link_manager_buttons)
        self._wd_extra_links_tree = tree

        buttons = ttk.Frame(container)
        buttons.grid(row=2, column=0, columnspan=2, sticky="ew", pady=(10, 0))
        ttk.Button(buttons, text="Thêm link local...", command=self._wd_add_local_extra_link).pack(side=tk.LEFT)
        self._wd_extra_link_delete_btn = ttk.Button(
            buttons, text="Xóa link local", command=self._wd_delete_selected_extra_link, state=tk.DISABLED
        )
        self._wd_extra_link_delete_btn.pack(side=tk.LEFT, padx=(6, 0))
        ttk.Button(buttons, text="↑ Lên", command=lambda: self._wd_move_selected_extra_link(-1)).pack(side=tk.LEFT, padx=(14, 0))
        ttk.Button(buttons, text="↓ Xuống", command=lambda: self._wd_move_selected_extra_link(1)).pack(side=tk.LEFT, padx=(6, 0))
        ttk.Button(buttons, text="Mở link", command=self._wd_open_selected_extra_link).pack(side=tk.LEFT, padx=(14, 0))
        ttk.Button(buttons, text="Đóng", command=win.destroy).pack(side=tk.RIGHT)
        self._wd_refresh_extra_links_manager()

    def _wd_extra_links_manager_book(self) -> Optional[dict]:
        bid = str(getattr(self, "_wd_extra_links_book_id", "") or "")
        books = self.wikidich_data.get("books", {}) if isinstance(self.wikidich_data, dict) else {}
        book = books.get(bid) if isinstance(books, dict) else None
        return book if isinstance(book, dict) else None

    def _wd_refresh_extra_links_manager(self, selected_index: Optional[int] = None):
        if not self._wd_extra_links_manager_alive():
            return
        tree = getattr(self, "_wd_extra_links_tree", None)
        book = self._wd_extra_links_manager_book()
        if tree is None or not book:
            return
        previous = tree.selection()
        if selected_index is None and previous:
            try:
                selected_index = int(str(previous[0]).rsplit("_", 1)[-1])
            except Exception:
                selected_index = None
        for iid in tree.get_children():
            tree.delete(iid)
        links = list(book.get("extra_links") or [])
        for index, link in enumerate(links):
            item = link if isinstance(link, dict) else {"label": str(link or ""), "url": str(link or "")}
            source = "Máy này" if self._wd_is_local_extra_link(item) else "Server"
            tree.insert(
                "",
                "end",
                iid=f"link_{index}",
                values=(index + 1, item.get("label") or item.get("url") or "", item.get("url") or "", source),
            )
        if links and selected_index is not None:
            selected_index = max(0, min(int(selected_index), len(links) - 1))
            iid = f"link_{selected_index}"
            tree.selection_set(iid)
            tree.focus(iid)
            tree.see(iid)
        title = str(book.get("title") or book.get("id") or "")
        self._wd_extra_links_win.title(f"Quản lý link bổ sung - {title}")
        self._wd_update_extra_link_manager_buttons()

    def _wd_selected_extra_link_index(self) -> Optional[int]:
        tree = getattr(self, "_wd_extra_links_tree", None)
        if tree is None:
            return None
        selected = tree.selection()
        if not selected:
            return None
        try:
            return int(str(selected[0]).rsplit("_", 1)[-1])
        except Exception:
            return None

    def _wd_update_extra_link_manager_buttons(self, _event=None):
        button = getattr(self, "_wd_extra_link_delete_btn", None)
        book = self._wd_extra_links_manager_book()
        index = self._wd_selected_extra_link_index()
        can_delete = False
        if button is not None and book is not None and index is not None:
            links = list(book.get("extra_links") or [])
            can_delete = 0 <= index < len(links) and self._wd_is_local_extra_link(links[index])
        if button is not None:
            button.config(state=tk.NORMAL if can_delete else tk.DISABLED)

    def _wd_add_local_extra_link(self):
        book = self._wd_extra_links_manager_book()
        if not book:
            return
        raw_url = simpledialog.askstring(
            "Thêm link local",
            "Nhập URL http/https. Link này chỉ được lưu trên máy hiện tại:",
            parent=self._wd_extra_links_win,
        )
        if raw_url is None:
            return
        url = self._wd_normalize_external_url(raw_url)
        if not url:
            messagebox.showerror("URL không hợp lệ", "Vui lòng nhập URL http/https hợp lệ.", parent=self._wd_extra_links_win)
            return
        links = list(book.get("extra_links") or [])
        key = self._wd_extra_link_key(url)
        if any(self._wd_extra_link_key(item) == key for item in links):
            messagebox.showinfo("Link đã tồn tại", "URL này đã có trong danh sách.", parent=self._wd_extra_links_win)
            return
        default_label = urlparse(url).netloc or "Link local"
        label = simpledialog.askstring(
            "Tên link",
            "Nhập tên hiển thị:",
            initialvalue=default_label,
            parent=self._wd_extra_links_win,
        )
        if label is None:
            return
        links.append({
            "label": label.strip() or default_label,
            "url": url,
            "source": "local",
            "local_only": True,
        })
        self._wd_commit_extra_links(book, links, selected_index=len(links) - 1)
        self.log(f"[Wikidich] Đã thêm link local cho '{book.get('title', book.get('id'))}': {url}")

    def _wd_delete_selected_extra_link(self):
        book = self._wd_extra_links_manager_book()
        index = self._wd_selected_extra_link_index()
        if not book or index is None:
            return
        links = list(book.get("extra_links") or [])
        if index < 0 or index >= len(links):
            return
        link = links[index]
        if not self._wd_is_local_extra_link(link):
            messagebox.showinfo(
                "Link từ server",
                "Link này có trên server nên không thể xóa tại đây. Bạn vẫn có thể đổi thứ tự ưu tiên.",
                parent=self._wd_extra_links_win,
            )
            return
        label = (link.get("label") or link.get("url") or "link này") if isinstance(link, dict) else str(link)
        if not messagebox.askyesno("Xóa link local", f"Xóa '{label}' khỏi máy này?", parent=self._wd_extra_links_win):
            return
        removed = links.pop(index)
        self._wd_commit_extra_links(book, links, selected_index=min(index, len(links) - 1) if links else None)
        self.log(f"[Wikidich] Đã xóa link local: {self._wd_extra_link_key(removed)}")

    def _wd_move_selected_extra_link(self, direction: int):
        book = self._wd_extra_links_manager_book()
        index = self._wd_selected_extra_link_index()
        if not book or index is None:
            return
        links = list(book.get("extra_links") or [])
        target = index + (-1 if direction < 0 else 1)
        if index < 0 or index >= len(links) or target < 0 or target >= len(links):
            return
        links[index], links[target] = links[target], links[index]
        self._wd_commit_extra_links(book, links, selected_index=target)

    def _wd_open_selected_extra_link(self):
        book = self._wd_extra_links_manager_book()
        index = self._wd_selected_extra_link_index()
        if not book or index is None:
            return
        links = list(book.get("extra_links") or [])
        if 0 <= index < len(links):
            link = links[index]
            self._wd_open_link((link.get("url") if isinstance(link, dict) else link) or "")

    def _wd_is_manual_origin_link(self, link) -> bool:
        if not isinstance(link, dict):
            return False
        if link.get("manual_origin") is True:
            return True
        kind = str(link.get("kind") or link.get("type") or "").strip().lower()
        if kind in ("manual_origin", "origin_manual"):
            return True
        label = str(link.get("label") or "").strip().lower()
        return ("web gốc" in label and "thủ công" in label) or ("web goc" in label and "thu cong" in label)

    def _wd_get_manual_origin_url(self, book: Optional[dict] = None) -> str:
        book = book or getattr(self, "wd_selected_book", None)
        if not isinstance(book, dict):
            return ""
        links = list(book.get("extra_links") or [])
        for link in links:
            if self._wd_is_manual_origin_link(link):
                url = str((link or {}).get("url") or "").strip()
                if url:
                    return url
        return ""

    def _wd_normalize_external_url(self, raw: str) -> str:
        url = (raw or "").strip()
        if not url:
            return ""
        if "://" not in url:
            url = "https://" + url
        parsed = urlparse(url)
        scheme = (parsed.scheme or "").lower()
        if scheme not in ("http", "https"):
            return ""
        if not parsed.netloc:
            return ""
        return parsed.geturl()

    def _wd_update_manual_origin_ui(self, book: Optional[dict] = None):
        current = book or getattr(self, "wd_selected_book", None)
        origin_url = self._wd_get_manual_origin_url(current)
        allow_edit = bool(current and current.get("id"))
        if hasattr(self, "wd_manual_origin_var"):
            self.wd_manual_origin_var.set(origin_url)
        if hasattr(self, "wd_manual_origin_btn"):
            self.wd_manual_origin_btn.config(state=tk.NORMAL if allow_edit else tk.DISABLED)
        if hasattr(self, "wd_manual_origin_clear_btn"):
            self.wd_manual_origin_clear_btn.config(state=tk.NORMAL if allow_edit and origin_url else tk.DISABLED)

    def _wd_apply_manual_origin_link(self, book: dict, origin_url: str):
        if not isinstance(book, dict):
            return
        bid = str(book.get("id") or "").strip()
        if not bid:
            return
        books = self.wikidich_data.get("books", {}) if isinstance(self.wikidich_data, dict) else {}
        target = books.get(bid) if isinstance(books, dict) else None
        if not isinstance(target, dict):
            target = book
        old_links = list(target.get("extra_links") or [])
        new_links = []
        seen = set()
        for item in old_links:
            if self._wd_is_manual_origin_link(item):
                continue
            url = ""
            if isinstance(item, dict):
                url = str(item.get("url") or "").strip()
            else:
                url = str(item or "").strip()
            key = url.lower()
            if key and key in seen:
                continue
            if key:
                seen.add(key)
            new_links.append(item)
        if origin_url:
            new_links.insert(0, {
                "label": "Web gốc (thủ công)",
                "url": origin_url,
                "kind": "manual_origin",
                "manual_origin": True,
                "source": "local",
                "local_only": True,
            })
        self._wd_commit_extra_links(target, new_links, selected_index=0 if origin_url else None)

    def _wd_set_manual_origin_link_from_ui(self):
        book = getattr(self, "wd_selected_book", None)
        if not book or not book.get("id"):
            messagebox.showinfo("Chưa chọn truyện", "Chọn một truyện trước.", parent=self)
            return
        current_url = self._wd_get_manual_origin_url(book)
        raw = simpledialog.askstring(
            "Web gốc thủ công",
            "Nhập link web gốc cho truyện này (http/https).\nĐể trống để xóa link web gốc đã nhập.",
            initialvalue=current_url,
            parent=self,
        )
        if raw is None:
            return
        raw = raw.strip()
        normalized = self._wd_normalize_external_url(raw) if raw else ""
        if raw and not normalized:
            messagebox.showerror("URL không hợp lệ", "Vui lòng nhập URL http/https hợp lệ.", parent=self)
            return
        self._wd_apply_manual_origin_link(book, normalized)
        if normalized:
            self.log(f"[Wikidich] Đã cập nhật web gốc thủ công cho '{book.get('title', book.get('id'))}': {normalized}")
        else:
            self.log(f"[Wikidich] Đã xóa web gốc thủ công cho '{book.get('title', book.get('id'))}'.")

    def _wd_clear_manual_origin_link_from_ui(self):
        book = getattr(self, "wd_selected_book", None)
        if not book or not book.get("id"):
            return
        if not self._wd_get_manual_origin_url(book):
            return
        if not messagebox.askyesno(
            "Xóa web gốc",
            "Bạn có chắc muốn xóa link web gốc thủ công của truyện này?",
            parent=self,
        ):
            return
        self._wd_apply_manual_origin_link(book, "")
        self.log(f"[Wikidich] Đã xóa web gốc thủ công cho '{book.get('title', book.get('id'))}'.")

    def _wd_open_book_in_browser(self):
        if not getattr(self, "wd_selected_book", None):
            return
        url = self.wd_selected_book.get('url')
        self._wd_open_link(url)

    def _wd_open_wiki_edit_uploader(self, prefill: Optional[dict] = None, book_override: Optional[dict] = None):
        book = book_override or getattr(self, "wd_selected_book", None)
        if not book or not book.get("id"):
            messagebox.showinfo("Chưa chọn truyện", "Chọn một truyện trước.", parent=self)
            return
        prefill = prefill or {}
        prefill_files = list(prefill.get("parsed_files") or [])
        prefill_desc = prefill.get("desc") or ""
        prefill_select_append = bool(prefill.get("select_append_volume"))
        prefill_raw_title_only = bool(prefill.get("raw_title_only"))
        preview_full = bool(prefill.get("full_preview"))
        prefill_source_label = prefill.get("source_label") or ""
        prefill_warns = list(prefill.get("warn_messages") or [])
        prefill_initial_dir = str(prefill.get("initial_dir") or "").strip()
        prefill_history_source = str(prefill.get("history_source") or "").strip() or "manual_edit"
        prefill_close_on_success = bool(prefill.get("close_on_success"))
        prefill_wiki_chapters_before = self._wd_int_or_none(prefill.get("wiki_chapters_before"))
        current_raw_title_only = {"value": prefill_raw_title_only}
        edit_page_url = self._wd_normalize_url_for_site(book.get("url", "")) + "/chinh-sua"
        win = tk.Toplevel(self)
        self._apply_window_icon(win)
        win.title("Upload nội dung (Wikidich)")
        win.geometry("680x520")
        win.columnconfigure(0, weight=1)
        win.rowconfigure(2, weight=1)
        win.rowconfigure(5, weight=1)
        status_var = tk.StringVar(value="Đang tải trang chỉnh sửa...")
        files_var = tk.StringVar(value="Chưa chọn file")
        volume_list = tk.Listbox(win, height=6)
        volume_list.grid(row=1, column=0, sticky="nsew", padx=10, pady=(10, 0))
        scrollbar = ttk.Scrollbar(win, orient="vertical", command=volume_list.yview)
        volume_list.configure(yscrollcommand=scrollbar.set)
        scrollbar.grid(row=1, column=1, sticky="ns", pady=(10, 0))
        ttk.Label(win, textvariable=status_var, anchor="w").grid(row=0, column=0, columnspan=2, sticky="ew", padx=10, pady=(10, 0))
        ttk.Label(win, text="Chọn volume (khóa vẫn upload được; ưu tiên quyển cuối cùng hoặc tạo mới trên web nếu cần).", anchor="w", justify="left").grid(row=4, column=0, columnspan=2, sticky="ew", padx=10, pady=(0, 6))
        upload_cfg = {**DEFAULT_UPLOAD_SETTINGS, **(self.wikidich_upload_settings or {})}
        desc_default = prefill_desc or upload_cfg.get("append_desc", DEFAULT_UPLOAD_SETTINGS["append_desc"])
        desc_var = tk.StringVar(value=desc_default)
        desc_frame = ttk.Frame(win)
        desc_frame.grid(row=6, column=0, columnspan=2, sticky="ew", padx=10, pady=(0, 6))
        desc_frame.columnconfigure(1, weight=1)
        ttk.Label(desc_frame, text="Mô tả file bổ sung:").grid(row=0, column=0, sticky="w")
        ttk.Entry(desc_frame, textvariable=desc_var).grid(row=0, column=1, sticky="ew", padx=(6, 0))
        btn_frame = ttk.Frame(win)
        btn_frame.grid(row=3, column=0, columnspan=2, sticky="ew", padx=10, pady=(10, 10))
        btn_frame.columnconfigure(0, weight=1)
        selected_files = []
        parsed_files = []
        parse_errors = []
        manual_upload_warning = {"value": None}
        upload_btn = ttk.Button(btn_frame, text="Tải lên", state=tk.DISABLED)
        pick_btn = ttk.Button(btn_frame, text="Chọn file .txt", state=tk.DISABLED)
        ttk.Label(win, textvariable=files_var, anchor="w", justify="left").grid(row=2, column=0, columnspan=2, sticky="ew", padx=10, pady=(10, 0))
        log_box = scrolledtext.ScrolledText(win, height=8, wrap=tk.WORD, state="disabled")
        log_box.grid(row=5, column=0, columnspan=2, sticky="nsew", padx=10, pady=(0, 10))
        log_box.tag_configure("warn", foreground="#d14343")
        log_box.tag_configure("error", foreground="#d14343")
        log_box.tag_configure("ok", foreground="#2563eb")
        volumes_data = []
        parse_settings = {
            "filename_regex": upload_cfg.get("filename_regex", DEFAULT_UPLOAD_SETTINGS["filename_regex"]),
            "content_regex": upload_cfg.get("content_regex", DEFAULT_UPLOAD_SETTINGS["content_regex"]),
            "template": upload_cfg.get("template", DEFAULT_UPLOAD_SETTINGS["template"]),
            "priority": upload_cfg.get("priority", DEFAULT_UPLOAD_SETTINGS["priority"]),
            "warn_kb": upload_cfg.get("warn_kb", DEFAULT_UPLOAD_SETTINGS["warn_kb"]),
            "sort_by_number": bool(upload_cfg.get("sort_by_number", DEFAULT_UPLOAD_SETTINGS["sort_by_number"])),
        }
        desc_template = {"value": desc_var.get()}
        desc_template_active = {"value": False}
        desc_update_lock = {"value": False}

        def _desc_has_tokens(text: str) -> bool:
            if not text:
                return False
            return any(token in text for token in ("{num-d}", "{num-c}", "{num-đầu}", "{num-cuối}"))

        desc_template_active["value"] = _desc_has_tokens(desc_template["value"])

        def _on_desc_change(*_args):
            if desc_update_lock["value"]:
                return
            text = desc_var.get()
            desc_template["value"] = text
            desc_template_active["value"] = _desc_has_tokens(text)

        desc_var.trace_add("write", _on_desc_change)

        def _set_status(text):
            status_var.set(text)

        def _enable_actions():
            try:
                selection = volume_list.curselection()
                selected = volumes_data[selection[0]] if selection else None
            except Exception:
                selected = None
            can_edit = bool(selected and selected.get("editable"))
            enough_files = len(parsed_files) >= 2
            pick_btn.config(state=tk.NORMAL if volumes_data and can_edit else tk.DISABLED)
            upload_btn.config(state=tk.NORMAL if parsed_files and not parse_errors and can_edit and enough_files else tk.DISABLED)

        def _log(msg, level="info"):
            prefix = {"error": "[Lỗi] ", "warn": "[Cảnh báo] ", "ok": "[OK] "}.get(level, "")
            log_box.config(state="normal")
            try:
                log_box.insert(tk.END, prefix + msg + "\n", level if level in ("warn", "error", "ok") else None)
            except Exception:
                log_box.insert(tk.END, prefix + msg + "\n")
            log_box.see(tk.END)
            log_box.config(state="disabled")

        def _log_parsed_preview(preview_all=False, use_raw_only=False):
            if not parsed_files:
                return
            tpl = parse_settings.get("template", "第{num}章 {title}")
            _log("Xem trước tên chương:", "ok")
            for item in parsed_files:
                raw_title = str(item.get("raw_title", "")).strip()
                if use_raw_only:
                    display = raw_title or f"{item['num']}"
                else:
                    display = tpl.replace("{num}", str(item["num"])).replace("{title}", raw_title)
                num_label = f"#{item['num']}"
                file_label = os.path.basename(item["path"])
                _log(f"- {num_label}: {display} (file: {file_label})")

        def _on_select_files():
            nonlocal selected_files, parsed_files, parse_errors
            paths = filedialog.askopenfilenames(
                parent=win,
                title="Chọn file chương (.txt)",
                initialdir=prefill_initial_dir or (self.folder_path.get() if hasattr(self, "folder_path") else "") or BASE_DIR,
                filetypes=[("Text files", "*.txt"), ("All files", "*.*")]
            )
            if not paths:
                return
            selected_files = sorted(paths, key=lambda p: os.path.basename(p).lower())
            preview = ", ".join(os.path.basename(p) for p in selected_files[:5])
            if len(selected_files) > 5:
                preview += f"... (+{len(selected_files)-5})"
            files_var.set(f"{len(selected_files)} file: {preview}")
            parsed_files = []
            parse_errors = []
            manual_upload_warning["value"] = None
            log_box.config(state="normal")
            log_box.delete("1.0", tk.END)
            log_box.config(state="disabled")
            current_raw_title_only["value"] = False
            _set_status("Đang phân tích file...")
            upload_btn.config(state=tk.DISABLED)
            def worker():
                nonlocal parsed_files, parse_errors
                parsed_files = []
                parse_errors = []
                try:
                    warn_kb = float(parse_settings.get("warn_kb", 4))
                except Exception:
                    warn_kb = 4.0
                warn_kb = max(0.0, warn_kb) * 1024
                priority = (parse_settings.get("priority", "filename") or "filename").lower()
                fn_regex = parse_settings.get("filename_regex", "")
                ct_regex = parse_settings.get("content_regex", "")
                pattern_fn = re.compile(fn_regex, re.IGNORECASE) if fn_regex else None
                pattern_ct = re.compile(ct_regex, re.IGNORECASE) if ct_regex else None

                def match(text, pattern):
                    if not text or not pattern:
                        return None
                    m = pattern.search(text)
                    if not m or not m.group(1):
                        return None
                    try:
                        num = int(m.group(1))
                    except Exception:
                        return None
                    title = m.group(2) or ""
                    return num, title

                files_info = []
                for p in selected_files:
                    try:
                        size = os.path.getsize(p)
                        files_info.append((p, size))
                    except Exception:
                        files_info.append((p, 0))

                for path, size in files_info:
                    name = os.path.basename(path)
                    base = os.path.splitext(name)[0]
                    first_line = ""
                    info = None
                    if priority == "filename":
                        info = match(base, pattern_fn)
                        if not info:
                            try:
                                with open(path, "r", encoding="utf-8", errors="ignore") as f:
                                    first_line = (f.readline() or "").strip()
                            except Exception:
                                first_line = ""
                            info = match(first_line, pattern_ct)
                    else:
                        try:
                            with open(path, "r", encoding="utf-8", errors="ignore") as f:
                                first_line = (f.readline() or "").strip()
                        except Exception:
                            first_line = ""
                        info = match(first_line, pattern_ct)
                        if not info:
                            info = match(base, pattern_fn)
                    if not info:
                        parse_errors.append(f"{name}: Không tìm thấy số chương (tên/dòng đầu).")
                        continue
                    num, raw_title = info
                    parsed_files.append({"path": path, "num": num, "raw_title": raw_title, "size": size})

                if parse_settings.get("sort_by_number", True):
                    parsed_files.sort(key=lambda x: x["num"])
                else:
                    parsed_files.sort(key=lambda x: os.path.basename(x["path"]).lower())
                nums = [p["num"] for p in parsed_files]
                missing = []
                if nums:
                    for i in range(nums[0], nums[-1] + 1):
                        if i not in nums:
                            missing.append(i)
                dupes = set([n for n in nums if nums.count(n) > 1])
                icon_warning = self._wd_scan_upload_files_for_icon_warning(parsed_files) if parsed_files else {"has_warning": False}
                manual_upload_warning["value"] = icon_warning if icon_warning.get("has_warning") else None

                def ui_update():
                    if warn_kb > 0:
                        small = [p for p in parsed_files if p["size"] and p["size"] < warn_kb]
                        if small:
                            _log(f"{len(small)} file < {warn_kb//1024}KB: " + ", ".join(os.path.basename(s['path']) for s in small), "warn")
                    for err in parse_errors:
                        _log(err, "error")
                    if dupes:
                        _log("Trùng chương: " + ", ".join(str(d) for d in sorted(dupes)), "error")
                        parse_errors.append("Có chương trùng")
                    if missing:
                        _log("Thiếu chương: " + ", ".join(str(m) for m in missing), "warn")
                    if icon_warning.get("has_warning"):
                        _log(icon_warning.get("message") or "Có file không phải UTF-8 hoặc có ký tự 4-byte.", "warn")
                    if parsed_files:
                        _log_parsed_preview(preview_all=True, use_raw_only=current_raw_title_only["value"])
                        _refresh_desc_preview()
                    _set_status(f"Đã phân tích {len(parsed_files)} file. {'Có lỗi' if parse_errors else 'Sẵn sàng upload'}.")
                    _enable_actions()
                self.after(0, ui_update)
            threading.Thread(target=worker, daemon=True).start()

        def _apply_prefill_files():
            nonlocal selected_files, parsed_files, parse_errors
            if not prefill_files:
                return
            parsed_files = sorted(prefill_files, key=lambda x: x.get("num", 0))
            parse_errors = []
            selected_files = [p.get("path") for p in parsed_files if p.get("path")]
            preview = ", ".join(os.path.basename(p) for p in selected_files[:5]) if selected_files else ""
            if selected_files and (len(selected_files) > 5 and not preview_full):
                preview += f"... (+{len(selected_files)-5})"
            suffix = f": {preview}" if preview else ""
            files_var.set(f"{len(selected_files)} file (auto){suffix}")
            log_box.config(state="normal")
            log_box.delete("1.0", tk.END)
            log_box.config(state="disabled")
            current_raw_title_only["value"] = True
            manual_upload_warning["value"] = self._wd_scan_upload_files_for_icon_warning(parsed_files) if parsed_files else None
            _log(prefill_source_label or "Đã thêm file tự động", "ok")
            for wmsg in prefill_warns:
                _log(wmsg, "warn")
            if manual_upload_warning["value"]:
                _log(manual_upload_warning["value"].get("message") or "Có file không phải UTF-8 hoặc có ký tự 4-byte.", "warn")
            # Hiển thị đầy đủ danh sách khi dữ liệu được thêm tự động
            _log_parsed_preview(preview_all=True, use_raw_only=current_raw_title_only["value"])
            _refresh_desc_preview()
            _set_status("Đã thêm file tự động, sẵn sàng upload.")
            _enable_actions()

        def _apply_append_desc_template(template: str) -> str:
            if not template:
                return template
            nums = []
            for item in parsed_files:
                try:
                    val = item.get("num")
                    if isinstance(val, int):
                        nums.append(val)
                        continue
                    if val is None:
                        continue
                    try:
                        nums.append(int(val))
                    except Exception:
                        m = re.search(r"\\d+", str(val))
                        if m:
                            nums.append(int(m.group(0)))
                except Exception:
                    continue
            if not nums:
                return template
            start_num = min(nums)
            end_num = max(nums)
            rendered = template
            rendered = rendered.replace("{num-d}", str(start_num)).replace("{num-đầu}", str(start_num))
            rendered = rendered.replace("{num-c}", str(end_num)).replace("{num-cuối}", str(end_num))
            return rendered

        def _refresh_desc_preview():
            if not desc_template_active["value"]:
                return
            rendered = _apply_append_desc_template(desc_template["value"])
            if rendered == desc_template["value"]:
                return
            desc_update_lock["value"] = True
            try:
                desc_var.set(rendered)
            finally:
                desc_update_lock["value"] = False

        def _do_upload():
            sel = volume_list.curselection()
            if not sel:
                messagebox.showinfo("Chưa chọn", "Chọn một volume có thể sửa.", parent=win)
                return
            idx = sel[0]
            vol = volumes_data[idx]
            if not vol.get("volume_id"):
                messagebox.showinfo("Thiếu Volume ID", "Không tìm thấy volume để upload trên trang chỉnh sửa.", parent=win)
                return
            if not vol.get("editable"):
                messagebox.showerror("Quyển bị khóa", "Chọn quyển có nhãn 'Bổ sung' trước khi tải.", parent=win)
                return
            append_mode = bool(vol.get("appendable"))
            if not parsed_files or len(parsed_files) < 2:
                messagebox.showinfo("Chưa đủ file", "Chọn ít nhất 2 file .txt trước khi tải.", parent=win)
                return
            book_id = vol.get("book_id")
            volume_id = vol.get("volume_id")
            if not book_id:
                messagebox.showerror("Thiếu Book ID", "Không tìm thấy bookId trên trang chỉnh sửa (có thể chưa đăng nhập hoặc trang lỗi).", parent=win)
                return
            sizes = []
            try:
                sizes = [os.path.getsize(p["path"]) for p in parsed_files if os.path.exists(p["path"])]
            except Exception:
                sizes = []
            if sizes:
                if len(sizes) == 1:
                    if sizes[0] > 5 * 1024 * 1024:
                        messagebox.showerror("File quá lớn", "File vượt quá 5MB, web sẽ từ chối.", parent=win)
                        return
                else:
                    too_big = [s for s in sizes if s > 100 * 1024]
                    if too_big:
                        messagebox.showerror("File quá lớn", "Có file vượt quá 100KB, web sẽ từ chối.", parent=win)
                        return
            _set_status("Đang upload...")
            upload_btn.config(state=tk.DISABLED)
            pick_btn.config(state=tk.DISABLED)
            # Log danh sách chương sẽ gửi
            try:
                tpl = parse_settings.get("template", "第{num}章 {title}")
                preview = [tpl.replace("{num}", str(i["num"])).replace("{title}", i["raw_title"].strip()) for i in parsed_files]
                _log(f"Gửi {len(parsed_files)} chương: " + "; ".join(preview[:10]) + ("..." if len(preview) > 10 else ""))
            except Exception:
                pass

            def worker():
                desc_text = desc_var.get().strip() or DEFAULT_UPLOAD_SETTINGS["append_desc"]
                desc_text = _apply_append_desc_template(desc_text)
                upload_res = self._wd_upload_parsed_files_to_volume(
                    book=book,
                    volume_info=vol,
                    parsed_files=parsed_files,
                    desc_text=desc_text,
                    raw_title_only=bool(current_raw_title_only["value"]),
                    template=parse_settings.get("template", "第{num}章 {title}"),
                    sort_by_number=bool(parse_settings.get("sort_by_number", True)),
                    edit_page_url=edit_page_url,
                    silent=False,
                )
                if upload_res.get("ok"):
                    count_added = int(upload_res.get("uploaded_count") or len(parsed_files))
                    warning_snapshot = dict(manual_upload_warning.get("value") or {})
                    parsed_snapshot = [dict(item) for item in parsed_files]
                    count_before = prefill_wiki_chapters_before
                    if count_before is None:
                        count_before = self._wd_int_or_none(book.get("chapters")) or 0

                    def _on_upload_success():
                        _set_status("Upload thành công")
                        _log("Upload thành công.", "ok")
                        self._wd_append_manual_upload_history(
                            book,
                            parsed_snapshot,
                            upload_res,
                            source=prefill_history_source,
                            warning_info=warning_snapshot,
                            wiki_chapters_before=count_before,
                        )
                        if warning_snapshot.get("has_warning"):
                            warning_message = warning_snapshot.get("message") or "Có file không phải UTF-8 hoặc có ký tự 4-byte."
                            messagebox.showwarning(
                                "Thành công (có cảnh báo)",
                                "Đã upload file lên Wikidich và ghi cảnh báo vào Lịch sử Auto Update.\n\n"
                                + warning_message,
                                parent=win,
                            )
                        else:
                            messagebox.showinfo("Thành công", "Đã upload file lên Wikidich.", parent=win)
                        self._wd_handle_uploaded_chapters(book, count_added)
                        _enable_actions()
                        if prefill_close_on_success and win.winfo_exists():
                            win.destroy()

                    self.after(0, _on_upload_success)
                else:
                    err_msg = upload_res.get("error_message") or "Upload thất bại."
                    self.after(0, lambda m=err_msg: (
                        _set_status("Upload thất bại"),
                        _log(m, "error"),
                        messagebox.showerror("Lỗi upload", m, parent=win),
                        _enable_actions(),
                    ))

            threading.Thread(target=worker, daemon=True).start()

        pick_btn.config(command=_on_select_files)
        upload_btn.config(command=_do_upload)
        pick_btn.grid(row=0, column=0, sticky="w")
        upload_btn.grid(row=0, column=1, sticky="e")

        def _populate(vols):
            volume_list.delete(0, tk.END)
            for v in vols:
                labels = []
                if v.get("appendable"):
                    labels.append("Bổ sung")
                if not v.get("editable"):
                    labels.append("Khóa")
                suffix = f" ({', '.join(labels)})" if labels else ""
                display = f"{v.get('name') or 'Không tên'}{suffix}"
                volume_list.insert(tk.END, display)
            if vols:
                preferred = None
                if prefill_select_append:
                    for idx, vol in enumerate(vols):
                        if vol.get("appendable"):
                            preferred = idx
                            break
                if preferred is None:
                    for idx in range(len(vols) - 1, -1, -1):
                        if vols[idx].get("appendable") or vols[idx].get("editable"):
                            preferred = idx
                            break
                last = preferred if preferred is not None else len(vols) - 1
                try:
                    volume_list.selection_set(last)
                    volume_list.see(last)
                except Exception:
                    pass
            _enable_actions()

        def _fetch():
            fetched = self._wd_fetch_upload_volumes(book, silent=True)
            if not fetched.get("ok"):
                msg = fetched.get("error_message") or "Không đọc được cookie Wikidich."
                self.after(0, lambda: (_set_status("Lỗi tải trang"), messagebox.showerror("Lỗi", msg, parent=win)))
                return
            self._wd_commit_volume_snapshot(book, fetched, save_cache=True, refresh_ui=True)
            vols = list(fetched.get("volumes") or [])
            self.after(0, lambda: (_set_status(f"Tải xong {len(vols)} volume"), volumes_data.extend(vols), _populate(vols), _apply_prefill_files()))

        volume_list.bind("<<ListboxSelect>>", lambda e: _enable_actions())
        threading.Thread(target=_fetch, daemon=True).start()

    def _wd_update_update_button_state(self):
        btn = getattr(self, "wd_update_button", None)
        if not btn:
            return
        if self._wd_is_foreign_works():
            btn.config(state=tk.DISABLED)
            self._wd_update_delete_button_state()
            return
        diff = 0
        selected = getattr(self, "wd_selected_book", None)
        if selected and isinstance(self.wd_new_chapters, dict):
            val = self.wd_new_chapters.get(selected.get('id'))
            if isinstance(val, int):
                diff = val
        btn_state = tk.NORMAL if diff and diff > 0 else tk.DISABLED
        btn.config(state=btn_state)
        self._wd_update_delete_button_state()

    def _wd_update_delete_button_state(self):
        btn = getattr(self, "wd_delete_button", None)
        if not btn:
            return
        enabled = bool(getattr(self, "wd_selected_book", None))
        btn.config(state=tk.NORMAL if enabled else tk.DISABLED)
        note_btn = getattr(self, "wd_note_button", None)
        if note_btn:
            note_btn.config(state=tk.NORMAL if enabled else tk.DISABLED)
        ch_btn = getattr(self, "wd_chapter_list_btn", None)
        if ch_btn:
            ch_btn.config(state=tk.NORMAL if enabled else tk.DISABLED)

    # --- Ghi chú Wikidich ---
    def _wd_normalize_notes(self, raw):
        if not isinstance(raw, dict):
            return {}
        out = {}
        for key, val in raw.items():
            if key is None:
                continue
            try:
                bid = str(key).strip()
            except Exception:
                continue
            if not bid:
                continue
            if isinstance(val, dict):
                content = val.get("content", "")
                title = val.get("title", "")
            else:
                content = str(val)
                title = ""
            out[bid] = {"content": str(content or ""), "title": str(title or "")}
        return out

    def _wd_get_note_entry(self, book_id):
        if book_id is None:
            return None
        bid = str(book_id).strip()
        if not bid:
            return None
        if not isinstance(self.wikidich_notes, dict):
            self.wikidich_notes = {}
        return self.wikidich_notes.get(bid)

    def _wd_get_note_content(self, book_id):
        entry = self._wd_get_note_entry(book_id)
        if isinstance(entry, dict):
            return entry.get("content", "")
        return ""

    def _wd_global_notes_alive(self):
        try:
            return bool(self._wd_global_notes_win) and bool(self._wd_global_notes_win.winfo_exists())
        except Exception:
            return False

    def _wd_set_note(self, book_id, content: str, title: str = ""):
        if book_id is None:
            return
        bid = str(book_id).strip()
        if not bid:
            return
        text = (content or "").strip()
        if not isinstance(self.wikidich_notes, dict):
            self.wikidich_notes = {}
        if not text:
            # Không lưu ghi chú rỗng
            if bid in self.wikidich_notes:
                self.wikidich_notes.pop(bid, None)
            self.save_config()
            self._wd_refresh_global_notes_view()
            return
        entry = self.wikidich_notes.get(bid, {})
        entry["content"] = text
        if title:
            entry["title"] = title
        self.wikidich_notes[bid] = entry
        self.save_config()
        self._wd_refresh_global_notes_view()

    def _wd_delete_note(self, book_id):
        if book_id is None:
            return
        bid = str(book_id).strip()
        if not bid:
            return
        if isinstance(self.wikidich_notes, dict) and bid in self.wikidich_notes:
            self.wikidich_notes.pop(bid, None)
            self.save_config()
            self._wd_refresh_global_notes_view()

    def _wd_open_note_editor(self, book_id, title="", initial_text="", scope="local"):
        bid = str(book_id).strip() if book_id is not None else ""
        if not bid:
            messagebox.showinfo("Chưa xác định", "Không lấy được ID truyện.", parent=self)
            return
        win = tk.Toplevel(self)
        self._apply_window_icon(win)
        win.title("Ghi chú" + (" - Toàn cục" if scope == "global" else ""))
        win.geometry("520x360")
        try:
            win.focus_force()
            win.lift()
        except Exception:
            pass

        container = ttk.Frame(win, padding=10)
        container.pack(fill="both", expand=True)
        container.columnconfigure(0, weight=1)
        container.rowconfigure(1, weight=1)

        header = ttk.Frame(container)
        header.grid(row=0, column=0, sticky="ew")
        ttk.Label(header, text=f"ID: {bid}").pack(anchor="w")
        if title:
            ttk.Label(header, text=f"Tiêu đề: {title}").pack(anchor="w", pady=(2, 0))
        ttk.Label(
            header,
            text="Bấm Lưu (hoặc Ctrl+S) để ghi ngay vào config; Đóng sẽ hỏi lưu nếu có thay đổi."
        ).pack(anchor="w", pady=(6, 0))

        text_frame = ttk.Frame(container, padding=(0, 8, 0, 0))
        text_frame.grid(row=1, column=0, sticky="nsew")
        txt = scrolledtext.ScrolledText(text_frame, wrap=tk.WORD)
        txt.pack(fill="both", expand=True)
        initial_value = (initial_text or "").strip()
        if initial_text:
            txt.insert("1.0", initial_text)

        btn_frame = ttk.Frame(container)
        btn_frame.grid(row=2, column=0, sticky="e", pady=(10, 0))

        def _save():
            content = txt.get("1.0", tk.END).strip()
            self._wd_set_note(bid, content, title=title)
            win.destroy()

        def _close():
            current = txt.get("1.0", tk.END).strip()
            if current != initial_value:
                resp = messagebox.askyesnocancel("Lưu ghi chú?", "Lưu ghi chú trước khi đóng?", parent=win)
                if resp is None:
                    return
                if resp:
                    _save()
                    return
            win.destroy()

        def _delete():
            if not self._wd_get_note_entry(bid):
                win.destroy()
                return
            if messagebox.askyesno("Xóa ghi chú", "Bạn có chắc muốn xóa ghi chú này?", parent=win):
                self._wd_delete_note(bid)
                win.destroy()

        ttk.Button(btn_frame, text="Lưu", command=_save).pack(side=tk.RIGHT)
        ttk.Button(btn_frame, text="Xóa", command=_delete).pack(side=tk.RIGHT, padx=(0, 8))
        ttk.Button(btn_frame, text="Đóng", command=_close).pack(side=tk.RIGHT, padx=(0, 8))
        win.protocol("WM_DELETE_WINDOW", _close)
        def _hotkey_save(event=None):
            _save()
            return "break"
        win.bind("<Control-s>", _hotkey_save)

    def _wd_open_local_note(self):
        book = getattr(self, "wd_selected_book", None)
        if not book or not book.get("id"):
            messagebox.showinfo("Chưa chọn truyện", "Vui lòng chọn một truyện trước.", parent=self)
            return
        book_id = book.get("id")
        title = book.get("title", "")
        current = self._wd_get_note_content(book_id)
        self._wd_open_note_editor(book_id, title=title, initial_text=current, scope="local")

    def _wd_open_global_notes(self):
        try:
            if self._wd_global_notes_win and tk.Toplevel.winfo_exists(self._wd_global_notes_win):
                self._wd_global_notes_win.lift()
                self._wd_refresh_global_notes_view()
                return
        except Exception:
            pass

        win = tk.Toplevel(self)
        self._apply_window_icon(win)
        win.title("Ghi chú Wikidich (toàn cục)")
        win.geometry("720x480")
        self._wd_global_notes_win = win

        def _close():
            self._wd_global_notes_win = None
            win.destroy()
        win.protocol("WM_DELETE_WINDOW", _close)

        container = ttk.Frame(win, padding=10)
        container.pack(fill="both", expand=True)
        container.columnconfigure(0, weight=1)
        container.rowconfigure(1, weight=1)

        info = ttk.Label(container, text="Danh sách chỉ hiện ghi chú có nội dung. Chọn một mục để xem/sửa/xóa.")
        info.grid(row=0, column=0, sticky="w", pady=(0, 8))

        tree = ttk.Treeview(container, columns=("id", "title", "content"), show="headings", selectmode="browse")
        tree.heading("id", text="ID truyện")
        tree.heading("title", text="Tiêu đề")
        tree.heading("content", text="Nội dung (rút gọn)")
        tree.column("id", width=120, anchor="w")
        tree.column("title", width=200, anchor="w")
        tree.column("content", width=320, anchor="w")
        tree.grid(row=1, column=0, sticky="nsew")
        tree.bind("<<TreeviewSelect>>", self._wd_on_global_note_select)
        tree.bind("<Double-1>", lambda e: self._wd_edit_global_note())
        self._wd_notes_tree = tree

        scrollbar = ttk.Scrollbar(container, orient="vertical", command=tree.yview)
        tree.configure(yscrollcommand=scrollbar.set)
        scrollbar.grid(row=1, column=1, sticky="ns")

        preview = scrolledtext.ScrolledText(container, height=6, wrap=tk.WORD, state="disabled")
        preview.grid(row=2, column=0, columnspan=2, sticky="nsew", pady=(10, 0))
        self._wd_notes_preview = preview

        btn_frame = ttk.Frame(container)
        btn_frame.grid(row=3, column=0, columnspan=2, sticky="e", pady=(10, 0))
        ttk.Button(btn_frame, text="Xem", command=self._wd_edit_global_note).pack(side=tk.RIGHT, padx=(6, 0))
        ttk.Button(btn_frame, text="Xóa", command=self._wd_delete_global_note).pack(side=tk.RIGHT, padx=(6, 0))
        ttk.Button(btn_frame, text="Đóng", command=_close).pack(side=tk.RIGHT)

        self._wd_refresh_global_notes_view()

    def _wd_open_row_color_info(self):
        try:
            if getattr(self, "_wd_color_info_win", None) and self._wd_color_info_win.winfo_exists():
                self._wd_color_info_win.lift()
                return
        except Exception:
            self._wd_color_info_win = None

        books = list(getattr(self, "wikidich_filtered", []) or [])
        entries = self._wd_get_row_color_legend_entries(books)
        total_rows = len(books)
        colored_rows = sum(int(item.get("count") or 0) for item in entries)
        plain_rows = max(0, total_rows - colored_rows)
        site_label = "Koanchay" if getattr(self, "wd_site", "wikidich") == "koanchay" else "Wikidich"

        win = tk.Toplevel(self)
        self._apply_window_icon(win)
        win.title(f"Thông tin màu hàng - {site_label}")
        win.geometry("760x520")
        win.minsize(620, 420)
        self._wd_color_info_win = win

        def _close():
            self._wd_color_info_win = None
            win.destroy()

        win.protocol("WM_DELETE_WINDOW", _close)

        container = ttk.Frame(win, padding=12)
        container.pack(fill="both", expand=True)
        container.columnconfigure(0, weight=1)
        container.rowconfigure(2, weight=1)

        ttk.Label(
            container,
            text=(
                f"Bảng dưới giải thích các màu dòng hiện có trên danh sách {site_label}. "
                "Một số màu lấy trực tiếp từ cài đặt hiện tại, nên thông tin ở đây luôn đọc theo cấu hình đang bật."
            ),
            wraplength=720,
            justify="left",
        ).grid(row=0, column=0, sticky="ew")

        summary_var = tk.StringVar(
            value=f"Tổng dòng đang hiển thị: {total_rows} | Có tô màu: {colored_rows} | Để mặc định: {plain_rows}"
        )
        ttk.Label(container, textvariable=summary_var, foreground="#6b7280").grid(row=1, column=0, sticky="w", pady=(6, 10))

        body = ttk.Frame(container)
        body.grid(row=2, column=0, sticky="nsew")
        body.columnconfigure(0, weight=1)
        body.rowconfigure(0, weight=1)

        canvas = tk.Canvas(body, highlightthickness=0, bd=0)
        scrollbar = ttk.Scrollbar(body, orient="vertical", command=canvas.yview)
        canvas.configure(yscrollcommand=scrollbar.set)
        canvas.grid(row=0, column=0, sticky="nsew")
        scrollbar.grid(row=0, column=1, sticky="ns")

        inner = ttk.Frame(canvas)
        inner.columnconfigure(1, weight=1)
        inner_window = canvas.create_window((0, 0), window=inner, anchor="nw")

        def _on_inner_configure(event):
            canvas.configure(scrollregion=canvas.bbox("all"))

        def _on_canvas_configure(event):
            canvas.itemconfigure(inner_window, width=event.width)

        inner.bind("<Configure>", _on_inner_configure)
        canvas.bind("<Configure>", _on_canvas_configure)

        for idx, item in enumerate(entries, start=1):
            row = ttk.Frame(inner, padding=(0, 6))
            row.grid(row=idx - 1, column=0, sticky="ew")
            row.columnconfigure(1, weight=1)

            swatch = tk.Canvas(row, width=26, height=16, highlightthickness=1, highlightbackground="#9ca3af")
            swatch.grid(row=0, column=0, rowspan=2, sticky="nw", padx=(0, 10), pady=(2, 0))
            swatch.create_rectangle(1, 1, 25, 15, fill=item["color"], outline=item["color"])

            title = f"{item['title']}  |  {item['count']} dòng"
            ttk.Label(row, text=title, font=("TkDefaultFont", 9, "bold")).grid(row=0, column=1, sticky="w")
            ttk.Label(
                row,
                text=f"{item['detail']}  (Màu hiện tại: {item['color']})",
                wraplength=650,
                justify="left",
            ).grid(row=1, column=1, sticky="ew", pady=(2, 0))

        footer = ttk.Label(
            container,
            text=(
                f"Dòng không tô màu hiện tại: {plain_rows}. "
                "Màu 'Truyện gốc đã hoàn thành' dựa trên lần Kiểm tra cập nhật gần nhất; nếu chưa kiểm tra lại, dữ liệu có thể là cache cũ."
            ),
            wraplength=720,
            justify="left",
            foreground="#6b7280",
        )
        footer.grid(row=3, column=0, sticky="ew", pady=(12, 0))

        btn_frame = ttk.Frame(container)
        btn_frame.grid(row=4, column=0, sticky="e", pady=(10, 0))
        ttk.Button(btn_frame, text="Đóng", command=_close).pack(side=tk.RIGHT)

    def _wd_on_global_note_select(self, event=None):
        if not self._wd_notes_tree or not self._wd_notes_preview or not self._wd_global_notes_alive():
            return
        sel = self._wd_notes_tree.selection()
        if not sel:
            content = ""
        else:
            item_id = sel[0]
            bid = self._wd_notes_tree.set(item_id, "id")
            entry = self._wd_get_note_entry(bid) or {}
            content = entry.get("content", "")
        self._wd_notes_preview.config(state="normal")
        self._wd_notes_preview.delete("1.0", tk.END)
        self._wd_notes_preview.insert("1.0", content)
        self._wd_notes_preview.config(state="disabled")

    def _wd_refresh_global_notes_view(self):
        tree = getattr(self, "_wd_notes_tree", None)
        if not tree or not self._wd_global_notes_alive():
            return
        try:
            for iid in tree.get_children():
                tree.delete(iid)
        except tk.TclError:
            return
        notes = self.wikidich_notes if isinstance(self.wikidich_notes, dict) else {}
        for bid, entry in notes.items():
            if not isinstance(entry, dict):
                continue
            content = (entry.get("content") or "").strip()
            if not content:
                continue
            title = entry.get("title") or ""
            short = content.replace("\n", " ")
            if len(short) > 120:
                short = short[:117] + "..."
            tree.insert("", "end", values=(bid, title, short))
        # Clear preview if không có selection
        self._wd_on_global_note_select()

    def _wd_edit_global_note(self):
        tree = getattr(self, "_wd_notes_tree", None)
        if not tree:
            return
        sel = tree.selection()
        if not sel:
            messagebox.showinfo("Chưa chọn", "Chọn một ghi chú để xem/sửa.", parent=self)
            return
        bid = tree.set(sel[0], "id")
        entry = self._wd_get_note_entry(bid) or {}
        self._wd_open_note_editor(bid, title=entry.get("title", ""), initial_text=entry.get("content", ""), scope="global")

    def _wd_delete_global_note(self):
        tree = getattr(self, "_wd_notes_tree", None)
        if not tree or not self._wd_global_notes_alive():
            return
        sel = tree.selection()
        if not sel:
            return
        bid = tree.set(sel[0], "id")
        parent = None
        try:
            if self._wd_global_notes_win and tk.Toplevel.winfo_exists(self._wd_global_notes_win):
                parent = self._wd_global_notes_win
        except Exception:
            parent = None
        if messagebox.askyesno("Xóa ghi chú", f"Xóa ghi chú cho ID {bid}?", parent=parent or self):
            self._wd_delete_note(bid)

    def _wd_open_folder_path(self, path: str, parent=None):
        if not path or not os.path.isdir(path):
            messagebox.showinfo("Không tìm thấy thư mục", "Thư mục không tồn tại.", parent=parent or self)
            return
        try:
            if sys.platform.startswith("win"):
                os.startfile(path)
            elif sys.platform.startswith("darwin"):
                subprocess.Popen(["open", path])
            else:
                subprocess.Popen(["xdg-open", path])
        except Exception as exc:
            messagebox.showerror("Mở thư mục", f"Lỗi: {exc}", parent=parent or self)

    # --- Liên kết toàn cục ---
    def _wd_global_links_alive(self):
        try:
            return bool(self._wd_global_links_win) and bool(self._wd_global_links_win.winfo_exists())
        except Exception:
            return False

    def _wd_open_global_links(self):
        if self._wd_is_foreign_works():
            messagebox.showinfo("Không hỗ trợ", "Liên kết tổng bị tắt khi dùng Works không chính chủ.", parent=self)
            return
        try:
            if self._wd_global_links_win and tk.Toplevel.winfo_exists(self._wd_global_links_win):
                self._wd_global_links_win.lift()
                self._wd_refresh_global_links_view()
                return
        except Exception:
            pass
        win = tk.Toplevel(self)
        self._apply_window_icon(win)
        win.title("Liên kết thư mục (toàn cục)")
        win.geometry("720x400")
        self._wd_global_links_win = win
        container = ttk.Frame(win, padding=10)
        container.pack(fill="both", expand=True)
        container.columnconfigure(0, weight=1)
        container.rowconfigure(1, weight=1)
        ttk.Label(container, text="Danh sách liên kết theo ID truyện. Chọn một mục để đổi thư mục hoặc xóa.").grid(row=0, column=0, sticky="w")
        tree = ttk.Treeview(container, columns=("id", "title", "path"), show="headings", selectmode="browse")
        tree.heading("id", text="ID")
        tree.heading("title", text="Tiêu đề")
        tree.heading("path", text="Thư mục")
        tree.column("id", width=160, anchor="w")
        tree.column("title", width=220, anchor="w")
        tree.column("path", width=320, anchor="w")
        tree.grid(row=1, column=0, sticky="nsew", pady=(8, 0))
        tree.bind("<<TreeviewSelect>>", self._wd_on_global_link_select)
        tree.bind("<Double-1>", lambda e: self._wd_edit_global_link())
        self._wd_link_tree = tree
        scrollbar = ttk.Scrollbar(container, orient="vertical", command=tree.yview)
        tree.configure(yscrollcommand=scrollbar.set)
        scrollbar.grid(row=1, column=1, sticky="ns", pady=(8, 0))
        btns = ttk.Frame(container)
        btns.grid(row=2, column=0, columnspan=2, sticky="e", pady=(10, 0))
        ttk.Button(btns, text="Chọn thư mục...", command=self._wd_edit_global_link).pack(side=tk.RIGHT)
        ttk.Button(btns, text="Mở thư mục", command=self._wd_open_link_folder).pack(side=tk.RIGHT, padx=(6, 0))
        ttk.Button(btns, text="Xóa liên kết", command=self._wd_delete_global_link).pack(side=tk.RIGHT, padx=(6, 0))
        ttk.Button(btns, text="Đóng", command=win.destroy).pack(side=tk.RIGHT, padx=(6, 0))
        self._wd_refresh_global_links_view()

    def _wd_refresh_global_links_view(self):
        tree = getattr(self, "_wd_link_tree", None)
        if not tree or not self._wd_global_links_alive():
            return
        for iid in tree.get_children():
            tree.delete(iid)
        links = self.wikidich_links if isinstance(self.wikidich_links, dict) else {}
        for bid, path in links.items():
            if not path:
                continue
            title = ""
            try:
                title = self.wikidich_data.get("books", {}).get(bid, {}).get("title", "")
            except Exception:
                title = ""
            tree.insert("", "end", values=(bid, title, path))

    def _wd_on_global_link_select(self, event=None):
        # placeholder for future highlight/preview if cần
        return

    def _wd_edit_global_link(self):
        tree = getattr(self, "_wd_link_tree", None)
        if not tree or not self._wd_global_links_alive():
            return
        sel = tree.selection()
        if not sel:
            messagebox.showinfo("Chưa chọn", "Chọn một liên kết để thay đổi.", parent=self._wd_global_links_win or self)
            return
        bid = tree.set(sel[0], "id")
        current = tree.set(sel[0], "path")
        initial = current or self.app_config.get("folder_path") or BASE_DIR
        path = filedialog.askdirectory(title=f"Chọn thư mục cho ID {bid}", initialdir=initial)
        if not path:
            return
        self._wd_set_linked_folder(bid, path)
        self._wd_refresh_global_links_view()
        # nếu đang xem truyện này thì cập nhật UI
        sel_book = getattr(self, "wd_selected_book", None)
        if sel_book and sel_book.get("id") == bid:
            self._wd_update_link_ui(sel_book)
        self.log(f"[Wikidich] Cập nhật liên kết (global) cho {bid}: {path}")

    def _wd_delete_global_link(self):
        tree = getattr(self, "_wd_link_tree", None)
        if not tree or not self._wd_global_links_alive():
            return
        sel = tree.selection()
        if not sel:
            return
        bid = tree.set(sel[0], "id")
        if messagebox.askyesno("Xóa liên kết", f"Xóa liên kết của ID {bid}?", parent=self._wd_global_links_win or self):
            if isinstance(self.wikidich_links, dict):
                self.wikidich_links.pop(bid, None)
            # không đụng tới dữ liệu truyện; lưu config
            self.save_config()
            self._wd_refresh_global_links_view()
            if getattr(self, "wd_selected_book", None) and self.wd_selected_book.get("id") == bid:
                self._wd_update_link_ui(self.wd_selected_book)
            self.log(f"[Wikidich] Đã xóa liên kết (global) cho {bid}")

    def _wd_open_link_folder(self):
        tree = getattr(self, "_wd_link_tree", None)
        if not tree or not self._wd_global_links_alive():
            return
        sel = tree.selection()
        if not sel:
            return
        path = tree.set(sel[0], "path")
        self._wd_open_folder_path(path, parent=self._wd_global_links_win or self)

    # --- Danh sách chương ---
    def _wd_set_chapter_status(self, text):
        if self._wd_chapter_status:
            self._wd_chapter_status.config(text=text or "")

    def _wd_set_chapter_buttons_state(self, enabled: bool):
        state = tk.NORMAL if enabled else tk.DISABLED
        for btn in self._wd_chapter_buttons.values():
            if btn:
                btn.config(state=state)

    def _wd_ensure_chapter_window(self, book_title=""):
        try:
            if self._wd_chapter_win and tk.Toplevel.winfo_exists(self._wd_chapter_win):
                if hasattr(self, "_wd_chapter_book_label"):
                    self._wd_chapter_book_label.config(text=book_title or self._wd_chapter_book_label.cget("text"))
                return self._wd_chapter_win
        except Exception:
            pass
        win = tk.Toplevel(self)
        self._apply_window_icon(win)
        win.title("Danh sách chương")
        win.geometry("720x520")
        win.columnconfigure(0, weight=1)
        win.rowconfigure(2, weight=1)
        win.protocol("WM_DELETE_WINDOW", self._wd_close_chapter_window)

        header = ttk.Frame(win, padding=10)
        header.grid(row=0, column=0, sticky="ew")
        self._wd_chapter_book_label = ttk.Label(header, text=book_title or "Chưa chọn truyện", font=("Segoe UI", 11, "bold"))
        self._wd_chapter_book_label.pack(anchor="w")
        self._wd_chapter_status = ttk.Label(header, text="")
        self._wd_chapter_status.pack(anchor="w", pady=(4, 0))

        tree = ttk.Treeview(win, columns=("num", "title"), show="headings")
        tree.heading("num", text="#")
        tree.heading("title", text="Tiêu đề")
        tree.column("num", width=70, anchor="w")
        tree.column("title", width=520, anchor="w")
        tree.grid(row=2, column=0, sticky="nsew", padx=10, pady=(0, 10))
        tree.bind("<<TreeviewSelect>>", self._wd_on_chapter_select)
        tree.bind("<Double-1>", lambda e: self._wd_view_selected_chapter())
        self._wd_chapter_tree = tree
        scrollbar = ttk.Scrollbar(win, orient="vertical", command=tree.yview)
        tree.configure(yscrollcommand=scrollbar.set)
        scrollbar.grid(row=2, column=1, sticky="ns", pady=(0, 10))

        btn_frame = ttk.Frame(win, padding=(10, 0, 10, 10))
        btn_frame.grid(row=3, column=0, columnspan=2, sticky="e")
        view_btn = ttk.Button(btn_frame, text="Xem", command=self._wd_view_selected_chapter, state=tk.DISABLED)
        edit_btn = ttk.Button(btn_frame, text="Sửa", command=self._wd_edit_selected_chapter, state=tk.DISABLED)
        refresh_btn = ttk.Button(btn_frame, text="Tải lại", command=self._wd_open_chapter_list)
        close_btn = ttk.Button(btn_frame, text="Đóng", command=self._wd_close_chapter_window)
        view_btn.pack(side=tk.RIGHT)
        edit_btn.pack(side=tk.RIGHT, padx=(6, 0))
        refresh_btn.pack(side=tk.RIGHT, padx=(6, 0))
        close_btn.pack(side=tk.RIGHT, padx=(6, 0))
        self._wd_chapter_buttons = {"view": view_btn, "edit": edit_btn, "refresh": refresh_btn}
        self._wd_chapter_win = win
        self._wd_set_chapter_buttons_state(False)
        return win

    def _wd_open_chapter_list(self):
        book = getattr(self, "wd_selected_book", None)
        if not book or not book.get("id"):
            messagebox.showinfo("Chưa chọn truyện", "Vui lòng chọn một truyện trước.", parent=self)
            return
        title = book.get("title", book.get("id"))
        self._wd_ensure_chapter_window(title)
        self._wd_set_chapter_status("Đang tải danh sách chương...")
        self._wd_set_chapter_buttons_state(False)
        threading.Thread(target=self._wd_fetch_chapter_list_worker, args=(book,), daemon=True).start()

    def _wd_render_chapter_list(self, chapters: list, book_title: str):
        tree = getattr(self, "_wd_chapter_tree", None)
        if not tree:
            return
        for iid in tree.get_children():
            tree.delete(iid)
        self._wd_chapter_data = []
        for idx, ch in enumerate(chapters):
            iid = f"ch{idx}"
            tree.insert("", "end", iid=iid, values=(ch.get("number"), ch.get("title", "")))
            self._wd_chapter_data.append((iid, ch))
        if hasattr(self, "_wd_chapter_book_label"):
            self._wd_chapter_book_label.config(text=book_title or self._wd_chapter_book_label.cget("text"))
        self._wd_set_chapter_status(f"Đã tải {len(chapters)} chương.")
        self._wd_set_chapter_buttons_state(bool(chapters))
        self._wd_continue_history_repair_after_chapters()

    def _wd_on_chapter_select(self, event=None):
        tree = getattr(self, "_wd_chapter_tree", None)
        if not tree:
            return
        sel = tree.selection()
        has = bool(sel)
        if self._wd_chapter_buttons.get("view"):
            self._wd_chapter_buttons["view"].config(state=tk.NORMAL if has else tk.DISABLED)
        if self._wd_chapter_buttons.get("edit"):
            self._wd_chapter_buttons["edit"].config(state=tk.NORMAL if has else tk.DISABLED)

    def _wd_close_chapter_window(self):
        try:
            if self._wd_chapter_win and tk.Toplevel.winfo_exists(self._wd_chapter_win):
                self._wd_chapter_win.destroy()
        except Exception:
            pass
        self._wd_chapter_win = None
        self._wd_chapter_tree = None
        self._wd_chapter_status = None
        self._wd_chapter_data = []
        self._wd_chapter_buttons = {}

    def _wd_get_selected_chapter(self):
        tree = getattr(self, "_wd_chapter_tree", None)
        if not tree:
            return None
        sel = tree.selection()
        if not sel:
            return None
        iid = sel[0]
        for stored_iid, ch in self._wd_chapter_data:
            if stored_iid == iid:
                return ch
        return None

    def _wd_fetch_chapter_list_worker(self, book: dict):
        session, current_user, proxies = self._wd_build_wiki_session(include_user=True)
        if not session:
            self.after(0, lambda: self._wd_set_chapter_status("Không đọc được cookie Wikidich."))
            return
        try:
            if self._wd_is_foreign_works():
                self.after(0, lambda: self._wd_set_chapter_status("Đang lấy book_id để tải chương..."))
            updated, chapters = wikidich_ext.fetch_book_chapters(
                session,
                {**book, "url": self._wd_normalize_url_for_site(book.get("url", ""))},
                current_user or "",
                base_url=self._wd_get_base_url(),
                proxies=proxies
            )
            server_chapter_count = len(chapters) if isinstance(chapters, list) else None
            if server_chapter_count is not None and (updated or {}).get("chapters") is None:
                updated["chapters"] = server_chapter_count
            updated = self._wd_merge_server_book_info(
                book,
                updated,
                server_chapters=server_chapter_count,
                silent=False,
                context="DS Chương",
            )
            # Đánh lại số thứ tự chương theo thứ tự server (1..n) từ trên xuống
            if isinstance(chapters, list):
                for idx, ch in enumerate(chapters, start=1):
                    ch["number"] = idx
            bid = book.get("id")
            old_chapters = 0
            try:
                old_chapters = int(book.get("chapters") or 0)
            except Exception:
                old_chapters = 0
            new_chapters_count = 0
            try:
                new_chapters_count = int(updated.get("chapters") or 0)
            except Exception:
                new_chapters_count = 0
            if not new_chapters_count and isinstance(chapters, list):
                new_chapters_count = len(chapters)
            delta_new = max(0, new_chapters_count - old_chapters)
            if bid and delta_new > 0 and isinstance(self.wd_new_chapters, dict):
                try:
                    current_new = int(self.wd_new_chapters.get(bid, 0) or 0)
                except Exception:
                    current_new = 0
                remaining_new = current_new - delta_new
                if remaining_new > 0:
                    self.wd_new_chapters[bid] = remaining_new
                else:
                    self.wd_new_chapters.pop(bid, None)
                self._wd_reduce_new_chapter_cache(str(bid), delta_new)
            if bid:
                self.wikidich_data['books'][bid] = updated
            # Cập nhật UI chi tiết nếu vẫn đang chọn truyện này
            def _apply():
                sel = getattr(self, "wd_selected_book", None)
                if sel and sel.get("id") == bid:
                    self._wd_show_detail(updated)
                # Làm mới bảng danh sách để phản ánh chi tiết mới
                if hasattr(self, "wikidich_filtered"):
                    self._wd_refresh_tree(getattr(self, "wikidich_filtered", []))
                    if bid and hasattr(self, "wd_tree"):
                        for item_id, stored_bid in getattr(self, "_wd_tree_index", {}).items():
                            if stored_bid == bid:
                                try:
                                    self.wd_tree.selection_set(item_id)
                                    self.wd_tree.see(item_id)
                                except Exception:
                                    pass
                                break
                self._wd_render_chapter_list(chapters, updated.get("title", bid))
                self._wd_update_delete_button_state()
                self._wd_save_cache()
            self.after(0, _apply)
        except Exception as exc:
            self.log(f"[Wikidich] Lỗi tải danh sách chương: {exc}")
            self.after(0, lambda: self._wd_set_chapter_status(f"Lỗi: {exc}"))

    def _wd_view_selected_chapter(self):
        chapter = self._wd_get_selected_chapter()
        if not chapter:
            messagebox.showinfo("Chưa chọn chương", "Chọn một chương trước.", parent=self._wd_chapter_win or self)
            return
        self._wd_set_chapter_status(f"Đang tải nội dung chương {chapter.get('number') or ''}...")
        self._wd_set_chapter_buttons_state(False)
        threading.Thread(target=self._wd_fetch_chapter_content_worker, args=(chapter,), daemon=True).start()

    def _wd_fetch_chapter_content_worker(self, chapter: dict):
        session, _user, proxies = self._wd_build_wiki_session(include_user=False)
        if not session:
            self.after(0, lambda: self._wd_set_chapter_status("Không đọc được cookie để tải nội dung chương."))
            return
        try:
            content = wikidich_ext.fetch_chapter_content(
                session,
                self._wd_normalize_url_for_site(chapter.get("url", "")),
                base_url=self._wd_get_base_url(),
                proxies=proxies
            )
            text = content.get("text", "")
            html = content.get("html", "")
            self.after(0, lambda: self._wd_show_chapter_content(chapter, text, html))
        except Exception as exc:
            self.log(f"[Wikidich] Lỗi tải nội dung chương: {exc}")
            self.after(0, lambda: self._wd_set_chapter_status(f"Lỗi: {exc}"))
        finally:
            self.after(0, lambda: self._wd_set_chapter_buttons_state(True))

    def _wd_build_edit_headers(self, edit_url: str, referer_url: str = "", ajax: bool = False) -> dict:
        headers = dict(self._wd_default_headers())
        edit_url = self._wd_normalize_url_for_site(edit_url)
        referer_url = self._wd_normalize_url_for_site(referer_url or "") or edit_url or (self._wd_get_base_url().rstrip("/") + "/")
        try:
            parts = urlparse(edit_url or self._wd_get_base_url())
            origin = f"{parts.scheme or 'https'}://{parts.netloc}" if parts.netloc else self._wd_get_base_url().rstrip("/")
        except Exception:
            origin = self._wd_get_base_url().rstrip("/")
        headers.update(
            {
                "Referer": referer_url,
                "Origin": origin,
                "Accept": (
                    "application/json, text/plain, */*"
                    if ajax
                    else (headers.get("Accept") or "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8")
                ),
                "Sec-Fetch-Site": "same-origin",
            }
        )
        if ajax:
            headers["X-Requested-With"] = "XMLHttpRequest"
            headers["Sec-Fetch-Mode"] = "cors"
            headers["Sec-Fetch-Dest"] = "empty"
        return {k: v for k, v in headers.items() if k and v}

    def _wd_show_chapter_content(self, chapter: dict, text: str, html: str):
        win = tk.Toplevel(self)
        self._apply_window_icon(win)
        num = chapter.get("number")
        win.title(f"Chương {num} - {chapter.get('title', '')}")
        win.geometry("720x520")
        frame = ttk.Frame(win, padding=10)
        frame.pack(fill="both", expand=True)
        ttk.Label(frame, text=f"{chapter.get('title', '')}").pack(anchor="w")
        txt = scrolledtext.ScrolledText(frame, wrap=tk.WORD)
        txt.pack(fill="both", expand=True, pady=(8, 0))
        txt.insert("1.0", text or html or "(Không có nội dung)")
        txt.config(state="disabled")

    def _wd_edit_selected_chapter(self):
        chapter = self._wd_get_selected_chapter()
        if not chapter:
            messagebox.showinfo("Chưa chọn chương", "Chọn một chương trước.", parent=self._wd_chapter_win or self)
            return
        url = (self._wd_normalize_url_for_site(chapter.get("url")) or "").split("#")[0]
        if not url:
            return
        edit_url = url.rstrip("/") + "/chinh-sua"
        self._wd_open_edit_modal(chapter, edit_url)

    def _wd_open_edit_modal(
        self,
        chapter: dict,
        edit_url: str,
        *,
        prefill_title: Optional[str] = None,
        prefill_content: Optional[str] = None,
        on_saved=None,
    ):
        session, _user, proxies = self._wd_build_wiki_session(include_user=True)
        if not session:
            messagebox.showinfo("Thiếu cookie", "Hãy mở trình duyệt tích hợp và đăng nhập Wikidich trước khi sửa chương.", parent=self._wd_chapter_win or self)
            return
        edit_url = self._wd_normalize_url_for_site(edit_url)
        chapter_url = self._wd_normalize_url_for_site(chapter.get("url", ""))
        edit_fetch_headers = self._wd_build_edit_headers(edit_url, referer_url=chapter_url or edit_url, ajax=False)
        edit_save_headers = self._wd_build_edit_headers(edit_url, referer_url=edit_url, ajax=True)
        win = tk.Toplevel(self)
        self._apply_window_icon(win)
        num = chapter.get("number")
        win.title(f"Sửa chương {num}")
        win.geometry("720x520")
        win.columnconfigure(0, weight=1)
        win.rowconfigure(2, weight=1)

        header = ttk.Frame(win, padding=10)
        header.grid(row=0, column=0, sticky="ew")
        ttk.Label(header, text=f"Chương: {num} - {chapter.get('title', '')}", font=("Segoe UI", 11, "bold")).pack(anchor="w")
        status_lbl = ttk.Label(header, text="Đang tải nội dung...")
        status_lbl.pack(anchor="w", pady=(4, 0))

        form = ttk.Frame(win, padding=(10, 0, 10, 0))
        form.grid(row=1, column=0, sticky="ew")
        form.columnconfigure(1, weight=1)
        ttk.Label(form, text="Tên (CN):").grid(row=0, column=0, sticky="w")
        name_var = tk.StringVar()
        name_entry = ttk.Entry(form, textvariable=name_var)
        name_entry.grid(row=0, column=1, sticky="ew", padx=(6, 0))

        content_frame = ttk.Frame(win, padding=10)
        content_frame.grid(row=2, column=0, sticky="nsew")
        content_frame.rowconfigure(0, weight=1)
        content_frame.columnconfigure(0, weight=1)
        content_text = scrolledtext.ScrolledText(content_frame, wrap=tk.WORD)
        content_text.grid(row=0, column=0, sticky="nsew")

        btn_frame = ttk.Frame(win, padding=10)
        btn_frame.grid(row=3, column=0, sticky="e")
        save_btn = ttk.Button(btn_frame, text="Lưu", state=tk.DISABLED)
        close_btn = ttk.Button(btn_frame, text="Đóng", command=win.destroy)
        save_btn.pack(side=tk.RIGHT)
        close_btn.pack(side=tk.RIGHT, padx=(6, 0))
        content_loaded = {"value": False}

        def _mark_dirty(*_args):
            if not content_loaded["value"]:
                return
            status_lbl.config(text="Bạn vừa sửa nội dung/tiêu đề. Hãy nhấn Lưu để đồng bộ lên server.")

        def _on_content_modified(_event=None):
            try:
                if not content_text.edit_modified():
                    return
                content_text.edit_modified(False)
            except Exception:
                pass
            _mark_dirty()

        name_var.trace_add("write", _mark_dirty)
        content_text.bind("<<Modified>>", _on_content_modified)

        def _fill(data: dict):
            if not win.winfo_exists():
                return
            content_loaded["value"] = False
            name_var.set(prefill_title if prefill_title is not None else data.get("name_cn", ""))
            content_text.delete("1.0", tk.END)
            content_text.insert("1.0", prefill_content if prefill_content is not None else data.get("content_cn", ""))
            try:
                content_text.edit_modified(False)
            except Exception:
                pass
            content_loaded["value"] = True
            save_btn.config(state=tk.NORMAL)
            if prefill_content is not None or prefill_title is not None:
                status_lbl.config(text="Đã điền nội dung từ file lỗi. Hãy nhấn Lưu để đồng bộ lên server.")
            else:
                status_lbl.config(text="Đã tải. Sửa và bấm Lưu để cập nhật.")
            try:
                name_entry.focus_set()
            except Exception:
                pass

        def _load_error(msg):
            if not win.winfo_exists():
                return
            status_lbl.config(text=msg)
            save_btn.config(state=tk.DISABLED)

        def _save_done(ok: bool, msg: str):
            if not win.winfo_exists():
                return
            save_btn.config(state=tk.NORMAL)
            status_lbl.config(text=msg)
            if ok:
                messagebox.showinfo("Đã lưu", "Lưu chương thành công.", parent=win)
                if callable(on_saved):
                    try:
                        on_saved(chapter, win)
                    except Exception as exc:
                        self.log(f"[Wikidich] Callback sau lưu chương lỗi: {exc}")

        def _do_load():
            try:
                if chapter_url:
                    try:
                        session.get(chapter_url, timeout=20, proxies=proxies)
                    except Exception:
                        pass
                data = wikidich_ext.fetch_chapter_edit(session, edit_url, proxies=proxies, headers=edit_fetch_headers)
                self.after(0, lambda: _fill(data))
            except Exception as exc:
                self.after(0, lambda: _load_error(f"Lỗi tải form: {exc}"))

        def _do_save():
            save_btn.config(state=tk.DISABLED)
            status_lbl.config(text="Đang lưu...")
            name = name_var.get()
            content = content_text.get("1.0", tk.END)
            def _worker():
                try:
                    wikidich_ext.save_chapter_edit(
                        session,
                        edit_url,
                        name,
                        content,
                        proxies=proxies,
                        headers=edit_save_headers,
                    )
                    self.after(0, lambda: _save_done(True, "Đã lưu thành công."))
                except Exception as exc:
                    self.after(0, lambda: _save_done(False, f"Lỗi lưu: {exc}"))
            threading.Thread(target=_worker, daemon=True).start()

        save_btn.config(command=_do_save)
        threading.Thread(target=_do_load, daemon=True).start()

    # --- Liên kết thư mục + tự chọn ---
    def _wd_change_auto_mode(self, mode: str):
        if mode not in ("extract_then_pick", "pick_latest"):
            mode = "extract_then_pick"
        self.wikidich_auto_pick_mode = mode
        if hasattr(self, "wd_auto_mode_var"):
            label = self._wd_mode_labels.get(mode, mode) if hasattr(self, "_wd_mode_labels") else mode
            self.wd_auto_mode_var.set(label)
        self.save_config()

    def _wd_get_linked_folder(self, book=None) -> str:
        book = book or getattr(self, "wd_selected_book", None)
        bid = (book or {}).get("id")
        if bid and isinstance(self.wikidich_links, dict):
            val = self.wikidich_links.get(bid)
            if val:
                return val
        return (book or {}).get("linked_folder", "") or ""

    def _wd_set_linked_folder(self, book_id: str, path: str):
        if not book_id:
            return
        if not isinstance(self.wikidich_links, dict):
            self.wikidich_links = {}
        self.wikidich_links[book_id] = path
        # Ghi vào book hiện tại (runtime) để hiển thị tức thời, nhưng lưu chính ở config
        books = self.wikidich_data.get("books", {})
        if isinstance(books, dict) and book_id in books:
            books[book_id]["linked_folder"] = path
        self._wd_save_cache()
        self.save_config()

    def _wd_update_link_ui(self, book=None):
        path = self._wd_get_linked_folder(book)
        if hasattr(self, "wd_link_path_var"):
            self.wd_link_path_var.set(path if path else "Chưa liên kết")
        if hasattr(self, "wd_auto_pick_btn"):
            self.wd_auto_pick_btn.config(state=tk.NORMAL if path else tk.DISABLED)
        if hasattr(self, "wd_open_link_btn"):
            self.wd_open_link_btn.config(state=tk.NORMAL if path else tk.DISABLED)
        if hasattr(self, "wd_download_btn"):
            self.wd_download_btn.config(state=tk.NORMAL if path else tk.DISABLED)

    def _wd_choose_link_folder(self):
        if self._wd_is_foreign_works():
            messagebox.showinfo("Không hỗ trợ", "Liên kết truyện bị tắt khi dùng Works không chính chủ.", parent=self)
            return
        book = getattr(self, "wd_selected_book", None)
        if not book or not book.get("id"):
            messagebox.showinfo("Chưa chọn truyện", "Chọn một truyện trước.", parent=self)
            return
        initial = self._wd_get_linked_folder(book) or self.app_config.get("folder_path") or BASE_DIR
        path = filedialog.askdirectory(title="Chọn thư mục liên kết", initialdir=initial)
        if not path:
            return
        self._wd_set_linked_folder(book.get("id"), path)
        self._wd_update_link_ui(book)
        self.log(f"[Wikidich] Liên kết truyện '{book.get('title', book.get('id'))}' với thư mục: {path}")
        self._wd_refresh_global_links_view()

    def _wd_open_current_linked_folder(self):
        book = getattr(self, "wd_selected_book", None)
        if not book or not book.get("id"):
            messagebox.showinfo("Chưa chọn truyện", "Chọn một truyện trước.", parent=self)
            return
        path = self._wd_get_linked_folder(book)
        if not path:
            messagebox.showinfo("Chưa liên kết", "Truyện chưa có thư mục liên kết.", parent=self)
            return
        self._wd_open_folder_path(path, parent=self)

    def _wd_open_nd5_with_linked(self):
        """Mở Download Novel 5 với thư mục lưu là thư mục liên kết hiện tại (không lưu vào config)."""
        book = getattr(self, "wd_selected_book", None)
        if not book or not book.get("id"):
            messagebox.showinfo("Chưa chọn truyện", "Chọn một truyện trước.", parent=self)
            return
        path = self._wd_get_linked_folder(book)
        if not path or not os.path.isdir(path):
            messagebox.showinfo("Chưa liên kết", "Truyện chưa có thư mục liên kết hoặc thư mục không tồn tại.", parent=self)
            return
        # Nếu có link Fanqie dùng để kiểm tra update, điền sẵn vào ô URL
        prefill_url = None
        fanqie_link = self._wd_get_fanqie_link(book)
        if fanqie_link:
            prefill_url = fanqie_link
        self._open_fanqie_downloader(out_dir_override=path, prefill_url=prefill_url)

    def _wd_auto_pick_linked(self):
        book = getattr(self, "wd_selected_book", None)
        if not book or not book.get("id"):
            messagebox.showinfo("Chưa chọn truyện", "Chọn một truyện trước.", parent=self)
            return
        link_path = self._wd_get_linked_folder(book)
        if not link_path or not os.path.isdir(link_path):
            messagebox.showinfo("Chưa liên kết", "Thiếu thư mục liên kết hoặc thư mục không tồn tại.", parent=self)
            return
        mode = getattr(self, "wikidich_auto_pick_mode", "extract_then_pick")
        if hasattr(self, "wd_auto_pick_btn"):
            self.wd_auto_pick_btn.config(state=tk.DISABLED)
        self.log(f"[Wikidich] Tự chọn từ liên kết ({mode}) cho '{book.get('title', book.get('id'))}'...")

        def _worker():
            try:
                target_dir = None
                if mode == "extract_then_pick":
                    target_dir = self._wd_extract_latest_archive(link_path)
                else:
                    target_dir = self._wd_pick_latest_subdir(link_path)
                if not target_dir:
                    raise ValueError("Không tìm thấy thư mục phù hợp.")
                msg = f"Đã chọn thư mục: {target_dir}"
                self.after(0, lambda: self._wd_apply_auto_pick_result(target_dir, msg))
            except Exception as exc:
                self.log(f"[Wikidich] Lỗi tự chọn: {exc}")
                self.after(0, lambda: messagebox.showerror("Chọn tự động", f"Lỗi: {exc}", parent=self))
            finally:
                self.after(0, lambda: self.wd_auto_pick_btn.config(state=tk.NORMAL))

        threading.Thread(target=_worker, daemon=True).start()

    def _wd_extract_latest_archive(self, link_path: str) -> str:
        # Lấy file nén mới nhất
        exts = {".zip", ".rar", ".7z", ".tar", ".gz", ".tgz", ".bz2", ".xz"}
        candidates = []
        for name in os.listdir(link_path):
            full = os.path.join(link_path, name)
            if os.path.isfile(full) and os.path.splitext(name)[1].lower() in exts:
                candidates.append((os.path.getmtime(full), full))
        if not candidates:
            raise ValueError("Không tìm thấy file nén phù hợp trong thư mục liên kết.")
        candidates.sort(key=lambda x: x[0], reverse=True)
        archive_path = candidates[0][1]
        # Tìm số thư mục kế tiếp
        max_idx = 0
        for name in os.listdir(link_path):
            full = os.path.join(link_path, name)
            if os.path.isdir(full) and name.isdigit():
                try:
                    max_idx = max(max_idx, int(name))
                except Exception:
                    pass
        next_num = max_idx + 1 if max_idx >= 0 else 1
        while True:
            next_dir = os.path.join(link_path, str(next_num))
            if not os.path.exists(next_dir):
                break
            next_num += 1
        try:
            self._extract_archive_to(archive_path, next_dir)
        except Exception as exc:
            raise RuntimeError(f"Lỗi giải nén: {exc}")
        return next_dir

    def _wd_pick_latest_subdir(self, link_path: str) -> str:
        dirs = []
        for name in os.listdir(link_path):
            full = os.path.join(link_path, name)
            if os.path.isdir(full):
                dirs.append((os.path.getmtime(full), full))
        if not dirs:
            raise ValueError("Không tìm thấy thư mục con trong liên kết.")
        dirs.sort(key=lambda x: x[0], reverse=True)
        return dirs[0][1]

    def _wd_apply_auto_pick_result(self, target_dir: str, message: str):
        self.folder_path.set(target_dir)
        self.log(f"[Wikidich] {message}")
        messagebox.showinfo("Chọn tự động", f"{message}\nSẽ chuyển sang tab Đổi Tên.", parent=self)
        self.schedule_preview_update(None)
        self._select_tab_by_name("Đổi Tên")

    def _wd_pick_linked_upload_dir(self, link_path: str) -> str:
        mode = getattr(self, "wikidich_auto_pick_mode", "extract_then_pick")
        if mode == "extract_then_pick":
            try:
                return self._wd_extract_latest_archive(link_path)
            except Exception as exc:
                self.log(f"[Wikidich] Không giải nén được/tìm thấy archive mới nhất, thử chọn thư mục con: {exc}")
        return self._wd_pick_latest_subdir(link_path)

    def _wd_collect_text_files_in_dir(self, target_dir: str) -> list:
        paths = []
        for root, _dirs, files in os.walk(target_dir):
            for name in files:
                if os.path.splitext(name)[1].lower() == ".txt":
                    paths.append(os.path.join(root, name))
        paths.sort(key=lambda p: os.path.basename(p).lower())
        return paths

    def _wd_prepare_linked_folder_upload_payload(self, book: dict, target_dir: str) -> dict:
        paths = self._wd_collect_text_files_in_dir(target_dir)
        if not paths:
            return {"ok": False, "error_message": f"Không tìm thấy file .txt trong thư mục: {target_dir}"}
        parse_settings = self._wd_build_upload_parse_settings()
        parsed = self._wd_parse_upload_file_paths(paths, parse_settings)
        parse_errors = list(parsed.get("parse_errors") or [])
        parsed_files = list(parsed.get("parsed_files") or [])
        if parse_errors:
            return {"ok": False, "error_message": "\n".join(parse_errors[:10])}
        if len(parsed_files) < 2:
            return {"ok": False, "error_message": "Cần ít nhất 2 file chương để Auto Update bằng thư mục liên kết."}

        warn_messages = []
        missing = parsed.get("missing") or []
        if missing:
            warn_messages.append("Thiếu chương: " + ", ".join(str(m) for m in missing[:40]))
        try:
            warn_kb = float(parse_settings.get("warn_kb", DEFAULT_UPLOAD_SETTINGS["warn_kb"]))
        except Exception:
            warn_kb = DEFAULT_UPLOAD_SETTINGS["warn_kb"]
        warn_kb = max(0.0, warn_kb)
        if warn_kb > 0:
            warn_bytes = warn_kb * 1024
            small = [p for p in parsed_files if p.get("size", 0) and p["size"] < warn_bytes]
            if small:
                names = ", ".join(os.path.basename(p["path"]) for p in small[:5])
                more = "" if len(small) <= 5 else f"... (+{len(small) - 5})"
                warn_messages.append(f"{len(small)} file < {int(warn_kb)}KB: {names}{more}")

        nums = [item.get("num") for item in parsed_files if isinstance(item.get("num"), int)]
        desc_text = ""
        if nums:
            desc_text = f"{min(nums)}-{max(nums)}"
        return {
            "ok": True,
            "parsed_files": parsed_files,
            "desc": desc_text,
            "select_append_volume": True,
            "full_preview": True,
            "raw_title_only": False,
            "source_label": f"Tự chọn {len(parsed_files)} file từ thư mục: {target_dir}",
            "warn_messages": warn_messages,
            "initial_dir": target_dir,
            "history_source": "manual_auto_update",
            "close_on_success": True,
            "wiki_chapters_before": self._wd_int_or_none((book or {}).get("chapters")) or 0,
        }

    def _wd_auto_update_linked_folder(self, book: dict):
        link_path = self._wd_get_linked_folder(book)
        if not link_path or not os.path.isdir(link_path):
            messagebox.showinfo("Chưa liên kết", "Truyện chưa có thư mục liên kết hoặc thư mục không tồn tại.", parent=self)
            return
        if self._wd_loading:
            messagebox.showinfo("Đang chạy", "Vui lòng chờ tác vụ Wikidich hiện tại kết thúc.", parent=self)
            return

        def _worker():
            self._wd_loading = True
            self._wd_loading_site = getattr(self, "wd_site", "wikidich")
            try:
                self._wd_set_progress("Đang chọn thư mục mới nhất...", 0, 1)
                # Auto Update riêng luôn dùng thư mục con mới nhất, độc lập với
                # chế độ "Liên kết" mà user dùng cho nút Chọn tự động.
                target_dir = self._wd_pick_latest_subdir(link_path)
                payload = self._wd_prepare_linked_folder_upload_payload(book, target_dir)
                if not payload.get("ok"):
                    msg = payload.get("error_message") or "Không chuẩn bị được file upload."
                    self.after(0, lambda m=msg: messagebox.showerror("Auto update", m, parent=self))
                    self._wd_set_progress("Auto update không có file hợp lệ", 0, 1)
                    return
                self._wd_set_progress("Sẵn sàng upload từ thư mục liên kết", 0, 1)
                self.after(0, lambda b=dict(book), p=dict(payload): self._wd_open_wiki_edit_uploader(prefill=p, book_override=b))
            except Exception as exc:
                self.log(f"[Wikidich] Lỗi Auto update thư mục liên kết: {exc}")
                self.after(0, lambda e=str(exc): messagebox.showerror("Auto update", e, parent=self))
            finally:
                self._wd_loading = False
                self._wd_loading_site = None
                self._wd_progress_running = False
                self._wd_set_progress("Chờ thao tác...", 0, 1)

        threading.Thread(target=_worker, daemon=True).start()


    def _wd_open_update_dialog(self):
        selected = getattr(self, "wd_selected_book", None)
        if not selected:
            messagebox.showinfo("Chưa chọn truyện", "Vui lòng chọn một truyện trước.", parent=self)
            return
        book_id = selected.get('id')
        if not book_id:
            messagebox.showinfo("Thiếu dữ liệu", "Không xác định được truyện.", parent=self)
            return
        current_new = 0
        if isinstance(self.wd_new_chapters, dict):
            try:
                val = int(self.wd_new_chapters.get(book_id, 0))
                if val > 0:
                    current_new = val
            except Exception:
                current_new = 0
        if current_new <= 0:
            messagebox.showinfo("Không có chương mới", "Không có số chương mới trong cột New.", parent=self)
            return

        prompt = f"Nhập số chương bổ sung (1-{current_new}):"
        result = simpledialog.askstring("Cập nhật chương", prompt, parent=self)
        if result is None:
            return
        try:
            delta = int(result.strip())
        except Exception:
            messagebox.showerror("Giá trị không hợp lệ", "Vui lòng nhập số nguyên dương.", parent=self)
            return
        if delta <= 0 or delta > current_new:
            messagebox.showerror("Giá trị không hợp lệ", f"Số chương phải trong khoảng 1-{current_new}.", parent=self)
            return

        # Cộng số chương, trừ cột New
        try:
            current_chapters = int(selected.get('chapters') or 0)
        except Exception:
            current_chapters = 0
        new_total = current_chapters + delta

        remaining_new = current_new - delta
        if remaining_new > 0:
            self.wd_new_chapters[book_id] = remaining_new
        else:
            self.wd_new_chapters.pop(book_id, None)
        self._wd_reduce_new_chapter_cache(str(book_id), delta)

        # Cập nhật dữ liệu nguồn (số chương + ngày cập nhật)
        selected['chapters'] = new_total
        now = datetime.utcnow()
        updated_iso = now.strftime("%Y-%m-%d")
        updated_text = now.strftime("%d-%m-%Y")
        updated_ts = int(now.timestamp() * 1000)
        selected['updated_text'] = updated_text
        selected['updated_iso'] = updated_iso
        selected['updated_ts'] = updated_ts
        if isinstance(self.wikidich_data.get('books'), dict) and book_id in self.wikidich_data['books']:
            self.wikidich_data['books'][book_id]['chapters'] = new_total
            self.wikidich_data['books'][book_id]['updated_text'] = updated_text
            self.wikidich_data['books'][book_id]['updated_iso'] = updated_iso
            self.wikidich_data['books'][book_id]['updated_ts'] = updated_ts
        self._wd_save_cache()

        # Làm mới hiển thị và giữ chọn truyện hiện tại
        filtered = list(getattr(self, "wikidich_filtered", []) or [])
        self._wd_refresh_tree(filtered)
        for item_id, bid in getattr(self, "_wd_tree_index", {}).items():
            if bid == book_id:
                self.wd_tree.selection_set(item_id)
                self._wd_on_select()
                break
        self._wd_update_delete_button_state()

    def _wd_start_update_works(self):
        if self._wd_loading:
            messagebox.showinfo("Đang chạy", "Đang có tác vụ Wikidich khác đang chạy.")
            return
        if self._wd_is_foreign_works():
            messagebox.showinfo(
                "Không hỗ trợ",
                "Đang có Works không chính chủ trong profile.\nKhông thể tải Works chính chủ. Hãy dùng profile trống hoặc tải lại Works không chính chủ.",
                parent=self
            )
            return
        self._wd_load_resume_state()
        self._wd_cancel_requested = False
        threading.Thread(target=self._wd_fetch_works_worker, args=("update",), daemon=True).start()

    def _wd_start_fetch_works(self):
        if self._wd_loading:
            messagebox.showinfo("Đang chạy", "Đang có tác vụ Wikidich khác đang chạy.")
            return
        if self._wd_is_foreign_works():
            messagebox.showinfo(
                "Không hỗ trợ",
                "Đang có Works không chính chủ trong profile.\nKhông thể tải Works chính chủ. Hãy dùng profile trống hoặc tải lại Works không chính chủ.",
                parent=self
            )
            return
        self._wd_load_resume_state()
        self._wd_cancel_requested = False
        threading.Thread(target=self._wd_fetch_works_worker, args=("merge",), daemon=True).start()

    def _wd_merge_book_data(self, server_book: dict, local_book: dict) -> dict:
        merged = dict(server_book or {})
        if not local_book:
            return merged
        keep_fields = [
            "summary",
            "summary_norm",
            "collections",
            "flags",
            "extra_links",
            "chapters",
            "stats",
            "cover_url",
            "updated_text",
            "updated_iso",
            "updated_ts",
            "collected_at",
            "manual_added",
        ]
        for key in keep_fields:
            val = local_book.get(key)
            if val:
                merged[key] = val
        return merged

    def _wd_precheck_works(self, meta_total: int, meta_latest: str) -> Optional[str]:
        local_ids = list((self.wikidich_data or {}).get("book_ids") or [])
        if not local_ids:
            return "full_reset"
        local_count = len(local_ids)
        try:
            meta_total_int = int(meta_total or 0)
        except Exception:
            meta_total_int = 0
        if meta_total_int:
            if meta_total_int > local_count:
                # Chỉ thêm mới ở đầu danh sách; giữ lại local hiện có.
                return "auto_more"
            if meta_total_int < local_count:
                self.log(
                    f"[Wikidich] Server báo ít hơn local ({meta_total_int}/{local_count}); "
                    "sẽ chỉ ghi đè dữ liệu đã lấy, không tự xóa truyện local."
                )
                return "merge_keep_details"
        if meta_latest:
            local_latest = local_ids[0] if local_ids else ""
            if local_latest and local_latest != meta_latest:
                self.log(
                    "[Wikidich] Truyện mới nhất trên server đã đổi; "
                    "sẽ ghi đè phần lấy được và giữ các truyện local chưa thấy trên server."
                )
        return "merge_keep_details"

    def _wd_is_book_deleted_on_server(self, url: str, proxies=None) -> bool:
        try:
            # Dùng session với headers + cookies để vượt qua CF
            session, _user, _proxies = self._wd_build_wiki_session(include_user=True)
            if not session:
                return False
            url = self._wd_normalize_url_for_site(url)
            resp = session.get(url, timeout=20, proxies=proxies or _proxies, allow_redirects=True)
            if resp.status_code == 404:
                return True
            html = resp.text or ""
            # Parse HTML để kiểm tra đúng block thông báo "Truyện không tồn tại."
            try:
                doc = BeautifulSoup(html, "html.parser")
                center_block = doc.select_one("main .container .center-align")
                if center_block:
                    for p in center_block.find_all("p"):
                        text = p.get_text(strip=True)
                        if text.lower() == "truyện không tồn tại.":
                            return True
            except Exception as parse_exc:
                self.log(f"[Wikidich] Lỗi phân tích HTML khi kiểm tra xóa: {parse_exc}")
        except Exception as exc:
            self.log(f"[Wikidich] Kiểm tra xóa thất bại: {exc}")
        return False

    def _wd_log_cloudflare_detection(self, resp: requests.Response, marker: str):
        try:
            url = getattr(resp, "url", "")
            status = getattr(resp, "status_code", "")
            snippet = ((resp.text or "")[:500] or "").replace("\n", " ").strip()
            ua = getattr(resp.request, "headers", {}).get("User-Agent", "")
            referer = getattr(resp.request, "headers", {}).get("Referer", "")
            accept = getattr(resp.request, "headers", {}).get("Accept", "")
            self.log(f"[Wikidich] Cloudflare? status={status} marker='{marker}' url={url} ua='{ua}' referer='{referer}' accept='{accept}' snippet='{snippet}'")
        except Exception:
            pass

    def _wd_detect_cloudflare(self, resp: requests.Response) -> bool:
        if resp is None:
            return False
        status = resp.status_code
        text = (resp.text or "").lower()
        markers = [
            "cf-browser-verification",
            "__cf_chl",
            "attention required",
            "just a moment",
            "please enable cookies",
            "ray id",
            "cf-error-code",
        ]
        if status in (403, 429, 503, 520):
            marker_hit = next((m for m in markers if m in text), f"status-{status}")
            self._wd_log_cloudflare_detection(resp, marker_hit)
            return True
        # Với 200, chỉ coi là CF nếu thấy marker đặc trưng
        marker_hit = next((m for m in markers if m in text), None)
        if marker_hit:
            self._wd_log_cloudflare_detection(resp, marker_hit)
            return True
        return False

    def _wd_pause_for_cloudflare(self, url: str):
        self._wd_set_progress("Tạm dừng: cần vượt Cloudflare", 0, 0)
        self.log("[Wikidich] Bị Cloudflare chặn. Yêu cầu người dùng vượt chướng ngại.")
        messagebox.showinfo(
            "Cloudflare",
            "Đang bị Cloudflare chặn. Hãy mở trình duyệt tích hợp để vượt xác thực, sau đó đóng trình duyệt và nhấn Tải Works/Tải chi tiết lại.",
            parent=self
        )
        self._open_in_app_browser(url)

    def _wd_delete_book(self):
        selected = getattr(self, "wd_selected_book", None)
        if not selected:
            return
        book_id = selected.get("id")
        url = selected.get("url")
        if not book_id or not url:
            messagebox.showwarning("Thiếu dữ liệu", "Không xác định được truyện để xóa.", parent=self)
            return
        confirm = messagebox.askyesno(
            "Xóa truyện khỏi dữ liệu local",
            "Chỉ xóa khi truyện thực sự đã bị xóa trên server.\nTiếp tục kiểm tra?",
            parent=self
        )
        if not confirm:
            return

        # Disable nút xóa trong khi kiểm tra
        if hasattr(self, "wd_delete_btn"):
            self.wd_delete_btn.config(state=tk.DISABLED)
        self.log(f"[Wikidich] Đang kiểm tra truyện '{selected.get('title', book_id)}' trên server...")

        def _check_and_delete():
            proxies = self._get_proxy_for_request('fetch_titles')
            is_deleted = False
            error_msg = None
            has_manage_rights = None
            try:
                session, current_user, _proxies = self._wd_build_wiki_session(include_user=True)
                if not session:
                    error_msg = "Không đọc được cookie Wikidich để kiểm tra truyện."
                    return
                if not current_user:
                    current_user = self.wikidich_data.get('username') or ""
                # Gọi fetch_book_detail với skip_chapter_count=True để nhanh hơn
                updated = wikidich_ext.fetch_book_detail(
                    session, selected, current_user,
                    base_url=self._wd_get_base_url(),
                    proxies=proxies or _proxies,
                    skip_chapter_count=True
                )
                # Nếu không ném exception, truyện vẫn tồn tại
                is_deleted = False
                flags = {}
                if isinstance(updated, dict):
                    flags = updated.get("flags") or {}
                if not flags:
                    flags = selected.get("flags") or {}
                has_manage_rights = self._wd_has_manage_rights(flags)
            except ValueError as e:
                # fetch_book_detail ném ValueError("Book deleted (redirected to home)") khi bị xóa
                if "deleted" in str(e).lower() or "redirect" in str(e).lower():
                    is_deleted = True
                    self.log(f"[Wikidich] Truyện đã bị xóa (redirect về home)")
                else:
                    self.log(f"[Wikidich] Lỗi kiểm tra xóa: {e}")
                    error_msg = str(e)
            except requests.HTTPError as http_err:
                # Xử lý 404 trực tiếp từ server
                resp = getattr(http_err, "response", None)
                if resp is not None and resp.status_code == 404:
                    is_deleted = True
                    self.log(f"[Wikidich] Truyện đã bị xóa (404)")
                else:
                    self.log(f"[Wikidich] Lỗi HTTP kiểm tra xóa: {http_err}")
                    error_msg = f"HTTP {resp.status_code if resp else '?'}: {http_err}"
            except Exception as e:
                self.log(f"[Wikidich] Lỗi kiểm tra xóa: {type(e).__name__}: {e}")
                # Fallback: dùng hàm cũ nếu có lỗi mạng khác
                try:
                    is_deleted = self._wd_is_book_deleted_on_server(url, proxies=proxies)
                    if is_deleted:
                        self.log(f"[Wikidich] Fallback xác nhận truyện đã bị xóa")
                except Exception as fallback_err:
                    self.log(f"[Wikidich] Fallback thất bại: {fallback_err}")
                    error_msg = str(e)

            def _finish():
                # Re-enable nút xóa
                if hasattr(self, "wd_delete_btn"):
                    self.wd_delete_btn.config(state=tk.NORMAL)

                if error_msg:
                    messagebox.showerror("Lỗi kiểm tra", f"Không thể kiểm tra truyện:\n{error_msg}", parent=self)
                    return

                def _delete_local():
                    # Xóa khỏi dữ liệu local
                    ids = list(self.wikidich_data.get("book_ids") or [])
                    if book_id in ids:
                        ids.remove(book_id)
                    self.wikidich_data["book_ids"] = ids
                    self.wikidich_data.get("books", {}).pop(book_id, None)
                    if isinstance(self.wd_new_chapters, dict):
                        self.wd_new_chapters.pop(book_id, None)
                    self._wd_save_cache()
                    self.log(f"[Wikidich] Đã xóa truyện khỏi local: {selected.get('title', book_id)}")
                    filtered = list(getattr(self, "wikidich_filtered", []) or [])
                    filtered = [b for b in filtered if b.get("id") != book_id]
                    self.wikidich_filtered = filtered
                    self._wd_refresh_tree(filtered)
                    messagebox.showinfo("Đã xóa", "Đã xóa truyện khỏi dữ liệu local.", parent=self)

                if not is_deleted:
                    if has_manage_rights is False:
                        confirm_delete = messagebox.askyesno(
                            "Truyện còn trên server",
                            "Truyện này vẫn tồn tại trên server, nhưng tài khoản hiện tại không phải chủ/đồng quản lý/biên tập.\n"
                            "Bạn có muốn xóa khỏi local không?",
                            parent=self
                        )
                        if confirm_delete:
                            _delete_local()
                        return
                    messagebox.showinfo("Chưa xóa trên server", "Trang truyện vẫn tồn tại, không thể xóa trên local.", parent=self)
                    return

                # Trường hợp truyện đã bị xóa trên server -> cho xóa local
                ids = list(self.wikidich_data.get("book_ids") or [])
                if book_id in ids:
                    ids.remove(book_id)
                self.wikidich_data["book_ids"] = ids
                self.wikidich_data.get("books", {}).pop(book_id, None)
                if isinstance(self.wd_new_chapters, dict):
                    self.wd_new_chapters.pop(book_id, None)
                self._wd_save_cache()
                self.log(f"[Wikidich] Đã xóa truyện khỏi local: {selected.get('title', book_id)}")
                filtered = list(getattr(self, "wikidich_filtered", []) or [])
                filtered = [b for b in filtered if b.get("id") != book_id]
                self.wikidich_filtered = filtered
                self._wd_refresh_tree(filtered)
                messagebox.showinfo("Đã xóa", "Đã xóa truyện khỏi dữ liệu local.", parent=self)

            self.after(0, _finish)

        threading.Thread(target=_check_and_delete, daemon=True).start()

    def _wd_reconcile_works(self, server_data: dict, action: str, proxies=None):
        """Trả về (data_merged, needs_full_fetch)."""
        if not isinstance(server_data, dict):
            return None, False
        local_data = self.wikidich_data or {}
        local_ids = list(local_data.get("book_ids") or [])
        server_ids = list(server_data.get("book_ids") or [])
        local_books = local_data.get("books", {}) if isinstance(local_data, dict) else {}
        server_books = server_data.get("books", {}) if isinstance(server_data, dict) else {}

        # Luôn ưu tiên thứ tự từ server cho phần lấy được, nhưng giữ toàn bộ ID local còn lại ở phía sau.
        merged_ids = []
        seen = set()
        for bid in server_ids:
            if bid and bid not in seen:
                merged_ids.append(bid)
                seen.add(bid)
        for bid in local_ids:
            if bid and bid not in seen:
                merged_ids.append(bid)
                seen.add(bid)

        merged_books = {}
        for bid in merged_ids:
            base = server_books.get(bid, {}) if isinstance(server_books, dict) else {}
            local_book = local_books.get(bid, {}) if isinstance(local_books, dict) else {}
            if base and local_book:
                merged_books[bid] = self._wd_merge_book_data(base, local_book)
            elif base:
                merged_books[bid] = dict(base)
            elif local_book:
                merged_books[bid] = dict(local_book)
            else:
                merged_books[bid] = {}

        kept_local_only = [bid for bid in local_ids if bid not in set(server_ids)]
        if kept_local_only:
            self.log(
                f"[Wikidich] Giữ {len(kept_local_only)} truyện local chưa thấy trong kết quả server "
                "(không tự xóa local)."
            )

        merged = {
            "username": server_data.get("username") or local_data.get("username"),
            "book_ids": merged_ids,
            "books": merged_books,
            "synced_at": server_data.get("synced_at"),
            "total_count": server_data.get("total_count") or len(server_ids) or len(merged_ids),
        }
        return merged, False

    def _wd_fetch_works_worker(self, mode: str = "merge"):
        pythoncom.CoInitialize()
        self._wd_loading = True
        self._wd_loading_site = getattr(self, "wd_site", "wikidich")
        self._wd_cancel_requested = False
        cancelled = False
        mode_name = "Cập nhật" if mode == "update" else "Tải work"
        self.log(f"[Wikidich] Bắt đầu {mode_name}...")
        self._wd_set_progress("Đang kiểm tra đăng nhập...", 0, 0)
        prior_data = self.wikidich_data or {}
        local_ids = list(prior_data.get("book_ids") or [])
        expected_total = None
        data = None
        existing_data = None
        start_offset = None
        page_size_hint = None
        save_checkpoint = None
        checkpoint_data = None
        checkpoint_next_start = None
        checkpoint_page_size = 0
        try:
            resume_state = getattr(self, "_wd_resume_works", None) or {}
            existing_data = resume_state.get("data")
            start_offset = resume_state.get("next_start")
            page_size_hint = resume_state.get("page_size")
            resume_mode = str(resume_state.get("mode") or "").strip().lower()
            if resume_mode and resume_mode != mode:
                existing_data = None
                start_offset = None
                page_size_hint = None
            if existing_data:
                start_msg = start_offset if start_offset is not None else len(existing_data.get("book_ids", []))
                self.log(f"[Wikidich] Tiếp tục {mode_name} từ vị trí {start_msg}")
            proxies = self._get_proxy_for_request('fetch_titles')
            cookies = load_browser_cookie_jar(
                self._wd_get_cookie_domains(),
                cookie_db_path=self._wd_get_cookie_db_path()
            )
            if not cookies:
                self.after(0, lambda: messagebox.showerror("Thiếu cookie", "Không đọc được cookie Wikidich từ trình duyệt tích hợp. Hãy mở trình duyệt, đăng nhập rồi thử lại."))
                self.log("[Wikidich] Không có cookie, dừng tải.")
                return
            session = wikidich_ext.build_session_with_cookies(cookies, proxies=proxies)
            wiki_headers = self.api_settings.get('wiki_headers') if isinstance(self.api_settings, dict) else {}
            merged_headers = self._wd_default_headers()
            if isinstance(wiki_headers, dict):
                for k, v in wiki_headers.items():
                    if v and k not in merged_headers and k.lower() not in ("x-requested-with", "connection"):
                        merged_headers[k] = v
            session.headers.clear()
            session.headers.update(merged_headers)
            try:
                resp_probe = session.get(self._wd_get_base_url(), timeout=25, proxies=proxies)
                self._wd_log_request_headers(resp_probe, "Probe")
                if self._wd_detect_cloudflare(resp_probe):
                    self._wd_pause_for_cloudflare(self._wd_get_base_url())
                    return
            except Exception:
                pass
            user_slug = wikidich_ext.fetch_current_user(session, base_url=self._wd_get_base_url(), proxies=proxies)
            if not user_slug:
                self.after(0, lambda: messagebox.showerror("Chưa đăng nhập", "Không tìm thấy mục 'Hồ sơ của tôi'. Hãy đăng nhập Wikidich bằng trình duyệt tích hợp rồi thử lại."))
                self.log("[Wikidich] Không tìm thấy 'Hồ sơ của tôi' -> chưa đăng nhập.")
                return
            self.log(f"[Wikidich] Đăng nhập: {user_slug}")
            # Lấy metadata nhanh (tổng và truyện mới nhất) trước khi tải toàn bộ
            meta_total = None
            meta_latest = None
            try:
                meta = wikidich_ext.fetch_works_meta(session, user_slug, base_url=self._wd_get_base_url(), proxies=proxies)
                meta_total = meta.get("total")
                meta_latest = meta.get("latest_id")
                self.log(f"[Wikidich] Tổng trên server: {meta_total}, mới nhất: {meta_latest}")
            except Exception as e:
                self.log(f"[Wikidich] Không lấy được metadata nhanh: {e}")
            try:
                meta_total_int = int(meta_total or 0)
            except Exception:
                meta_total_int = 0
            expected_total = meta_total_int or None

            def _build_checkpoint_data(source_data: dict) -> Optional[dict]:
                if not isinstance(source_data, dict):
                    return None
                ids = list(source_data.get("book_ids") or [])
                books = dict(source_data.get("books") or {})
                total_count = source_data.get("total_count")
                if not total_count:
                    total_count = meta_total_int or len(ids)
                return {
                    "username": source_data.get("username") or user_slug,
                    "book_ids": ids,
                    "books": books,
                    "synced_at": source_data.get("synced_at") or datetime.utcnow().isoformat(),
                    "total_count": total_count,
                }

            def _save_resume_checkpoint(partial_data: Optional[dict] = None, next_start: Optional[int] = None, page_size: Optional[int] = None):
                nonlocal checkpoint_data, checkpoint_next_start, checkpoint_page_size
                source = partial_data if isinstance(partial_data, dict) else checkpoint_data
                snapshot = _build_checkpoint_data(source) if isinstance(source, dict) else None
                if not snapshot:
                    return
                checkpoint_data = snapshot
                try:
                    next_start_val = int(next_start if next_start is not None else len(snapshot.get("book_ids") or []))
                except Exception:
                    next_start_val = len(snapshot.get("book_ids") or [])
                try:
                    page_size_val = int(page_size if page_size is not None else checkpoint_page_size or page_size_hint or 0)
                except Exception:
                    page_size_val = 0
                checkpoint_next_start = max(0, next_start_val)
                checkpoint_page_size = max(0, page_size_val)
                self._wd_resume_works = {
                    "mode": mode,
                    "data": checkpoint_data,
                    "next_start": checkpoint_next_start,
                    "page_size": checkpoint_page_size,
                }
                self._wd_save_resume_state()

            save_checkpoint = _save_resume_checkpoint
            if isinstance(existing_data, dict):
                checkpoint_data = _build_checkpoint_data(existing_data)
                if checkpoint_data:
                    checkpoint_next_start = start_offset if start_offset is not None else len(checkpoint_data.get("book_ids") or [])
                    try:
                        checkpoint_page_size = int(page_size_hint or 0)
                    except Exception:
                        checkpoint_page_size = 0

            wiki_delay_min, wiki_delay_max = self._get_delay_range(
                'wiki_delay_min',
                'wiki_delay_max',
                DEFAULT_API_SETTINGS['wiki_delay_min'],
                DEFAULT_API_SETTINGS['wiki_delay_max']
            )
            delay_avg = (wiki_delay_min + wiki_delay_max) / 2 if wiki_delay_max > 0 else 0
            data = None
            local_latest = local_ids[0] if local_ids else None
            is_update_mode = (mode == "update")
            # Cập nhật: chỉ quét tới neo local. Tải work: quét full và merge.
            stop_when_found_id = local_latest if (is_update_mode and local_latest) else None
            stop_after = (meta_total_int or None) if is_update_mode else None
            data = wikidich_ext.fetch_works(
                session,
                user_slug,
                base_url=self._wd_get_base_url(),
                proxies=proxies,
                progress_cb=self._wd_progress_callback,
                page_commit_cb=save_checkpoint,
                delay=delay_avg,
                stop_after=stop_after,
                existing_data=existing_data,
                start_offset=start_offset,
                page_size_hint=page_size_hint,
                stop_when_found_id=stop_when_found_id
            )
            self._wd_ensure_not_cancelled()
            if is_update_mode and meta_total_int and stop_when_found_id:
                current_ids = set(local_ids)
                current_ids.update(data.get("book_ids", []) or [])
                missing_count = meta_total_int - len(current_ids)
                if missing_count > 0:
                    self.log(f"[Wikidich] Đã gặp neo nhưng vẫn thiếu {missing_count} truyện so với server.")
            new_ids = [bid for bid in data.get("book_ids", []) if bid not in (prior_data.get("book_ids") or [])]
            delay_avg = (wiki_delay_min + wiki_delay_max) / 2 if wiki_delay_max > 0 else 0
            if new_ids:
                fetch_detail_now = self._wd_sync_prompt(lambda: messagebox.askyesno(
                    "Tải chi tiết",
                    f"Phát hiện {len(new_ids)} truyện mới.\nBạn có muốn tải chi tiết ngay không?",
                    parent=self
                ))
                if fetch_detail_now:
                    self._wd_fetch_details_for_new_books(
                        session,
                        data,
                        new_ids,
                        user_slug,
                        delay_avg,
                        proxies=proxies,
                        skip_chapter_count=is_update_mode,
                    )
                else:
                    self.log("[Wikidich] Bỏ qua tải chi tiết tự động cho truyện mới.")
            self.log(f"[Wikidich] {mode_name}: đã lấy {len(data.get('book_ids', []))} works.")
            reconciled, _needs_full_fetch = self._wd_reconcile_works(data, mode, proxies=proxies)
            if reconciled is None:
                self.log("[Wikidich] Đã dừng tải Works theo yêu cầu/điều kiện không phù hợp.")
                return
            self.wikidich_data = reconciled
            if isinstance(self.wikidich_data, dict):
                self.wikidich_data["works_source"] = {"type": "official"}
            if expected_total is None:
                expected_total = reconciled.get("total_count") or data.get("total_count")
            final_count = len(self.wikidich_data.get("book_ids") or [])
            try:
                expected_total_int = int(expected_total or 0)
            except Exception:
                expected_total_int = 0
            if expected_total_int:
                if final_count != expected_total_int:
                    if final_count > expected_total_int:
                        extra = final_count - expected_total_int
                        self.log(
                            f"[Wikidich] Local ({final_count}) đang lớn hơn server ({expected_total_int}) "
                            f"-> vui lòng tự xóa {extra} truyện dư."
                        )
                        self._wd_sync_prompt(lambda e=extra, f=final_count, s=expected_total_int: messagebox.showinfo(
                            "Cần tự xóa truyện dư",
                            f"Local hiện có {f} truyện, server báo {s}.\n"
                            f"Vui lòng tự xóa {e} truyện dư nếu cần.",
                            parent=self
                        ))
                    else:
                        self.log(f"[Wikidich] Cảnh báo: số truyện local ({final_count}) nhỏ hơn server ({expected_total_int}).")
                else:
                    self.log("[Wikidich] Đối chiếu số truyện khớp với server.")

            # Sau khi kết thúc cập nhật/tải work: hỏi (hoặc mở trực tiếp) để nhập URL truyện mới
            try:
                missing_for_prompt = None
                if expected_total_int:
                    missing_for_prompt = expected_total_int - final_count
                if missing_for_prompt is not None and missing_for_prompt > 0:
                    add_urls = self._wd_prompt_deep_add_urls(missing_for_prompt)
                else:
                    want_add = self._wd_sync_prompt(lambda: messagebox.askyesno(
                        "Thêm truyện",
                        "Bạn có muốn nhập URL truyện mới không?",
                        parent=self
                    ))
                    add_urls = self._wd_prompt_deep_add_urls(0) if want_add else []
                if add_urls:
                    added = self._wd_fetch_deep_books_by_urls(session, add_urls, user_slug, proxies=proxies)
                    if added:
                        books = self.wikidich_data.get("books") or {}
                        ids = list(self.wikidich_data.get("book_ids") or [])
                        added_ids = []
                        for book in added:
                            bid = book.get("id")
                            if not bid or bid in ids:
                                continue
                            ids.append(bid)
                            books[bid] = book
                            added_ids.append(bid)
                        if added_ids:
                            self.wikidich_data["book_ids"] = ids
                            self.wikidich_data["books"] = books
                            manual_ids = list(self.wikidich_data.get("manual_added_ids") or [])
                            for bid in added_ids:
                                if bid not in manual_ids:
                                    manual_ids.append(bid)
                            if manual_ids:
                                self.wikidich_data["manual_added_ids"] = manual_ids
                            self._wd_save_cache()
                            self.after(0, self._wd_apply_filters)
                            self.log(f"[Wikidich] Đã thêm {len(added_ids)} truyện từ URL thủ công.")
                        else:
                            self.log("[Wikidich] Không có truyện mới được thêm từ URL.")
                    else:
                        self.log("[Wikidich] Không thêm được truyện từ URL (không có quyền hoặc lỗi).")
            except Exception as exc:
                self.log(f"[Wikidich] Lỗi khi hỏi thêm truyện sau cập nhật: {exc}")
            self._wd_update_user_label()
            self._wd_save_cache()
            self.after(0, self._wd_refresh_category_options)
            self.after(0, self._wd_apply_filters)
            self._wd_set_progress(
                f"{mode_name} hoàn tất ({len(data.get('book_ids', []))} works)",
                len(data.get('book_ids', [])),
                len(data.get('book_ids', [])),
            )
            self._wd_resume_works = None
        except wikidich_ext.CloudflareBlocked as cf_exc:
            partial = cf_exc.partial_data or {}
            self._wd_resume_works = {
                "mode": mode,
                "data": partial,
                "next_start": cf_exc.next_start,
                "page_size": cf_exc.page_size,
            }
            self._wd_save_resume_state()
            self.wikidich_data = partial or self.wikidich_data
            total = partial.get("total_count") or 0
            current = len(partial.get("book_ids", []) or [])
            self._wd_set_progress("Tạm dừng: cần vượt Cloudflare", current, total or 1)
            self._wd_save_cache()
            self._wd_pause_for_cloudflare(self._wd_get_base_url())
            return
        except WikidichCancelled:
            cancelled = True
            try:
                if callable(save_checkpoint):
                    if isinstance(data, dict):
                        save_checkpoint(data)
                    elif isinstance(checkpoint_data, dict):
                        save_checkpoint(checkpoint_data, checkpoint_next_start, checkpoint_page_size)
                    elif isinstance(existing_data, dict):
                        save_checkpoint(existing_data, start_offset, page_size_hint)
            except Exception as ck_exc:
                self.log(f"[Wikidich] Không lưu được checkpoint resume khi hủy: {ck_exc}")
            self.log("[Wikidich] Đã hủy tải Works theo yêu cầu người dùng.")
            self._wd_mark_cancelled()
        except Exception as e:
            try:
                if callable(save_checkpoint):
                    if isinstance(data, dict):
                        save_checkpoint(data)
                    elif isinstance(checkpoint_data, dict):
                        save_checkpoint(checkpoint_data, checkpoint_next_start, checkpoint_page_size)
                    elif isinstance(existing_data, dict):
                        save_checkpoint(existing_data, start_offset, page_size_hint)
            except Exception as ck_exc:
                self.log(f"[Wikidich] Không lưu được checkpoint resume khi lỗi: {ck_exc}")
            self.log(f"[Wikidich] Lỗi tải works: {e}")
            self.after(0, lambda: messagebox.showerror("Lỗi Wikidich", f"Không thể tải works: {e}"))
        finally:
            self._wd_loading = False
            self._wd_loading_site = None
            self._wd_cancel_requested = False
            pythoncom.CoUninitialize()
            self._wd_progress_running = False
            if not cancelled:
                self._wd_set_progress("Chờ thao tác...", 0, 1)
            if not self._wd_resume_works:
                self._wd_clear_resume_state()

    def _wd_start_fetch_details(self, sync_counts_only: bool = False, scan_volume_names: bool = False):
        if self._wd_loading:
            messagebox.showinfo("Đang chạy", "Đang có tác vụ Wikidich khác đang chạy.")
            return
        if not self.wikidich_data.get('book_ids'):
            messagebox.showinfo("Chưa có dữ liệu", "Vui lòng tải works trước.")
            return
        if sync_counts_only and self._wd_is_foreign_works():
            messagebox.showinfo("Không hỗ trợ", "Không thể chỉ đồng bộ số chương cho Works không chính chủ.", parent=self)
            return
        self._wd_load_detail_resume()
        self._wd_cancel_requested = False
        threading.Thread(
            target=self._wd_fetch_details_worker,
            args=(sync_counts_only, scan_volume_names),
            daemon=True,
        ).start()

    def _wd_fetch_details_worker(self, sync_counts_only: bool = False, scan_volume_names: bool = False):
        pythoncom.CoInitialize()
        self._wd_loading = True
        self._wd_loading_site = getattr(self, "wd_site", "wikidich")
        self._wd_cancel_requested = False
        cancelled = False
        cf_paused = False
        resume_paused = False
        scan_volume_names = bool(scan_volume_names and not self._wd_is_foreign_works())
        self.log("[Wikidich] Bắt đầu tải chi tiết/văn án...")
        try:
            if sync_counts_only:
                self._wd_set_progress("Đang đồng bộ số chương...", 0, 1)
                filtered_books = []
                if self.wd_detail_scope_var.get() == "filtered":
                    filtered_books = getattr(self, "wikidich_filtered", []) or []
                else:
                    filtered_books = [self.wikidich_data.get("books", {}).get(bid) for bid in self.wikidich_data.get("book_ids", [])]
                filtered_books = [b for b in filtered_books if b]
                if self.wd_missing_only_var.get():
                    filtered_books = [b for b in filtered_books if not b.get("summary")]
                if not filtered_books:
                    self._wd_set_progress("Không có truyện để đồng bộ", 0, 1)
                    return
                not_found = self._wd_sync_counts_from_server(filtered_books)
                self._wd_set_progress("Hoàn tất đồng bộ số chương", len(filtered_books), len(filtered_books))
                if not_found:
                    self.after(0, lambda: self._wd_handle_not_found_books(list(not_found)))
                self.after(0, lambda: self._wd_refresh_tree(getattr(self, "wikidich_filtered", [])))
                return
            session, current_user, proxies = self._wd_build_wiki_session(include_user=True)
            if not session:
                self.after(0, lambda: messagebox.showerror("Thiếu cookie", "Không đọc được cookie Wikidich từ trình duyệt tích hợp."))
                self.log("[Wikidich] Không có cookie, dừng tải chi tiết.")
                return
            current_user = self.wikidich_data.get('username') or current_user or ""
            try:
                dummy_resp = requests.Response()
                dummy_resp.request = type("Req", (), {"headers": session.headers})()
                self._wd_log_request_headers(dummy_resp, "Detail headers")
            except Exception:
                pass
            scope = self.wd_detail_scope_var.get()
            if scope == "filtered":
                filtered_books = getattr(self, "wikidich_filtered", []) or []
                target_ids = [book.get('id') for book in filtered_books if book.get('id')]
                if not target_ids:
                    self._wd_set_progress("Không có truyện khớp bộ lọc hiện tại", 0, 1)
                    self.after(0, lambda: messagebox.showinfo("Không có truyện", "Không có truyện nào khớp bộ lọc hiện tại để tải chi tiết.", parent=self))
                    self.log("[Wikidich] Không có truyện phù hợp bộ lọc để tải chi tiết.")
                    return
            else:
                target_ids = list(self.wikidich_data.get('book_ids', []))
            target_ids = list(dict.fromkeys(target_ids))
            if self.wd_missing_only_var.get():
                target_ids = [bid for bid in target_ids if not self.wikidich_data.get('books', {}).get(bid, {}).get('summary')]
            scope_target_ids = list(target_ids)
            resume_detail = self._wd_resume_details if isinstance(self._wd_resume_details, dict) else None
            total_scope = len(scope_target_ids)
            display_total = total_scope or 1
            detail_ids = list(scope_target_ids)
            detail_offset = 0
            volume_ids = list(scope_target_ids) if scan_volume_names else []
            volume_offset = 0
            resume_phase = "detail"
            if resume_detail and resume_detail.get("ids"):
                resume_ids = [bid for bid in resume_detail.get("ids", []) if bid in scope_target_ids]
                resume_phase = str(resume_detail.get("phase") or "detail").strip().lower()
                if resume_phase not in {"detail", "volume"}:
                    resume_phase = "detail"
                if resume_ids:
                    if resume_phase == "volume":
                        if scan_volume_names:
                            volume_ids = resume_ids
                            volume_offset = max(0, total_scope - len(volume_ids))
                            self.log(f"[Wikidich] Resume quét tên quyển còn {len(volume_ids)} truyện.")
                        else:
                            resume_phase = "detail"
                    else:
                        detail_ids = resume_ids
                        detail_offset = max(0, total_scope - len(detail_ids))
                        resume_phase = "detail"
                        self.log(f"[Wikidich] Resume tải chi tiết còn {len(detail_ids)} truyện.")
            if resume_phase == "volume" and not volume_ids:
                resume_phase = "detail"
            self._wd_ensure_not_cancelled()
            if total_scope == 0:
                self._wd_set_progress("Không có truyện cần tải chi tiết", 0, 1)
                self.after(0, lambda: messagebox.showinfo("Không có gì để tải", "Tất cả truyện đã có văn án/chi tiết."))
                self.log("[Wikidich] Không có truyện cần tải chi tiết.")
                return
            wiki_delay_min, wiki_delay_max = self._get_delay_range(
                'wiki_delay_min',
                'wiki_delay_max',
                DEFAULT_API_SETTINGS['wiki_delay_min'],
                DEFAULT_API_SETTINGS['wiki_delay_max']
            )
            not_found_books = []
            had_error = False
            detail_ran = False
            volume_ran = False

            if resume_phase != "volume":
                display_total = total_scope or len(detail_ids)
                self._wd_set_progress("Đang tải chi tiết...", detail_offset, display_total)
                remaining_ids = list(detail_ids)
                detail_ran = bool(detail_ids)
                for idx, bid in enumerate(detail_ids, start=1):
                    book = self.wikidich_data.get('books', {}).get(bid)
                    if not book:
                        if bid in remaining_ids:
                            remaining_ids = [x for x in remaining_ids if x != bid]
                        self._wd_save_detail_resume(remaining_ids, phase="detail")
                        continue
                    try:
                        updated = wikidich_ext.fetch_book_detail(
                            session,
                            book,
                            current_user,
                            base_url=self._wd_get_base_url(),
                            proxies=proxies,
                            skip_chapter_count=True,
                            max_retries=int(getattr(self, "api_settings", {}).get("wiki_retry_count", 5))
                        )
                        if isinstance(updated, dict):
                            updated.pop("server_lower", None)
                            updated.pop("server_lower_reason", None)
                        self.wikidich_data['books'][bid] = updated
                        self._wd_save_cache()
                    except ValueError as ve:
                        if "Book deleted" in str(ve):
                            not_found_books.append(dict(book))
                            self._wd_record_not_found(book, prompt=False)
                            had_error = True
                            try:
                                self.after(0, lambda b=dict(book): self._wd_handle_not_found_books([b]))
                            except Exception:
                                pass
                        else:
                            self.log(f"[Wikidich] Lỗi khi tải {book.get('title', bid)}: {ve}")
                            had_error = True
                    except requests.HTTPError as http_err:
                        resp_cf = getattr(http_err, "response", None)
                        if self._wd_detect_cloudflare(resp_cf):
                            cf_paused = True
                            resume_paused = True
                            self.log("[Wikidich] Bị Cloudflare khi tải chi tiết, tạm dừng.")
                            self._wd_set_progress("Tạm dừng: cần vượt Cloudflare", detail_offset + idx - 1, display_total)
                            self._wd_save_detail_resume(remaining_ids, phase="detail")
                            self._wd_pause_for_cloudflare(self._wd_get_base_url())
                            break
                        if resp_cf and resp_cf.status_code == 404:
                            not_found_books.append(dict(book))
                            self._wd_record_not_found(book, prompt=False)
                            had_error = True
                            try:
                                self.after(0, lambda b=dict(book): self._wd_handle_not_found_books([b]))
                            except Exception:
                                pass
                        else:
                            self.log(f"[Wikidich] Lỗi khi tải {book.get('title', bid)}: {http_err}")
                            had_error = True
                    except Exception as e:
                        self.log(f"[Wikidich] Lỗi khi tải {book.get('title', bid)}: {e}")
                        had_error = True
                    if cf_paused:
                        break
                    display_idx = detail_offset + idx
                    self._wd_progress_callback("detail", display_idx, display_total, f"Đang tải chi tiết {display_idx}/{display_total}")
                    if bid in remaining_ids:
                        remaining_ids = [x for x in remaining_ids if x != bid]
                    self._wd_save_detail_resume(remaining_ids, phase="detail")
                    self._wd_ensure_not_cancelled()
                    delay = random.uniform(wiki_delay_min, wiki_delay_max) if wiki_delay_max > 0 else 0
                    if delay > 0:
                        time.sleep(delay)
                if cf_paused:
                    self._wd_save_detail_resume(remaining_ids, phase="detail")
                    self._wd_save_cache()
                    return
                if scan_volume_names:
                    volume_ids = list(scope_target_ids)
                    volume_offset = 0
                    self._wd_save_detail_resume(volume_ids, phase="volume")

            if scan_volume_names and volume_ids:
                display_total = total_scope or len(volume_ids)
                volume_ran = True
                self._wd_set_progress("Đang quét tên quyển...", volume_offset, display_total)
                remaining_ids = list(volume_ids)
                for idx, bid in enumerate(volume_ids, start=1):
                    book = self.wikidich_data.get('books', {}).get(bid)
                    if not book:
                        if bid in remaining_ids:
                            remaining_ids = [x for x in remaining_ids if x != bid]
                        self._wd_save_detail_resume(remaining_ids, phase="volume")
                        continue
                    self._wd_ensure_not_cancelled()
                    volume_res = self._wd_fetch_upload_volumes(book, silent=True, session=session, proxies=proxies)
                    if volume_res.get("ok"):
                        self._wd_commit_volume_snapshot(book, volume_res, save_cache=True, refresh_ui=False)
                    else:
                        err = str(volume_res.get("error_message") or "").strip()
                        kind = str(volume_res.get("error_kind") or "").strip().lower()
                        if kind == "cloudflare":
                            cf_paused = True
                            resume_paused = True
                            self.log("[Wikidich] Bị Cloudflare khi quét tên quyển, tạm dừng.")
                            self._wd_set_progress("Tạm dừng: cần vượt Cloudflare", volume_offset + idx - 1, display_total)
                            self._wd_save_detail_resume(remaining_ids, phase="volume")
                            self._wd_pause_for_cloudflare(self._wd_get_base_url())
                            break
                        if kind == "network":
                            resume_paused = True
                            self.log(f"[Wikidich] Quét tên quyển bị lỗi mạng, tạm dừng tại {book.get('title', bid)}: {err}")
                            self._wd_set_progress("Tạm dừng: lỗi mạng khi quét tên quyển", volume_offset + idx - 1, display_total)
                            self._wd_save_detail_resume(remaining_ids, phase="volume")
                            self.after(0, lambda: messagebox.showinfo(
                                "Tạm dừng quét tên quyển",
                                "Đã gặp lỗi mạng khi quét tên quyển.\nNhấn Tải chi tiết lại để tiếp tục từ vị trí đang dở.",
                                parent=self,
                            ))
                            break
                        if err:
                            self.log(f"[Wikidich] Quét tên quyển thất bại ({book.get('title', bid)}): {err}")
                        had_error = True
                    if cf_paused or resume_paused:
                        break
                    display_idx = volume_offset + idx
                    self._wd_progress_callback("detail", display_idx, display_total, f"Đang quét tên quyển {display_idx}/{display_total}")
                    if bid in remaining_ids:
                        remaining_ids = [x for x in remaining_ids if x != bid]
                    self._wd_save_detail_resume(remaining_ids, phase="volume")
                    self._wd_ensure_not_cancelled()
                    delay = random.uniform(wiki_delay_min, wiki_delay_max) if wiki_delay_max > 0 else 0
                    if delay > 0:
                        time.sleep(delay)
                if cf_paused or resume_paused:
                    self._wd_save_detail_resume(remaining_ids, phase="volume")
                    self._wd_save_cache()
                    return

            self._wd_save_cache()
            self.after(0, self._wd_apply_filters)
            if volume_ran and detail_ran:
                ok_status = "Hoàn tất tải chi tiết + quét tên quyển"
            elif volume_ran:
                ok_status = "Hoàn tất quét tên quyển"
            else:
                ok_status = "Hoàn tất tải chi tiết"
            final_status = ok_status if not not_found_books and not had_error else "Hoàn tất (có 404/lỗi)"
            self._wd_set_progress(final_status, display_total, display_total)
            self.log(f"[Wikidich] {final_status}.")
            if not_found_books:
                self.after(0, lambda: self._wd_handle_not_found_books(list(not_found_books)))
        except WikidichCancelled:
            cancelled = True
            self.log("[Wikidich] Đã hủy tải chi tiết theo yêu cầu người dùng.")
            self._wd_mark_cancelled()
        finally:
            try:
                self._wd_save_cache()
            except Exception:
                pass
            if not cancelled and not cf_paused and not resume_paused:
                self._wd_clear_detail_resume()
            self._wd_loading = False
            self._wd_loading_site = None
            self._wd_cancel_requested = False
            pythoncom.CoUninitialize()
            self._wd_progress_running = False
            if not cancelled:
                self._wd_set_progress("Chờ thao tác...", 0, 1)

    def _wd_prompt_check_updates(self):
        filtered = list(getattr(self, "wikidich_filtered", []) or [])
        if not filtered:
            messagebox.showinfo("Chưa có dữ liệu", "Không có truyện nào đang hiển thị để kiểm tra.", parent=self)
            return
        resp = messagebox.askyesnocancel(
            "Kiểm tra cập nhật",
            "Chức năng chỉ kiểm tra các truyện đang hiển thị trong bảng hiện tại.\n"
            "Bạn phải đảm bảo số chương của các truyện hiện lại là mới nhất theo server để các tính năng hoạt động chính xác!\n\n"
            "Yes: đồng bộ lại số chương từ server (cần đăng nhập), rồi kiểm tra cập nhật và quét trạng thái truyện gốc.\n"
            "No: chỉ kiểm tra cập nhật bằng số chương hiện có, nhưng vẫn quét trạng thái truyện gốc nếu nguồn hỗ trợ.",
            parent=self
        )
        if resp is None:
            return
        self._wd_start_check_updates(sync_counts=bool(resp))

    def _wd_start_check_updates(self, sync_counts: bool = False):
        if self._wd_loading:
            messagebox.showinfo("Đang chạy", "Đang có tác vụ Wikidich khác đang chạy.")
            return
        self._wd_cancel_requested = False
        threading.Thread(target=self._wd_check_updates_worker, args=(sync_counts,), daemon=True).start()

    def _wd_check_updates_worker(self, sync_counts: bool = False):
        pythoncom.CoInitialize()
        self._wd_loading = True
        self._wd_loading_site = getattr(self, "wd_site", "wikidich")
        self._wd_cancel_requested = False
        cancelled = False
        pending_404 = []
        try:
            filtered = list(getattr(self, "wikidich_filtered", []) or [])
            if not filtered:
                self._wd_set_progress("Không có truyện để kiểm tra", 0, 1)
                return
            not_found_404 = []
            if sync_counts:
                self._wd_set_progress("Đang đồng bộ số chương...", 0, len(filtered))
                not_found_404 = self._wd_sync_counts_from_server(filtered)
                pending_404.extend(not_found_404)
            proxies = self._get_proxy_for_request('fetch_titles')
            fanqie_headers = self.api_settings.get('fanqie_headers') if isinstance(self.api_settings, dict) else {}
            fanqie_delay_min, fanqie_delay_max = self._get_delay_range(
                'fanqie_delay_min',
                'fanqie_delay_max',
                DEFAULT_API_SETTINGS['fanqie_delay_min'],
                DEFAULT_API_SETTINGS['fanqie_delay_max']
            )
            total = len(filtered)
            results = dict(self.wd_new_chapters) if isinstance(self.wd_new_chapters, dict) else {}
            chapter_cache = dict(getattr(self, "wd_new_chapter_cache", {}) or {})
            self._wd_set_progress("Đang kiểm tra cập nhật...", 0, total)

            def _apply_partial_results():
                snapshot = dict(results)
                cache_snapshot = dict(chapter_cache)
                def _ui_update():
                    self.wd_new_chapters = snapshot
                    self.wd_new_chapter_cache = cache_snapshot
                    try:
                        self._wd_refresh_tree(filtered)
                    except Exception:
                        pass
                try:
                    self.after(0, _ui_update)
                except Exception:
                    _ui_update()

            for idx, book in enumerate(filtered, start=1):
                self._wd_ensure_not_cancelled()
                book_id = book.get('id')
                diff, cache_entry = self._wd_calculate_new_chapters_with_cache(book, proxies=proxies, headers=fanqie_headers)
                if book_id:
                    if isinstance(diff, int) and diff > 0:
                        results[book_id] = diff
                        if cache_entry:
                            chapter_cache[book_id] = cache_entry
                        else:
                            chapter_cache.pop(book_id, None)
                    else:
                        results.pop(book_id, None)
                        chapter_cache.pop(book_id, None)
                origin_changed = False
                origin_info = self._wd_fetch_origin_status(book, proxies=proxies, headers=fanqie_headers)
                if isinstance(origin_info, dict):
                    origin_changed = self._wd_apply_origin_status_info(book, origin_info)
                    if book_id and isinstance(self.wikidich_data.get("books"), dict) and book_id in self.wikidich_data["books"]:
                        self._wd_apply_origin_status_info(self.wikidich_data["books"][book_id], origin_info)
                if idx == 1 or idx % 5 == 0 or idx == total:
                    if origin_changed:
                        self._wd_save_cache()
                    _apply_partial_results()
                self._wd_progress_callback("check_update", idx, total, f"Đang kiểm tra {idx}/{total}")
                self._wd_ensure_not_cancelled()
                delay = random.uniform(fanqie_delay_min, fanqie_delay_max) if fanqie_delay_max > 0 else 0
                if delay > 0:
                    time.sleep(delay)
            self.wd_new_chapters = results
            self.wd_new_chapter_cache = chapter_cache
            self._wd_save_cache()
            self.after(0, lambda: self._wd_refresh_tree(filtered))
            self._wd_set_progress("Hoàn tất kiểm tra cập nhật", total, total)
            if pending_404:
                self.after(0, lambda: self._wd_handle_not_found_books(pending_404))
        except WikidichCancelled:
            cancelled = True
            self.log("[Wikidich] Đã hủy kiểm tra cập nhật theo yêu cầu người dùng.")
            self._wd_mark_cancelled()
        except Exception as exc:
            self.log(f"[Wikidich] Lỗi khi kiểm tra cập nhật: {exc}")
            self.after(0, lambda: messagebox.showerror("Lỗi", f"Không thể kiểm tra cập nhật: {exc}", parent=self))
        finally:
            self._wd_loading = False
            self._wd_loading_site = None
            self._wd_progress_running = False
            self._wd_cancel_requested = False
            pythoncom.CoUninitialize()
            if not cancelled:
                self._wd_set_progress("Chờ thao tác...", 0, 1)

    def _wd_parse_works_search(self, html_text: str, base_url: str):
        results = []
        try:
            soup = BeautifulSoup(html_text, "html.parser")
            for info in soup.select(".book-info"):
                checkbox = info.select_one("input[name='bookId']")
                bid = checkbox.get("value", "").strip() if checkbox else ""
                if not bid:
                    continue
                title_el = info.select_one(".book-title")
                title = title_el.get_text(strip=True) if title_el else ""
                url = urljoin(base_url, title_el.get("href", "")) if title_el else ""
                author_el = info.select_one(".book-author a")
                author = author_el.get_text(strip=True) if author_el else ""
                status_el = info.select(".book-author a")
                status = ""
                if len(status_el) >= 2:
                    status = status_el[1].get_text(strip=True)
                chapter_el = info.select_one(".book-chapter-count")
                chapters = None
                if chapter_el:
                    m = re.search(r"(\d+)", chapter_el.get_text(strip=True))
                    if m:
                        try:
                            chapters = int(m.group(1))
                        except Exception:
                            chapters = None
                updated_el = info.select_one(".book-last-update")
                updated_text = updated_el.get_text(strip=True) if updated_el else ""
                updated_text = self._wd_clean_updated_text(updated_text)
                results.append({
                    "id": bid,
                    "title": title,
                    "url": url,
                    "author": author,
                    "status": status,
                    "chapters": chapters,
                    "updated_text": updated_text,
                })
        except Exception:
            return []
        return results

    def _wd_fetch_book_from_works(self, session, book: dict, user_slug: str, proxies=None):
        base_url = self._wd_get_base_url()
        raw_slug = unquote(user_slug or "")
        if not raw_slug:
            return None
        try:
            url = base_url.rstrip("/") + "/user/" + quote(raw_slug) + "/works"
            params = {"q": book.get("title", "")}
            resp = session.get(url, params=params, proxies=proxies or {}, timeout=40)
            resp.raise_for_status()
            items = self._wd_parse_works_search(resp.text, base_url)
            for item in items:
                if item.get("id") == book.get("id"):
                    return item
        except Exception as exc:
            self.log(f"[Wikidich] Lỗi sync số chương từ Works: {exc}")
        return None

    def _wd_int_or_none(self, value):
        if value in (None, ""):
            return None
        try:
            return int(value)
        except Exception:
            return None

    def _wd_merge_server_book_info(
        self,
        book: dict,
        server_info: dict,
        *,
        server_chapters=None,
        silent: bool = False,
        context: str = "Đồng bộ chương",
    ) -> dict:
        if not isinstance(book, dict):
            book = {}
        if not isinstance(server_info, dict):
            server_info = {}
        merged = dict(book)
        for key, value in server_info.items():
            if value not in (None, ""):
                merged[key] = value
        merged["server_lower"] = False
        merged.update(
            {
                "title": server_info.get("title") or book.get("title", ""),
                "url": server_info.get("url") or book.get("url", ""),
                "author": server_info.get("author") or book.get("author", ""),
                "status": server_info.get("status") or book.get("status", ""),
                "updated_text": server_info.get("updated_text") or book.get("updated_text", ""),
            }
        )

        current_chapters = self._wd_int_or_none(book.get("chapters")) or 0
        server_chapters_int = self._wd_int_or_none(server_chapters)
        if server_chapters_int is None:
            server_chapters_int = self._wd_int_or_none(server_info.get("chapters"))

        cur_upd = self._wd_clean_updated_text(book.get("updated_text") or "")
        new_upd = self._wd_clean_updated_text(server_info.get("updated_text") or merged.get("updated_text") or "")
        cur_ts = self._wd_date_to_ts(cur_upd)
        new_ts = self._wd_date_to_ts(new_upd)

        lower_count = server_chapters_int is not None and server_chapters_int < current_chapters
        lower_date = bool(cur_ts and new_ts and new_ts < cur_ts)
        overwrite_lower = False
        if (lower_count or lower_date) and not silent:
            overwrite_lower = self._wd_confirm_server_lower_overwrite(
                book,
                server_chapters_int,
                new_upd,
                context=context,
                lower_count=lower_count,
                lower_date=lower_date,
            )

        if server_chapters_int is not None:
            if lower_count and not overwrite_lower:
                merged["chapters"] = current_chapters
                merged["server_lower"] = True
            else:
                merged["chapters"] = server_chapters_int

        if lower_date and not overwrite_lower:
            merged["updated_text"] = book.get("updated_text", "")
            merged["server_lower"] = True
        elif new_upd:
            merged["updated_text"] = new_upd

        if merged.get("server_lower"):
            merged["server_lower_reason"] = "Server < local"
        else:
            merged.pop("server_lower_reason", None)
        return merged

    def _wd_confirm_server_lower_overwrite(
        self,
        book: dict,
        server_chapters,
        server_updated: str,
        *,
        context: str,
        lower_count: bool,
        lower_date: bool,
    ) -> bool:
        local_chapters = self._wd_int_or_none((book or {}).get("chapters")) or 0
        server_chapters_text = "" if server_chapters is None else str(server_chapters)
        local_updated = self._wd_clean_updated_text((book or {}).get("updated_text") or "") or "(trống)"
        server_updated_text = self._wd_clean_updated_text(server_updated or "") or "(trống)"
        reasons = []
        if lower_count:
            reasons.append("số chương server nhỏ hơn local")
        if lower_date:
            reasons.append("ngày cập nhật server cũ hơn local")
        title = str((book or {}).get("title") or (book or {}).get("id") or "truyện").strip()
        msg = (
            f"{context} phát hiện dữ liệu Wikidich của '{title}' thấp hơn local:\n\n"
            f"- Local: {local_chapters} chương, cập nhật {local_updated}\n"
            f"- Server: {server_chapters_text or '(không rõ)'} chương, cập nhật {server_updated_text}\n\n"
            f"Lý do: {', '.join(reasons)}.\n\n"
            "Bạn có muốn ghi đè local bằng dữ liệu server không?\n"
            "Chọn Không sẽ giữ local và tiếp tục tô màu cam để nhắc kiểm tra."
        )

        def _ask():
            return messagebox.askyesno("Server nhỏ hơn local", msg, parent=self)

        if threading.current_thread() is threading.main_thread():
            return bool(_ask())
        return bool(self._wd_sync_prompt(_ask))

    def _wd_sync_counts_from_server(self, books: list, silent: bool = False):
        not_found = []
        session, current_user, proxies = self._wd_build_wiki_session(include_user=True)
        if not session or not current_user:
            if not silent:
                self.after(0, lambda: messagebox.showerror("Thiếu cookie", "Không đọc được cookie Wikidich để đồng bộ số chương.", parent=self))
            else:
                self.log("[Wikidich] Không đọc được cookie để đồng bộ số chương (auto mode).")
            return []
        total = len(books)
        wiki_delay_min, wiki_delay_max = self._get_delay_range(
            'wiki_delay_min',
            'wiki_delay_max',
            DEFAULT_API_SETTINGS['wiki_delay_min'],
            DEFAULT_API_SETTINGS['wiki_delay_max']
        )
        for idx, book in enumerate(books, start=1):
            self._wd_ensure_not_cancelled()
            bid = book.get("id")
            updated_info = self._wd_fetch_book_from_works(session, book, current_user, proxies=proxies)
            if updated_info:
                try:
                    current_chapters = int(book.get("chapters") or 0)
                except Exception:
                    current_chapters = 0
                server_chapters = updated_info.get("chapters")
                if server_chapters is None:
                    try:
                        detail_counts = wikidich_ext.fetch_book_detail(
                            session,
                            book,
                            current_user,
                            base_url=self._wd_get_base_url(),
                            proxies=proxies,
                            skip_chapter_count=False,
                            max_retries=int(getattr(self, "api_settings", {}).get("wiki_retry_count", 5))
                        )
                        if isinstance(detail_counts, dict) and detail_counts.get("chapters") is not None:
                            server_chapters = detail_counts.get("chapters")
                            updated_info["chapters"] = server_chapters
                            if detail_counts.get("updated_text"):
                                updated_info["updated_text"] = detail_counts.get("updated_text")
                    except ValueError as ve:
                        if "redirected to home" in str(ve):
                             not_found.append(dict(book))
                             self._wd_record_not_found(book, prompt=False)
                             continue
                    except ValueError as ve:
                        if "redirected to home" in str(ve):
                             not_found.append(dict(book))
                             self._wd_record_not_found(book, prompt=False)
                             continue
                    except Exception as exc:
                        self.log(f"[SyncCounts] Fallback detail when chapters missing thất bại: {exc}")
                try:
                    self.log(f"[SyncCounts] {book.get('title', bid)}: local={current_chapters} server={server_chapters}")
                except Exception:
                    pass
                merged = self._wd_merge_server_book_info(
                    book,
                    updated_info,
                    server_chapters=server_chapters,
                    silent=silent,
                    context="Đồng bộ chương",
                )
                if bid:
                    # cập nhật in-place để giữ tham chiếu danh sách đang hiển thị
                    if isinstance(self.wikidich_data.get("books"), dict) and bid in self.wikidich_data["books"]:
                        book_obj = self.wikidich_data["books"][bid]
                        book_obj.clear()
                        book_obj.update(merged)
                        merged = book_obj
                    self.wikidich_data["books"][bid] = merged
                self._wd_save_cache()
            else:
                try:
                    fallback = wikidich_ext.fetch_book_detail(
                        session,
                        book,
                        current_user,
                        base_url=self._wd_get_base_url(),
                        proxies=proxies,
                        skip_chapter_count=False,
                        max_retries=int(getattr(self, "api_settings", {}).get("wiki_retry_count", 5))
                    )
                    if bid:
                        fallback = self._wd_merge_server_book_info(
                            book,
                            fallback,
                            silent=silent,
                            context="Đồng bộ chương",
                        )
                        # cập nhật in-place
                        if isinstance(self.wikidich_data.get("books"), dict) and bid in self.wikidich_data["books"]:
                            book_obj = self.wikidich_data["books"][bid]
                            book_obj.clear()
                            book_obj.update(fallback)
                            fallback = book_obj
                        self.wikidich_data["books"][bid] = fallback
                    self.log(f"[Wikidich] Fallback lấy chi tiết + chương cho {book.get('title','')}")
                    self._wd_save_cache()
                except ValueError as ve:
                    if "Book deleted" in str(ve):
                        not_found.append(dict(book))
                        self._wd_record_not_found(book, prompt=False)
                        if not silent:
                            try:
                                self.after(0, lambda b=dict(book): self._wd_handle_not_found_books([b]))
                            except Exception:
                                pass
                        continue
                    self.log(f"[Wikidich] Lỗi fallback {book.get('title','')}: {ve}")
                except requests.HTTPError as http_err:
                    if getattr(http_err, "response", None) and http_err.response.status_code == 404:
                        not_found.append(dict(book))
                        self._wd_record_not_found(book, prompt=False)
                    else:
                        self.log(f"[Wikidich] Lỗi fallback detail {book.get('title','')}: {http_err}")
                except Exception as exc:
                    if "redirected to home" in str(exc):
                         not_found.append(dict(book))
                         self._wd_record_not_found(book, prompt=False)
                    else:
                         self.log(f"[Wikidich] Lỗi fallback detail {book.get('title','')}: {exc}")
            self._wd_progress_callback("check_update", idx, total, f"Đồng bộ {idx}/{total}")
            delay = random.uniform(wiki_delay_min, wiki_delay_max) if wiki_delay_max > 0 else 0
            if delay > 0:
                time.sleep(delay)
        self._wd_save_cache()
        self.after(0, lambda: self._wd_refresh_tree(getattr(self, "wikidich_filtered", [])))
        return not_found

    def _wd_record_not_found(self, book: dict, prompt: bool = True):
        if not book:
            return
        bid = book.get("id")
        if not isinstance(self.wd_not_found, list):
            self.wd_not_found = []
        if bid and isinstance(self.wikidich_data.get("books"), dict) and bid in self.wikidich_data["books"]:
            self.wikidich_data["books"][bid]["deleted_404"] = True
        # ghi nhận trực tiếp vào danh sách đang hiển thị để tô đỏ ngay
        try:
            if getattr(self, "wikidich_filtered", None):
                for obj in self.wikidich_filtered:
                    if obj.get("id") == bid:
                        obj["deleted_404"] = True
        except Exception:
            pass
        already = False
        for item in self.wd_not_found:
            if bid and item.get("id") == bid:
                already = True
                break
            if not bid and item.get("title") == book.get("title"):
                already = True
                break
        if not already:
            self.wd_not_found.append({
                "id": bid,
                "title": book.get("title"),
                "url": book.get("url"),
            })
        try:
            self.log(f"[Wikidich] Đánh dấu 404 cho '{book.get('title', bid)}'")
        except Exception:
            pass
        def _refresh():
            try:
                if getattr(self, "wikidich_filtered", None) is not None:
                    self._wd_refresh_tree(self.wikidich_filtered)
                else:
                    self._wd_apply_filters()
                if getattr(self, "wd_selected_book", None) and self.wd_selected_book.get("id") == bid:
                    self._wd_show_detail(self.wd_selected_book)
            except Exception:
                pass
        try:
            self.after(0, _refresh)
        except Exception:
            _refresh()
        self.save_config()
        if prompt:
            try:
                if not getattr(self, "_wd_not_found_prompting", False):
                    self.after(0, lambda: self._wd_handle_not_found_books([book]))
            except Exception:
                self._wd_handle_not_found_books([book])

    def _wd_prompt_stored_not_found(self):
        if getattr(self, "_wd_not_found_prompted", False):
            return
        self._wd_not_found_prompted = True
        if isinstance(self.wd_not_found, list) and self.wd_not_found:
            self._wd_handle_not_found_books(list(self.wd_not_found))

    def _wd_handle_not_found_books(self, books: list):
        if not books:
            return
        if getattr(self, "_wd_not_found_prompting", False):
            return
        self._wd_not_found_prompting = True
        try:
            try:
                self.log(f"[Wikidich] Cảnh báo 404 cho {len(books)} truyện.")
            except Exception:
                pass
            # Lưu ngay vào danh sách 404 và config để đánh dấu cờ đỏ
            try:
                for b in books:
                    self._wd_record_not_found(b, prompt=False)
            except Exception:
                pass
            try:
                # làm mới bảng để tô đỏ ngay
                if getattr(self, "wikidich_filtered", None) is not None:
                    self._wd_refresh_tree(self.wikidich_filtered)
            except Exception:
                pass

            titles = [b.get("title") or b.get("id") for b in books]
            msg = (
                "Có vẻ những truyện sau trả về 404 (có thể đã bị xóa):\n- "
                + "\n- ".join(titles)
                + "\n\nĐã đánh dấu đỏ trong danh sách. Xóa khỏi app?\n(Double-click một truyện trong danh sách để mở trong trình duyệt theo cài đặt.)"
            )

            def _open_browser(event=None):
                try:
                    sel = listbox.curselection()
                    if not sel:
                        return
                    idx = sel[0]
                    book = books[idx]
                    url = self._wd_normalize_url_for_site(book.get("url", ""))
                    self._wd_open_link(url)
                except Exception:
                    pass

            resp = messagebox.askyesnocancel("Truyện 404?", msg, parent=self)
            if resp is None:
                return
            if resp:
                for b in books:
                    bid = b.get("id")
                    if bid and isinstance(self.wikidich_data.get("books"), dict):
                        self.wikidich_data["books"].pop(bid, None)
                    try:
                        if bid and bid in (self.wikidich_data.get("book_ids") or []):
                            self.wikidich_data["book_ids"] = [x for x in self.wikidich_data["book_ids"] if x != bid]
                    except Exception:
                        pass
                    try:
                        self.wd_not_found = [
                            x for x in self.wd_not_found
                            if x.get("id") != bid and (not bid or x.get("title") != b.get("title"))
                        ]
                    except Exception:
                        pass
                self._wd_save_cache()
                self.save_config()
                self._wd_apply_filters()
            else:
                win = tk.Toplevel(self)
                self._apply_window_icon(win)
                win.title("Danh sách 404 (double-click để mở)")
                win.geometry("420x320")
                frame = ttk.Frame(win, padding=10)
                frame.pack(fill="both", expand=True)
                listbox = tk.Listbox(frame)
                listbox.pack(fill="both", expand=True)
                for t in titles:
                    listbox.insert(tk.END, t)
                listbox.bind("<Double-Button-1>", _open_browser)

                def _on_close():
                    self._wd_not_found_prompting = False
                    win.destroy()
                win.protocol("WM_DELETE_WINDOW", _on_close)
        finally:
            self._wd_not_found_prompting = False
            self.save_config()

    def _wd_get_autoupdate_scope(self):
        site = (getattr(self, "wd_site", "wikidich") or "wikidich").strip().lower()
        profile = "Profile 1"
        try:
            if hasattr(self, "wd_profile_var"):
                profile = (self.wd_profile_var.get() or "Profile 1").strip() or "Profile 1"
        except Exception:
            profile = "Profile 1"
        safe_site = re.sub(r"[^a-z0-9_-]+", "_", site)
        safe_profile = self._wd_profile_safe_name(profile) if hasattr(self, "_wd_profile_safe_name") else re.sub(r"[^A-Za-z0-9_-]+", "_", profile)
        if not safe_profile:
            safe_profile = "Profile_1"
        return site, profile, safe_site, safe_profile

    def _wd_get_autoupdate_state_path(self, site: Optional[str] = None, profile: Optional[str] = None) -> str:
        site_val = (site or getattr(self, "wd_site", "wikidich") or "wikidich").strip().lower()
        safe_site = re.sub(r"[^a-z0-9_-]+", "_", site_val)
        profile_val = (profile or (self.wd_profile_var.get() if hasattr(self, "wd_profile_var") else "Profile 1") or "Profile 1").strip()
        safe_profile = self._wd_profile_safe_name(profile_val) if hasattr(self, "_wd_profile_safe_name") else re.sub(r"[^A-Za-z0-9_-]+", "_", profile_val)
        if not safe_profile:
            safe_profile = "Profile_1"
        return os.path.join(BASE_DIR, "local", f"wd_autoupdate_{safe_site}_{safe_profile}.json")

    def _wd_get_autoupdate_marked_ids(self) -> set:
        raw = getattr(self, "_wd_autoupdate_marked_ids", []) or []
        if not isinstance(raw, (list, tuple, set)):
            return set()
        out = set()
        for item in raw:
            try:
                bid = str(item).strip()
            except Exception:
                bid = ""
            if bid:
                out.add(bid)
        return out

    def _wd_get_autoupdate_history_entries(self) -> list:
        raw = getattr(self, "_wd_autoupdate_history_entries", []) or []
        if isinstance(raw, list):
            return raw
        return []

    def _wd_normalize_icon_warning_files(self, files: list) -> list:
        normalized = []
        if not isinstance(files, (list, tuple)):
            return normalized
        seen = set()
        for item in files:
            if not isinstance(item, dict):
                continue
            path = str(item.get("path") or "").strip()
            if not path:
                continue
            key = os.path.normcase(os.path.normpath(path))
            if key in seen:
                continue
            seen.add(key)
            entry = {
                "path": path,
                "name": str(item.get("name") or os.path.basename(path) or path),
                "reason": str(item.get("reason") or "").strip(),
                "raw_title": str(item.get("raw_title") or "").strip(),
                "samples": [str(x) for x in (item.get("samples") or []) if str(x).strip()][:3],
            }
            try:
                entry["num"] = int(item.get("num") or 0)
            except Exception:
                entry["num"] = 0
            try:
                entry["order"] = int(item.get("order") or 0)
            except Exception:
                entry["order"] = 0
            try:
                entry["four_byte"] = int(item.get("four_byte") or 0)
            except Exception:
                entry["four_byte"] = 0
            try:
                entry["emoji"] = int(item.get("emoji") or 0)
            except Exception:
                entry["emoji"] = 0
            normalized.append(entry)
        return normalized

    def _wd_mark_autoupdate_history_warning_fixed(self, item: dict, default_message: str = ""):
        if not isinstance(item, dict):
            return
        current_message = str(item.get("message") or "").strip()
        warning_message = str(item.get("warning_message") or "").strip()
        clean_message = current_message
        if warning_message:
            clean_message = clean_message.replace(f" Cảnh báo: {warning_message}", "").strip()
            clean_message = clean_message.replace(f"Cảnh báo: {warning_message}", "").strip()
        if "Cảnh báo:" in clean_message:
            clean_message = clean_message.split("Cảnh báo:", 1)[0].strip()
        if not clean_message:
            clean_message = default_message or "Đã đánh dấu sửa xong cảnh báo UTF-8/icon."
        item["message"] = clean_message[:500]
        item.pop("warning", None)
        item.pop("warning_message", None)
        item.pop("warning_files", None)
        item["warning_resolved"] = True
        self._wd_save_autoupdate_state()

    def _wd_decode_upload_text_file(self, path: str) -> str:
        with open(path, "rb") as f:
            raw = f.read()
        for enc in ("utf-8-sig", "utf-16", "gb18030", "utf-8"):
            try:
                return raw.decode(enc)
            except Exception:
                continue
        return raw.decode("utf-8", errors="replace")

    def _wd_history_entry_target_chapter_number(self, history_item: dict, entry: dict, queue_index: int) -> int:
        num = self._wd_int_or_none((entry or {}).get("num"))
        if num and num > 0:
            return num
        base = self._wd_int_or_none((history_item or {}).get("wiki_chapters_before")) or 0
        order = self._wd_int_or_none((entry or {}).get("order")) or (queue_index + 1)
        return base + order if base and order else 0

    def _wd_start_history_repair_flow(self, history_item: dict, parent_win=None, refresh_callback=None, sync_callback=None):
        if not isinstance(history_item, dict):
            return
        bid = str(history_item.get("book_id") or "").strip()
        site = str(history_item.get("site") or "").strip().lower()
        if site in ("wikidich", "koanchay"):
            self._wd_show_site_tab(site)
        books = self.wikidich_data.get("books", {}) if isinstance(self.wikidich_data, dict) else {}
        book = books.get(bid) if isinstance(books, dict) else None
        if not isinstance(book, dict):
            messagebox.showerror("Không tìm thấy truyện", "Không tìm thấy truyện này trong dữ liệu local.", parent=parent_win or self)
            return
        entries = self._wd_normalize_icon_warning_files(history_item.get("warning_files") or [])
        if not entries:
            messagebox.showerror("Thiếu file lỗi", "Bản ghi này không có danh sách file lỗi để sửa ngay.", parent=parent_win or self)
            return
        self.wd_selected_book = book
        self._wd_show_detail(book)
        self._wd_select_tree_item(bid)
        self._wd_history_repair_flow = {
            "book_id": bid,
            "book": book,
            "history_item": history_item,
            "entries": entries,
            "index": 0,
            "editing": False,
            "parent": parent_win,
            "refresh_callback": refresh_callback,
            "sync_callback": sync_callback,
        }
        self._wd_open_chapter_list()

    def _wd_continue_history_repair_after_chapters(self):
        flow = getattr(self, "_wd_history_repair_flow", None)
        if not isinstance(flow, dict) or flow.get("editing"):
            return
        selected = getattr(self, "wd_selected_book", None) or {}
        if str(selected.get("id") or "") != str(flow.get("book_id") or ""):
            return
        self._wd_open_history_repair_current()

    def _wd_open_history_repair_current(self):
        flow = getattr(self, "_wd_history_repair_flow", None)
        if not isinstance(flow, dict) or flow.get("editing"):
            return
        entries = flow.get("entries") or []
        idx = int(flow.get("index") or 0)
        if idx >= len(entries):
            self._wd_finish_history_repair_flow()
            return
        entry = entries[idx]
        target_num = self._wd_history_entry_target_chapter_number(flow.get("history_item") or {}, entry, idx)
        chapter = None
        chapter_iid = None
        for iid, ch in getattr(self, "_wd_chapter_data", []) or []:
            try:
                ch_num = int(ch.get("number") or 0)
            except Exception:
                ch_num = 0
            if target_num and ch_num == target_num:
                chapter = ch
                chapter_iid = iid
                break
        if not chapter:
            messagebox.showerror(
                "Không tìm thấy chương",
                f"Không tìm thấy chương #{target_num or '?'} trong DS Chương. Cửa sổ DS Chương vẫn giữ nguyên để bạn tự xử lý.",
                parent=flow.get("parent") or self._wd_chapter_win or self,
            )
            self._wd_history_repair_flow = None
            return
        tree = getattr(self, "_wd_chapter_tree", None)
        if tree and chapter_iid:
            try:
                tree.selection_set(chapter_iid)
                tree.focus(chapter_iid)
                tree.see(chapter_iid)
            except Exception:
                pass
        path = str(entry.get("path") or "")
        if not path or not os.path.isfile(path):
            messagebox.showerror("Không tìm thấy file", f"File lỗi không còn tồn tại:\n{path}", parent=flow.get("parent") or self)
            self._wd_history_repair_flow = None
            return
        try:
            content = self._wd_decode_upload_text_file(path)
        except Exception as exc:
            messagebox.showerror("Không đọc được file", f"Không đọc được file lỗi:\n{path}\n\n{exc}", parent=flow.get("parent") or self)
            self._wd_history_repair_flow = None
            return
        title = str(entry.get("raw_title") or "").strip()
        if not title:
            for line in content.splitlines():
                if line.strip():
                    title = line.strip()
                    break
        url = (self._wd_normalize_url_for_site(chapter.get("url")) or "").split("#")[0]
        if not url:
            messagebox.showerror("Thiếu link chương", "Không tìm thấy link chương để mở sửa.", parent=flow.get("parent") or self)
            self._wd_history_repair_flow = None
            return
        flow["editing"] = True
        edit_url = url.rstrip("/") + "/chinh-sua"
        self._wd_open_edit_modal(
            chapter,
            edit_url,
            prefill_title=title or None,
            prefill_content=content,
            on_saved=self._wd_on_history_repair_saved,
        )

    def _wd_on_history_repair_saved(self, _chapter: dict, edit_win):
        flow = getattr(self, "_wd_history_repair_flow", None)
        if not isinstance(flow, dict):
            return
        try:
            if edit_win and edit_win.winfo_exists():
                edit_win.destroy()
        except Exception:
            pass
        flow["index"] = int(flow.get("index") or 0) + 1
        flow["editing"] = False
        if flow["index"] >= len(flow.get("entries") or []):
            self._wd_finish_history_repair_flow()
            return
        self.after(120, self._wd_open_history_repair_current)

    def _wd_finish_history_repair_flow(self):
        flow = getattr(self, "_wd_history_repair_flow", None)
        if not isinstance(flow, dict):
            return
        item = flow.get("history_item")
        self._wd_mark_autoupdate_history_warning_fixed(item, default_message="Đã sửa xong các chương cảnh báo UTF-8/icon.")
        refresh_cb = flow.get("refresh_callback")
        sync_cb = flow.get("sync_callback")
        self._wd_history_repair_flow = None
        if callable(refresh_cb):
            refresh_cb()
        if callable(sync_cb):
            sync_cb()
        messagebox.showinfo("Sửa xong", "Đã lưu hết các chương có cảnh báo trong bản ghi này.", parent=flow.get("parent") or self)

    def _wd_prune_autoupdate_history(self, max_days: int = 30, persist: bool = True):
        history = self._wd_get_autoupdate_history_entries()
        if not history:
            self._wd_autoupdate_history_entries = []
            if persist:
                self._wd_save_autoupdate_state()
            return
        keep_days = max(1, int(max_days or 30))
        cutoff = (datetime.now() - timedelta(days=keep_days - 1)).date()
        pruned = []
        for item in history:
            if not isinstance(item, dict):
                continue
            date_text = str(item.get("date") or "").strip()
            keep = False
            if date_text:
                try:
                    dt = datetime.strptime(date_text, "%Y-%m-%d").date()
                    keep = dt >= cutoff
                except Exception:
                    keep = False
            if keep:
                pruned.append(item)
        self._wd_autoupdate_history_entries = pruned
        if persist:
            self._wd_save_autoupdate_state()

    def _wd_load_autoupdate_state(self):
        path = self._wd_get_autoupdate_state_path()
        loaded = {}
        try:
            if os.path.isfile(path):
                with open(path, "r", encoding="utf-8") as f:
                    loaded = json.load(f) or {}
        except Exception as exc:
            self.log(f"[Wikidich][AutoUpdate] Không đọc được state: {exc}")
            loaded = {}
        marked = []
        for item in (loaded.get("marked_ids") or []):
            try:
                bid = str(item).strip()
            except Exception:
                bid = ""
            if bid and bid not in marked:
                marked.append(bid)
        history_entries = []
        for item in (loaded.get("history_entries") or []):
            if isinstance(item, dict):
                history_entries.append(dict(item))
        self._wd_autoupdate_marked_ids = marked
        self._wd_autoupdate_history_entries = history_entries
        self._wd_prune_autoupdate_history(max_days=30, persist=False)

    def _wd_save_autoupdate_state(self):
        path = self._wd_get_autoupdate_state_path()
        payload = {
            "version": int(getattr(self, "_wd_autoupdate_version", 1) or 1),
            "marked_ids": sorted(self._wd_get_autoupdate_marked_ids()),
            "history_entries": list(self._wd_get_autoupdate_history_entries()),
        }
        try:
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, "w", encoding="utf-8") as f:
                json.dump(payload, f, ensure_ascii=False, indent=2)
        except Exception as exc:
            self.log(f"[Wikidich][AutoUpdate] Không lưu được state: {exc}")

    def _wd_append_autoupdate_history(
        self,
        entries: list,
        replace_date: Optional[str] = None,
        replace_book_ids: Optional[list] = None,
    ):
        if not entries:
            return
        history = list(self._wd_get_autoupdate_history_entries())
        if replace_date:
            target = str(replace_date).strip()
            if replace_book_ids:
                replace_ids = {str(x).strip() for x in replace_book_ids if str(x).strip()}
                history = [
                    item for item in history
                    if not (
                        str((item or {}).get("date") or "").strip() == target
                        and str((item or {}).get("book_id") or "").strip() in replace_ids
                    )
                ]
            else:
                history = [
                    item for item in history
                    if str((item or {}).get("date") or "").strip() != target
                ]
        for item in entries:
            if isinstance(item, dict):
                history.append(dict(item))
        self._wd_autoupdate_history_entries = history
        self._wd_prune_autoupdate_history(max_days=30, persist=False)
        self._wd_save_autoupdate_state()

    def _wd_append_manual_upload_history(
        self,
        book: dict,
        parsed_files: list,
        upload_res: dict,
        *,
        source: str = "manual_edit",
        warning_info: Optional[dict] = None,
        wiki_chapters_before: int = 0,
    ):
        if not isinstance(book, dict) or not upload_res or not upload_res.get("ok"):
            return
        now = datetime.now()
        site, profile, _safe_site, _safe_profile = self._wd_get_autoupdate_scope()
        source_key = (source or "manual_edit").strip()
        source_label = "Auto Update tay" if source_key == "manual_auto_update" else "Chỉnh sửa tay"
        uploaded_count = int(upload_res.get("uploaded_count") or len(parsed_files or []) or 0)
        new_before = 0
        bid = str(book.get("id") or "").strip()
        try:
            new_before = int((self.wd_new_chapters or {}).get(bid, 0) or 0)
        except Exception:
            new_before = 0
        warning_info = warning_info or {}
        warning_type = ""
        warning_message = ""
        warning_files = []
        if warning_info.get("has_warning"):
            warning_type = str(warning_info.get("warning") or "upload_text_encoding_or_icon")
            warning_message = str(warning_info.get("message") or "Có file không phải UTF-8 hoặc có ký tự 4-byte.")
            warning_files = self._wd_normalize_icon_warning_files(warning_info.get("files") or [])
        item = {
            "run_id": now.strftime("manual-%Y%m%d%H%M%S%f"),
            "date": now.strftime("%Y-%m-%d"),
            "time": now.strftime("%H:%M:%S"),
            "site": site,
            "profile": profile,
            "book_id": bid,
            "title": str(book.get("title") or bid),
            "result": "success",
            "message": f"{source_label}: upload thành công.",
            "new_before": new_before,
            "uploaded_count": uploaded_count,
            "manual": True,
            "source": source_key,
            "wiki_chapters_before": int(wiki_chapters_before or 0),
        }
        if warning_type:
            item["warning"] = warning_type
            item["warning_message"] = warning_message[:500]
            item["message"] = f"{item['message']} Cảnh báo: {warning_message}"[:500]
        if warning_files:
            item["warning_files"] = warning_files
        self._wd_append_autoupdate_history([item])

    def _wd_get_autoupdate_candidates(self) -> list:
        candidates = []
        filtered = list(getattr(self, "wikidich_filtered", []) or [])
        new_map = getattr(self, "wd_new_chapters", {}) or {}
        seen = set()
        for book in filtered:
            if not isinstance(book, dict):
                continue
            bid = str(book.get("id") or "").strip()
            if not bid or bid in seen:
                continue
            seen.add(bid)
            new_val = new_map.get(bid)
            if not isinstance(new_val, int) or new_val <= 1:
                continue
            if not self._wd_get_fanqie_link(book):
                continue
            candidates.append({
                "id": bid,
                "book": book,
                "title": book.get("title", ""),
                "chapters": book.get("chapters"),
                "new": new_val,
            })
        return candidates

    def _wd_get_today_autoupdate_pending_ids(self) -> list:
        today = datetime.now().strftime("%Y-%m-%d")
        history = list(self._wd_get_autoupdate_history_entries())
        latest_by_book = {}
        for idx, item in enumerate(history):
            if not isinstance(item, dict):
                continue
            day = str(item.get("date") or "").strip()
            if day != today:
                continue
            bid = str(item.get("book_id") or "").strip()
            if not bid:
                continue
            result = str(item.get("result") or "").strip().lower()
            latest_by_book[bid] = (idx, result)
        pending = []
        for bid, (_idx, result) in sorted(latest_by_book.items(), key=lambda kv: kv[1][0]):
            if result != "success":
                pending.append(bid)
        return pending

    def _wd_update_auto_menu_state(self):
        menu = getattr(self, "wd_auto_menu", None)
        if not menu:
            return
        foreign = self._wd_is_foreign_works()
        marked_count = len(self._wd_get_autoupdate_marked_ids())
        continue_count = len(self._wd_get_today_autoupdate_pending_ids())
        mark_state = tk.NORMAL
        auto_state = tk.NORMAL if (not foreign and marked_count > 0) else tk.DISABLED
        continue_state = tk.NORMAL if (not foreign and continue_count > 0) else tk.DISABLED
        try:
            menu.entryconfig("Đánh dấu", state=mark_state)
        except Exception:
            pass
        try:
            menu.entryconfig("Tự động", state=auto_state)
        except Exception:
            pass
        try:
            menu.entryconfig("Tiếp tục", state=continue_state)
        except Exception:
            pass
        try:
            menu.entryconfig("Lịch sử", state=tk.NORMAL)
        except Exception:
            pass

    def _wd_open_auto_mark_dialog(self):
        candidates = self._wd_get_autoupdate_candidates()
        candidate_map = {str(item.get("id") or ""): item for item in candidates if isinstance(item, dict)}
        marked_ids = sorted(self._wd_get_autoupdate_marked_ids())
        marked_set = set(marked_ids)
        books_map = self.wikidich_data.get("books", {}) if isinstance(self.wikidich_data, dict) else {}
        new_map = getattr(self, "wd_new_chapters", {}) or {}
        rows = []
        seen = set()

        # Ưu tiên gợi ý từ bảng hiện tại (new > 1 + có fanqie), luôn để ở đầu và mặc định chưa tích.
        for item in candidates:
            bid = str(item.get("id") or "").strip()
            if not bid or bid in seen or bid in marked_set:
                continue
            seen.add(bid)
            rows.append(
                {
                    "id": bid,
                    "title": str(item.get("title") or ""),
                    "chapters": item.get("chapters"),
                    "new": item.get("new"),
                    "checked": False,
                }
            )

        # Giữ các truyện đã đánh dấu để user có thể bỏ tích/xóa mark khi cần.
        for bid in marked_ids:
            if not bid or bid in seen:
                continue
            seen.add(bid)
            book = books_map.get(bid) if isinstance(books_map, dict) else None
            candidate = candidate_map.get(bid) if isinstance(candidate_map, dict) else None
            title = ""
            chapters = ""
            if isinstance(book, dict):
                title = str(book.get("title") or "")
                chapters = book.get("chapters")
            elif isinstance(candidate, dict):
                title = str(candidate.get("title") or "")
                chapters = candidate.get("chapters")
            if not title:
                title = f"[{bid}] (không còn trong bảng hiện tại)"
            new_val = None
            try:
                new_val = int(new_map.get(bid, 0) or 0)
            except Exception:
                new_val = 0
            rows.append(
                {
                    "id": bid,
                    "title": title,
                    "chapters": chapters,
                    "new": new_val if new_val > 0 else "",
                    "checked": True,
                }
            )

        if not rows:
            messagebox.showinfo(
                "Đánh dấu Auto Update",
                "Không có truyện trong danh sách hiện tại.\n"
                "- Truyện gợi ý: cần New > 1 và có link Fanqie.\n"
                "- Truyện đã đánh dấu: chưa có trong scope hiện tại.",
                parent=self,
            )
            return
        win = tk.Toplevel(self)
        self._apply_window_icon(win)
        win.title("Đánh dấu Auto Update")
        win.geometry("880x520")
        win.columnconfigure(0, weight=1)
        win.rowconfigure(1, weight=1)

        ttk.Label(
            win,
            text=(
                "Các truyện gợi ý (New > 1 + Fanqie) được thêm lên đầu và mặc định chưa tích. "
                "Áp dụng sẽ thay thế toàn bộ danh sách đánh dấu hiện tại."
            ),
            anchor="w",
            justify="left",
        ).grid(row=0, column=0, sticky="ew", padx=10, pady=(10, 6))

        table_frame = ttk.Frame(win)
        table_frame.grid(row=1, column=0, sticky="nsew", padx=10, pady=(0, 8))
        table_frame.columnconfigure(0, weight=1)
        table_frame.rowconfigure(0, weight=1)

        cols = ("pick", "id", "title", "chapters", "new")
        tree = ttk.Treeview(table_frame, columns=cols, show="headings", selectmode="browse")
        tree.heading("pick", text="Chọn")
        tree.heading("id", text="ID")
        tree.heading("title", text="Tên truyện")
        tree.heading("chapters", text="Số chương wiki")
        tree.heading("new", text="Chương mới")
        tree.column("pick", width=70, anchor="center")
        tree.column("id", width=90, anchor="w")
        tree.column("title", width=460, anchor="w")
        tree.column("chapters", width=120, anchor="center")
        tree.column("new", width=120, anchor="center")
        tree.grid(row=0, column=0, sticky="nsew")
        y_scroll = ttk.Scrollbar(table_frame, orient="vertical", command=tree.yview)
        tree.configure(yscrollcommand=y_scroll.set)
        y_scroll.grid(row=0, column=1, sticky="ns")

        selected_ids = set()
        row_to_bid = {}
        for item in rows:
            bid = item["id"]
            chapters = item.get("chapters")
            chapters_text = str(chapters) if chapters not in (None, "") else ""
            if item.get("checked"):
                selected_ids.add(bid)
            mark_text = "☑" if bid in selected_ids else "☐"
            iid = tree.insert("", "end", values=(mark_text, bid, item.get("title", ""), chapters_text, str(item.get("new", ""))))
            row_to_bid[iid] = bid

        def _render_row(iid):
            bid = row_to_bid.get(iid)
            if not bid:
                return
            vals = list(tree.item(iid, "values") or ())
            if len(vals) < 5:
                return
            vals[0] = "☑" if bid in selected_ids else "☐"
            tree.item(iid, values=tuple(vals))

        def _toggle_row(iid):
            bid = row_to_bid.get(iid)
            if not bid:
                return
            if bid in selected_ids:
                selected_ids.remove(bid)
            else:
                selected_ids.add(bid)
            _render_row(iid)

        def _on_tree_click(event):
            iid = tree.identify_row(event.y)
            col = tree.identify_column(event.x)
            if not iid:
                return
            if col == "#1":
                _toggle_row(iid)

        tree.bind("<Button-1>", _on_tree_click)

        action_row = ttk.Frame(win)
        action_row.grid(row=2, column=0, sticky="ew", padx=10, pady=(0, 10))

        def _select_all():
            selected_ids.clear()
            for bid in row_to_bid.values():
                selected_ids.add(bid)
            for iid in row_to_bid:
                _render_row(iid)

        def _select_none():
            selected_ids.clear()
            for iid in row_to_bid:
                _render_row(iid)

        def _apply():
            self._wd_autoupdate_marked_ids = sorted(selected_ids)
            self._wd_save_autoupdate_state()
            try:
                self._wd_refresh_tree(getattr(self, "wikidich_filtered", []) or [])
            except Exception:
                self._wd_apply_filters()
            self._wd_update_auto_menu_state()
            win.destroy()

        ttk.Button(action_row, text="Chọn tất cả", command=_select_all).pack(side=tk.LEFT)
        ttk.Button(action_row, text="Bỏ chọn", command=_select_none).pack(side=tk.LEFT, padx=(6, 0))
        ttk.Button(action_row, text="Đóng", command=win.destroy).pack(side=tk.RIGHT)
        ttk.Button(action_row, text="Áp dụng", command=_apply).pack(side=tk.RIGHT, padx=(0, 6))

    def _wd_open_auto_history_dialog(self):
        win = tk.Toplevel(self)
        self._apply_window_icon(win)
        win.title("Lịch sử Auto Update")
        win.geometry("980x560")
        win.columnconfigure(0, weight=1)
        win.rowconfigure(0, weight=1)

        frame = ttk.Frame(win, padding=10)
        frame.grid(row=0, column=0, sticky="nsew")
        frame.columnconfigure(0, weight=1)
        frame.rowconfigure(1, weight=1)

        ttk.Label(frame, text="Lịch sử theo ngày (thất bại hiển thị trước):").grid(row=0, column=0, sticky="w")

        table_wrap = ttk.Frame(frame)
        table_wrap.grid(row=1, column=0, sticky="nsew", pady=(6, 8))
        table_wrap.columnconfigure(0, weight=1)
        table_wrap.rowconfigure(0, weight=1)
        table_wrap.rowconfigure(1, weight=0)

        cols = ("time", "book_id", "title", "result", "new_before", "uploaded_count", "message")
        tree = ttk.Treeview(table_wrap, columns=cols, show="tree headings", selectmode="browse")
        tree.heading("#0", text="Ngày")
        tree.heading("time", text="Giờ")
        tree.heading("book_id", text="ID")
        tree.heading("title", text="Tên truyện")
        tree.heading("result", text="Kết quả")
        tree.heading("new_before", text="New trước")
        tree.heading("uploaded_count", text="Đã upload")
        tree.heading("message", text="Chi tiết")
        tree.column("#0", width=140, anchor="w")
        tree.column("time", width=80, anchor="center")
        tree.column("book_id", width=90, anchor="w")
        tree.column("title", width=280, anchor="w")
        tree.column("result", width=90, anchor="center")
        tree.column("new_before", width=90, anchor="center")
        tree.column("uploaded_count", width=90, anchor="center")
        tree.column("message", width=260, anchor="w")
        tree.tag_configure("hist_failed", foreground="#ef4444")
        tree.tag_configure("hist_success", foreground="#16a34a")
        tree.tag_configure("hist_not_run", foreground="#6b7280")
        tree.tag_configure("hist_warning", background="#fef3c7")
        tree.grid(row=0, column=0, sticky="nsew")
        y_scroll = ttk.Scrollbar(table_wrap, orient="vertical", command=tree.yview)
        x_scroll = ttk.Scrollbar(table_wrap, orient="horizontal", command=tree.xview)
        tree.configure(yscrollcommand=y_scroll.set, xscrollcommand=x_scroll.set)
        y_scroll.grid(row=0, column=1, sticky="ns")
        x_scroll.grid(row=1, column=0, sticky="ew")

        day_iids = {}
        child_day_map = {}
        child_item_map = {}

        def _result_weight(result: str) -> int:
            val = (result or "").strip().lower()
            if val == "failed":
                return 0
            if val == "success":
                return 1
            return 2

        def _result_label(result: str) -> str:
            val = (result or "").strip().lower()
            if val == "failed":
                return "Thất bại"
            if val == "success":
                return "Thành công"
            return "Chưa chạy"

        def _result_tag(result: str) -> str:
            val = (result or "").strip().lower()
            if val == "failed":
                return "hist_failed"
            if val == "success":
                return "hist_success"
            return "hist_not_run"

        def _history_has_warning(item: dict) -> bool:
            if not isinstance(item, dict):
                return False
            return bool(str(item.get("warning") or "").strip() or str(item.get("warning_message") or "").strip())

        def _history_warning_files(item: dict) -> list:
            if not isinstance(item, dict):
                return []
            return self._wd_normalize_icon_warning_files(item.get("warning_files") or [])

        def _history_can_fix_warning(item: dict) -> bool:
            return _history_has_warning(item)

        def _refresh():
            tree.delete(*tree.get_children())
            day_iids.clear()
            child_day_map.clear()
            child_item_map.clear()
            history = list(self._wd_get_autoupdate_history_entries())
            grouped = {}
            for item in history:
                if not isinstance(item, dict):
                    continue
                day = str(item.get("date") or "").strip() or "Không rõ ngày"
                grouped.setdefault(day, []).append(item)
            ordered_days = sorted(grouped.keys(), reverse=True)
            for day in ordered_days:
                parent = tree.insert("", "end", text=day, values=("", "", "", "", "", "", ""))
                day_iids[day] = parent
                entries = grouped.get(day) or []
                entries.sort(
                    key=lambda x: (
                        _result_weight(x.get("result", "")),
                        str(x.get("time") or ""),
                        str(x.get("book_id") or ""),
                    ),
                    reverse=False,
                )
                for item in entries:
                    result = str(item.get("result") or "").strip().lower()
                    result_label = _result_label(result)
                    row_tags = [_result_tag(result)]
                    if _history_has_warning(item):
                        result_label += " + cảnh báo"
                        row_tags.append("hist_warning")
                    child = tree.insert(
                        parent,
                        "end",
                        text="",
                        values=(
                            str(item.get("time") or ""),
                            str(item.get("book_id") or ""),
                            str(item.get("title") or ""),
                            result_label,
                            str(item.get("new_before") or ""),
                            str(item.get("uploaded_count") or ""),
                            str(item.get("message") or ""),
                        ),
                        tags=tuple(row_tags),
                    )
                    child_day_map[child] = day
                    child_item_map[child] = item
                tree.item(parent, open=True)

        def _selected_day():
            sel = tree.selection()
            if not sel:
                return None
            iid = sel[0]
            if iid in child_day_map:
                return child_day_map[iid]
            return tree.item(iid, "text") or None

        def _delete_day():
            day = _selected_day()
            if not day:
                messagebox.showinfo("Chưa chọn", "Chọn một ngày trong lịch sử để xóa.", parent=win)
                return
            if not messagebox.askyesno("Xác nhận", f"Xóa toàn bộ lịch sử ngày {day}?", parent=win):
                return
            self._wd_autoupdate_history_entries = [
                item for item in self._wd_get_autoupdate_history_entries()
                if str((item or {}).get("date") or "").strip() != day
            ]
            self._wd_save_autoupdate_state()
            _refresh()
            _sync_history_action_buttons()

        def _delete_all():
            if not messagebox.askyesno("Xác nhận", "Xóa toàn bộ lịch sử Auto Update?", parent=win):
                return
            self._wd_autoupdate_history_entries = []
            self._wd_save_autoupdate_state()
            _refresh()
            _sync_history_action_buttons()

        actions = ttk.Frame(frame)
        actions.grid(row=2, column=0, sticky="ew")
        open_btn = ttk.Button(actions, text="Sửa ngay", state=tk.DISABLED)
        open_btn.pack(side=tk.LEFT, padx=(0, 6))
        fix_warning_btn = ttk.Button(actions, text="Xem file", state=tk.DISABLED)
        fix_warning_btn.pack(side=tk.LEFT, padx=(0, 6))
        ttk.Button(actions, text="Xóa ngày đã chọn", command=_delete_day).pack(side=tk.LEFT)
        ttk.Button(actions, text="Xóa toàn bộ", command=_delete_all).pack(side=tk.LEFT, padx=(6, 0))
        ttk.Button(actions, text="Đóng", command=win.destroy).pack(side=tk.RIGHT)

        def _selected_history_item():
            sel = tree.selection()
            if not sel:
                return None
            item = child_item_map.get(sel[0])
            return item if isinstance(item, dict) else None

        def _selected_history_book():
            item = _selected_history_item()
            if not item:
                return None
            bid = str(item.get("book_id") or "").strip()
            if not bid:
                return None
            books = self.wikidich_data.get("books", {}) if isinstance(self.wikidich_data, dict) else {}
            book = books.get(bid) if isinstance(books, dict) else None
            return book if isinstance(book, dict) and book.get("url") else None

        def _sync_history_action_buttons(_event=None):
            item = _selected_history_item()
            open_btn.config(state=tk.NORMAL if (_selected_history_book() and _history_can_fix_warning(item)) else tk.DISABLED)
            fix_warning_btn.config(state=tk.NORMAL if _history_can_fix_warning(item) else tk.DISABLED)

        def _repair_selected_history_item(_event=None):
            item = _selected_history_item()
            book = _selected_history_book()
            if not book or not _history_can_fix_warning(item):
                return
            self._wd_start_history_repair_flow(
                item,
                parent_win=win,
                refresh_callback=_refresh,
                sync_callback=_sync_history_action_buttons,
            )

        def _open_files_in_text_ops(paths: list, parent_win):
            clean_paths = []
            missing = []
            seen = set()
            for raw in paths or []:
                path = str(raw or "").strip()
                if not path:
                    continue
                key = os.path.normcase(os.path.normpath(path))
                if key in seen:
                    continue
                seen.add(key)
                if os.path.isfile(path):
                    clean_paths.append(path)
                else:
                    missing.append(path)
            if not clean_paths:
                if missing:
                    messagebox.showerror("Không tìm thấy file", "Các file đã chọn không còn tồn tại.", parent=parent_win)
                else:
                    messagebox.showinfo("Chưa chọn", "Chọn ít nhất một file để mở.", parent=parent_win)
                return
            opener = getattr(self, "_open_text_ops_window", None)
            if not callable(opener):
                messagebox.showerror("Không mở được", "Không tìm thấy cửa sổ Xử lý văn bản.", parent=parent_win)
                return
            text_win = opener(filepath=clean_paths[0])
            for path in clean_paths[1:]:
                try:
                    text_win.open_file(path)
                except Exception as exc:
                    self.log(f"[Wikidich][AutoUpdate] Không mở được file cảnh báo '{path}': {exc}")
            if missing:
                messagebox.showwarning(
                    "Thiếu file",
                    "Một số file không còn tồn tại nên không mở được:\n" + "\n".join(missing[:10]),
                    parent=parent_win,
                )

        def _open_warning_fix_window(_event=None):
            item = _selected_history_item()
            files = _history_warning_files(item)
            if not item:
                return
            title = str(item.get("title") or item.get("book_id") or "Truyện cảnh báo").strip()
            fix_win = tk.Toplevel(win)
            self._apply_window_icon(fix_win)
            fix_win.title(f"Xem file cảnh báo icon - {title}")
            fix_win.geometry("900x460")
            fix_win.columnconfigure(0, weight=1)
            fix_win.rowconfigure(0, weight=1)

            fix_frame = ttk.Frame(fix_win, padding=10)
            fix_frame.grid(row=0, column=0, sticky="nsew")
            fix_frame.columnconfigure(0, weight=1)
            fix_frame.rowconfigure(1, weight=1)

            warning_text = str(item.get("warning_message") or item.get("message") or "").strip()
            header = title
            if warning_text:
                header += f" - {warning_text}"
            if not files:
                header += " - Bản ghi cũ chưa lưu danh sách file lỗi."
            ttk.Label(fix_frame, text=header, wraplength=860).grid(row=0, column=0, sticky="w")

            list_wrap = ttk.Frame(fix_frame)
            list_wrap.grid(row=1, column=0, sticky="nsew", pady=(8, 8))
            list_wrap.columnconfigure(0, weight=1)
            list_wrap.rowconfigure(0, weight=1)

            file_cols = ("num", "name", "reason", "four_byte", "emoji", "samples", "path")
            file_tree = ttk.Treeview(list_wrap, columns=file_cols, show="headings", selectmode="extended")
            headings = {
                "num": "#",
                "name": "File",
                "reason": "Lỗi mã hóa",
                "four_byte": "4-byte",
                "emoji": "Emoji/Icon",
                "samples": "Mẫu",
                "path": "Đường dẫn",
            }
            widths = {
                "num": 55,
                "name": 210,
                "reason": 150,
                "four_byte": 70,
                "emoji": 80,
                "samples": 170,
                "path": 360,
            }
            for col in file_cols:
                file_tree.heading(col, text=headings[col])
                file_tree.column(col, width=widths[col], anchor="w", stretch=col in {"name", "samples", "path"})
            file_tree.grid(row=0, column=0, sticky="nsew")
            file_y = ttk.Scrollbar(list_wrap, orient="vertical", command=file_tree.yview)
            file_x = ttk.Scrollbar(list_wrap, orient="horizontal", command=file_tree.xview)
            file_tree.configure(yscrollcommand=file_y.set, xscrollcommand=file_x.set)
            file_y.grid(row=0, column=1, sticky="ns")
            file_x.grid(row=1, column=0, sticky="ew")

            file_map = {}
            for idx, entry in enumerate(files):
                iid = f"file-{idx}"
                sample_text = ", ".join(entry.get("samples") or [])
                reason = str(entry.get("reason") or "").strip()
                if not reason and int(entry.get("four_byte") or 0) > 0:
                    reason = "Có ký tự 4-byte"
                file_tree.insert(
                    "",
                    "end",
                    iid=iid,
                    values=(
                        str(entry.get("num") or ""),
                        str(entry.get("name") or os.path.basename(entry.get("path") or "")),
                        reason,
                        str(entry.get("four_byte") or 0),
                        str(entry.get("emoji") or 0),
                        sample_text,
                        str(entry.get("path") or ""),
                    ),
                )
                file_map[iid] = entry

            fix_actions = ttk.Frame(fix_frame)
            fix_actions.grid(row=2, column=0, sticky="ew")

            def _selected_warning_paths():
                return [
                    str((file_map.get(iid) or {}).get("path") or "")
                    for iid in file_tree.selection()
                    if (file_map.get(iid) or {}).get("path")
                ]

            def _open_selected_warning_files():
                _open_files_in_text_ops(_selected_warning_paths(), fix_win)

            def _open_all_warning_files():
                _open_files_in_text_ops([str(entry.get("path") or "") for entry in files], fix_win)

            def _mark_warning_fixed():
                if not messagebox.askyesno(
                    "Sửa xong?",
                    "Chọn Sửa xong sẽ xem như truyện này không còn lỗi UTF-8/icon.\n"
                    "Dòng lịch sử sẽ bỏ màu vàng, trở về màu theo kết quả upload và không mở lại cửa sổ sửa này nữa.\n\n"
                    "Tiếp tục?",
                    parent=fix_win,
                ):
                    return
                self._wd_mark_autoupdate_history_warning_fixed(item)
                _refresh()
                _sync_history_action_buttons()
                messagebox.showinfo("Đã đánh dấu", "Đã đánh dấu truyện này là đã sửa xong cảnh báo UTF-8/icon.", parent=win)
                fix_win.destroy()

            open_selected_btn = ttk.Button(fix_actions, text="Mở", command=_open_selected_warning_files)
            open_selected_btn.pack(side=tk.LEFT, padx=(0, 6))
            open_all_btn = ttk.Button(fix_actions, text="Mở tất cả", command=_open_all_warning_files)
            open_all_btn.pack(side=tk.LEFT, padx=(0, 6))
            if not files:
                open_selected_btn.config(state=tk.DISABLED)
                open_all_btn.config(state=tk.DISABLED)
            ttk.Button(fix_actions, text="Sửa xong", command=_mark_warning_fixed).pack(side=tk.LEFT)
            ttk.Button(fix_actions, text="Đóng", command=fix_win.destroy).pack(side=tk.RIGHT)
            file_tree.bind("<Double-Button-1>", lambda _e: _open_selected_warning_files())
            if file_tree.get_children():
                first = file_tree.get_children()[0]
                file_tree.selection_set(first)
                file_tree.focus(first)

        open_btn.config(command=_repair_selected_history_item)
        fix_warning_btn.config(command=_open_warning_fix_window)
        tree.bind("<<TreeviewSelect>>", _sync_history_action_buttons)
        tree.bind("<Double-Button-1>", _repair_selected_history_item)

        _refresh()
        _sync_history_action_buttons()

    def _wd_start_marked_auto_update(self):
        if self._wd_loading:
            messagebox.showinfo("Đang chạy", "Đang có tác vụ Wikidich khác đang chạy.", parent=self)
            return
        if self._wd_is_foreign_works():
            messagebox.showinfo("Không hỗ trợ", "Auto Update bị tắt khi dùng Works không chính chủ.", parent=self)
            return
        marked_ids = sorted(self._wd_get_autoupdate_marked_ids())
        if not marked_ids:
            messagebox.showinfo("Chưa đánh dấu", "Chưa có truyện nào được đánh dấu Auto Update.", parent=self)
            return
        if not messagebox.askyesno(
            "Bắt đầu Auto Update",
            "Hệ thống sẽ tự động cập nhật + tải file lên cho các truyện đã đánh dấu.\n"
            "Trong quá trình chạy sẽ chỉ ghi Nhật ký hoạt động, không bật popup trung gian.\n\n"
            "Tiếp tục?",
            parent=self,
        ):
            return
        self._wd_cancel_requested = False
        threading.Thread(target=self._wd_auto_update_marked_worker, args=(marked_ids, "marked"), daemon=True).start()

    def _wd_start_continue_auto_update(self):
        if self._wd_loading:
            messagebox.showinfo("Đang chạy", "Đang có tác vụ Wikidich khác đang chạy.", parent=self)
            return
        if self._wd_is_foreign_works():
            messagebox.showinfo("Không hỗ trợ", "Auto Update bị tắt khi dùng Works không chính chủ.", parent=self)
            return
        pending_ids = self._wd_get_today_autoupdate_pending_ids()
        if not pending_ids:
            messagebox.showinfo(
                "Không có mục cần tiếp tục",
                "Hôm nay không còn truyện lỗi/chưa xử lý cần chạy lại.",
                parent=self
            )
            return
        if not messagebox.askyesno(
            "Tiếp tục Auto Update",
            f"Sẽ chạy lại {len(pending_ids)} truyện lỗi/chưa xử lý trong hôm nay.\n"
            "Lịch sử Auto Update của hôm nay sẽ được ghi đè bằng kết quả mới.\n\n"
            "Tiếp tục?",
            parent=self,
        ):
            return
        self._wd_cancel_requested = False
        threading.Thread(target=self._wd_auto_update_marked_worker, args=(pending_ids, "continue"), daemon=True).start()

    def _wd_get_fanqie_link(self, book: dict):
        links = book.get('extra_links') or []
        for link in links:
            if isinstance(link, dict):
                url = link.get('url', '')
            else:
                url = str(link)
            if url and "fanqienovel.com" in url:
                return url
        return None

    def _wd_find_link_with_domain(self, book: dict, domain: str):
        links = book.get('extra_links') or []
        for link in links:
            url = (link.get('url') if isinstance(link, dict) else link) or ""
            if domain in url:
                return url
        return None

    def _wd_iter_supported_extra_links(self, book: dict, domains: list):
        """Duyệt link hỗ trợ đúng thứ tự người dùng nhìn thấy từ trên xuống."""
        normalized_domains = [str(domain or "").strip().lower() for domain in (domains or []) if domain]
        for link in (book.get("extra_links") or []) if isinstance(book, dict) else []:
            url = (link.get("url") if isinstance(link, dict) else link) or ""
            url = str(url).strip()
            lowered = url.lower()
            if not url:
                continue
            for domain in normalized_domains:
                if domain in lowered:
                    yield domain, url
                    break

    def _wd_first_supported_extra_link(self, book: dict):
        domains = [
            "fanqienovel.com",
            "jjwxc.net",
            "po18.tw",
            "qidian.com",
            "ihuaben.com",
            "read.douban.com",
            "qimao.com",
        ]
        return next(self._wd_iter_supported_extra_links(book, domains), (None, None))

    def _wd_switch_site(self, site: str):
        site = (site or "").strip().lower()
        if site not in ("wikidich", "koanchay"):
            return
        if site == "koanchay" and not self._wd_show_koanchay_enabled():
            messagebox.showinfo("Koanchay đang ẩn", "Bật 'Hiện Koanchay' trong tab Cài đặt để dùng lại.")
            return
        self._wd_show_site_tab(site)

    def _wd_show_site_tab(self, site: str):
        """Hiện tab theo site và kích hoạt context tương ứng."""
        tab = (self._wd_tabs or {}).get(site)
        if not tab:
            return
        if site == "koanchay" and not self._wd_show_koanchay_enabled():
            messagebox.showinfo("Koanchay đang ẩn", "Bật 'Hiện Koanchay' trong tab Cài đặt để dùng lại.")
            return
        if site != getattr(self, "wd_site", "wikidich") and self._wd_extra_links_manager_alive():
            try:
                self._wd_extra_links_win.destroy()
            except Exception:
                pass
            self._wd_extra_links_win = None
            self._wd_extra_links_tree = None
            self._wd_extra_link_delete_btn = None
            self._wd_extra_links_book_id = ""
        try:
            if self.notebook.tab(tab, "state") == "hidden":
                self.notebook.tab(tab, state="normal")
            self.notebook.select(tab)
            self._wd_set_active_site(site)
        except Exception:
            pass

    def _wd_show_koanchay_enabled(self):
        settings = getattr(self, "ui_settings", {}) or {}
        return bool(settings.get("show_koanchay", False))

    def _wd_update_site_button_visibility(self):
        show_koanchay = self._wd_show_koanchay_enabled()
        tabs = getattr(self, "_wd_tabs", {}) or {}
        current = getattr(self, "wd_site", "wikidich")
        if current == "koanchay" and not show_koanchay:
            self._wd_show_site_tab("wikidich")
            current = getattr(self, "wd_site", "wikidich")
        koanchay_tab = tabs.get("koanchay")
        wikidich_tab = tabs.get("wikidich")
        if koanchay_tab and hasattr(self, "notebook"):
            try:
                if not show_koanchay and self.notebook.select() == str(koanchay_tab) and wikidich_tab:
                    self.notebook.select(wikidich_tab)
                self.notebook.tab(koanchay_tab, state="normal" if show_koanchay else "hidden")
            except Exception:
                pass
        button = getattr(self, "wd_site_button", None)
        if not button:
            return
        if show_koanchay:
            other = "koanchay" if current == "wikidich" else "wikidich"
            button.config(text=other.capitalize(), command=lambda s=other: self._wd_switch_site(s))
            try:
                button.grid(row=0, column=13, padx=(12, 0))
            except Exception:
                pass
        else:
            try:
                button.grid_remove()
            except Exception:
                pass

    def _wd_capture_context(self):
        """Lưu tất cả thuộc tính bắt đầu bằng wd_ cho site hiện tại."""
        shared_keys = {
            "_wd_tabs", "_wd_cover_cache", "_wd_contexts", "_wd_site_states",
            "_wd_cache_paths", "_wd_global_notes_win", "_wd_notes_tree",
            "_wd_notes_preview", "_wd_not_found_prompting", "_wd_not_found_prompted",
            "_wd_link_tree", "_wd_global_links_win",
            "_wd_extra_links_win", "_wd_extra_links_tree", "_wd_extra_link_delete_btn", "_wd_extra_links_book_id",
            "_wd_loading_site", "_wd_progress_visible_by_site", "_wd_progress_running_by_site"
        }
        return {
            k: v for k, v in self.__dict__.items()
            if (k.startswith("wd_") or k.startswith("_wd_")) and k not in shared_keys
        }

    def _wd_capture_site_state(self):
        """Lưu dữ liệu/tình trạng riêng cho từng site."""
        visible_map = getattr(self, "_wd_progress_visible_by_site", {})
        running_map = getattr(self, "_wd_progress_running_by_site", {})
        current_site = getattr(self, "wd_site", "wikidich")
        return {
            "filters": dict(self.wikidich_filters),
            "data": self.wikidich_data,
            "filtered": list(getattr(self, "wikidich_filtered", []) or []),
            "new_chapters": dict(getattr(self, "wd_new_chapters", {}) or {}),
            "new_chapter_cache": dict(getattr(self, "wd_new_chapter_cache", {}) or {}),
            "fanqie_chapter_cache": dict(getattr(self, "wd_fanqie_chapter_cache", {}) or {}),
            "pending_categories": list(getattr(self, "_wd_pending_categories", []) or []),
            "category_options": list(getattr(self, "_wd_category_options", []) or []),
            "all_category_options": list(getattr(self, "_wd_all_category_options", []) or []),
            "adv_visible": bool(getattr(self, "_wd_adv_section_visible", False)),
            "progress_visible": bool(visible_map.get(current_site, getattr(self, "_wd_progress_visible", False))),
            "progress_running": bool(running_map.get(current_site, getattr(self, "_wd_progress_running", False))),
            "cancel_requested": bool(getattr(self, "_wd_cancel_requested", False)),
            "loading": bool(getattr(self, "_wd_loading", False)),
        }

    def _wd_bind_context(self, site: str):
        ctx = (self._wd_contexts or {}).get(site)
        if not ctx:
            return
        for name, value in ctx.items():
            setattr(self, name, value)

    def _wd_save_site_state(self, site: str):
        if not site:
            return
        self._wd_site_states[site] = self._wd_capture_site_state()

    def _wd_restore_site_state(self, site: str):
        state = (self._wd_site_states or {}).get(site) or {}
        self.wikidich_filters = dict(state.get("filters", self.wikidich_filters))
        self.wikidich_data = state.get("data", {"username": None, "book_ids": [], "books": {}, "synced_at": None})
        self.wikidich_filtered = list(state.get("filtered", []))
        self.wd_new_chapters = dict(state.get("new_chapters", {}))
        self.wd_new_chapter_cache = dict(state.get("new_chapter_cache", {}))
        self.wd_fanqie_chapter_cache = dict(state.get("fanqie_chapter_cache", {}))
        self._wd_pending_categories = list(state.get("pending_categories", []))
        self._wd_category_options = list(state.get("category_options", []))
        self._wd_all_category_options = list(state.get("all_category_options", []))
        self._wd_adv_section_visible = state.get("adv_visible", False)
        visible_map = getattr(self, "_wd_progress_visible_by_site", {})
        running_map = getattr(self, "_wd_progress_running_by_site", {})
        visible_map[site] = state.get("progress_visible", False)
        running_map[site] = state.get("progress_running", False)
        self._wd_progress_visible_by_site = visible_map
        self._wd_progress_running_by_site = running_map
        self._wd_progress_visible = visible_map.get(site, False)
        self._wd_progress_running = running_map.get(site, False)
        loading_site = getattr(self, "_wd_loading_site", None)
        if not (loading_site and self._wd_loading and loading_site != site):
            self._wd_cancel_requested = state.get("cancel_requested", False)
            self._wd_loading = state.get("loading", False)

    def _wd_set_active_site(self, site: str, skip_save: bool = False):
        site = (site or "").strip().lower()
        if site not in ("wikidich", "koanchay"):
            return
        if site == "koanchay" and not self._wd_show_koanchay_enabled():
            return
        if site not in (self._wd_contexts or {}):
            return
        current = getattr(self, "wd_site", "wikidich")
        if current == site:
            return
        
        # NEW: Collect filters từ UI vào Controller của site cũ trước khi chuyển
        if hasattr(self, "_wd_controllers") and current in self._wd_controllers:
            self._wd_controllers[current].collect_filters_from_view()
        
        if not skip_save and current in ("wikidich", "koanchay") and current != site:
            self._wd_save_site_state(current)
        self.wd_site = site
        self._wd_resume_works = None
        self._wd_resume_details = None
        self._wd_bind_context(site)
        self._wd_restore_site_state(site)
        
        # NEW: Sync UI controls từ Controller của site mới
        if hasattr(self, "_wd_controllers") and site in self._wd_controllers:
            filters = self._wd_controllers[site].state.filters
            if hasattr(self, "wd_search_var"):
                self.wd_search_var.set(filters.get('search', ''))
            if hasattr(self, "wd_status_var"):
                self.wd_status_var.set(filters.get('status', 'all'))
            if hasattr(self, "wd_summary_var"):
                self.wd_summary_var.set(filters.get('summarySearch', ''))
            if hasattr(self, "wd_extra_link_var"):
                self.wd_extra_link_var.set(filters.get('extraLinkSearch', ''))
            if hasattr(self, "wd_volume_name_var"):
                self.wd_volume_name_var.set(filters.get('volumeNameSearch', ''))
            if hasattr(self, "wd_flag_vars"):
                for flag, var in self.wd_flag_vars.items():
                    var.set(flag in filters.get('flags', []))
            if hasattr(self, "wd_role_vars"):
                for role, var in self.wd_role_vars.items():
                    var.set(role in filters.get('roles', []))
            if hasattr(self, "wd_from_date_var"):
                self.wd_from_date_var.set(filters.get('fromDate', ''))
            if hasattr(self, "wd_to_date_var"):
                self.wd_to_date_var.set(filters.get('toDate', ''))
            self._wd_select_categories(filters.get('categories', []))
        
        self._wd_load_resume_state()
        if not (self.wikidich_data.get("book_ids") or []):
            self._wd_load_cache()
        self._wd_load_detail_resume()
        if hasattr(self, "wd_site_button"):
            other = "koanchay" if site == "wikidich" else "wikidich"
            self.wd_site_button.config(text=other.capitalize(), command=lambda s=other: self._wd_switch_site(s))
            self._wd_update_site_button_visibility()
        self._wd_update_user_label()
        if getattr(self, "_wd_adv_section_visible", False):
            self._wd_toggle_advanced_section(show=True)
        else:
            self._wd_toggle_advanced_section(show=False)
        self._wd_load_autoupdate_state()
        if getattr(self, "wikidich_filtered", None) is not None:
            self._wd_refresh_tree(self.wikidich_filtered)
        self._wd_update_progress_visibility(getattr(self, "wd_progress_label", None).cget("text") if hasattr(self, "wd_progress_label") else "")
        self.log(f"[Wikidich] Đang dùng site: {site}")

    def _wd_get_resume_scope(self, site: Optional[str] = None, profile: Optional[str] = None):
        site_val = (site or getattr(self, "wd_site", "wikidich") or "wikidich").strip().lower()
        safe_site = re.sub(r"[^a-z0-9_-]+", "_", site_val)
        profile_val = (profile or (self.wd_profile_var.get() if hasattr(self, "wd_profile_var") else "Profile 1") or "Profile 1").strip()
        safe_profile = self._wd_profile_safe_name(profile_val) if hasattr(self, "_wd_profile_safe_name") else re.sub(r"[^A-Za-z0-9_-]+", "_", profile_val)
        if not safe_profile:
            safe_profile = "Profile_1"
        return site_val, profile_val, safe_site, safe_profile

    def _wd_resume_state_path(self, site: Optional[str] = None, profile: Optional[str] = None) -> str:
        _site, _profile, safe_site, safe_profile = self._wd_get_resume_scope(site, profile)
        return os.path.join(BASE_DIR, "local", f"wd_resume_works_{safe_site}_{safe_profile}.json")

    def _wd_resume_state_legacy_site_path(self, site: Optional[str] = None) -> str:
        site_val = (site or getattr(self, "wd_site", "wikidich") or "wikidich").strip().lower()
        safe_site = re.sub(r"[^a-z0-9_-]+", "_", site_val)
        return os.path.join(BASE_DIR, "local", f"wd_resume_works_{safe_site}.json")

    def _wd_resume_foreign_state_path(self, site: Optional[str] = None, profile: Optional[str] = None) -> str:
        _site, _profile, safe_site, safe_profile = self._wd_get_resume_scope(site, profile)
        return os.path.join(BASE_DIR, "local", f"wd_resume_works_foreign_{safe_site}_{safe_profile}.json")

    def _wd_resume_foreign_state_legacy_site_path(self, site: Optional[str] = None) -> str:
        site_val = (site or getattr(self, "wd_site", "wikidich") or "wikidich").strip().lower()
        safe_site = re.sub(r"[^a-z0-9_-]+", "_", site_val)
        return os.path.join(BASE_DIR, "local", f"wd_resume_works_foreign_{safe_site}.json")

    def _wd_save_resume_state(self):
        """Lưu trạng thái tải Works để resume theo site + profile."""
        state = getattr(self, "_wd_resume_works", None)
        if not state:
            return
        site, profile, _safe_site, _safe_profile = self._wd_get_resume_scope()
        payload = {
            "site": site,
            "profile": profile,
            "state": state,
        }
        try:
            path = self._wd_resume_state_path(site, profile)
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, "w", encoding="utf-8") as f:
                json.dump(payload, f, ensure_ascii=False, indent=2)
        except Exception as exc:
            try:
                self.log(f"[Wikidich] Không lưu được resume Works: {exc}")
            except Exception:
                pass

    def _wd_save_foreign_resume_state(self):
        state = getattr(self, "_wd_resume_foreign_works", None)
        if not state:
            return
        site, profile, _safe_site, _safe_profile = self._wd_get_resume_scope()
        payload = {
            "site": site,
            "profile": profile,
            "state": state,
        }
        try:
            path = self._wd_resume_foreign_state_path(site, profile)
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, "w", encoding="utf-8") as f:
                json.dump(payload, f, ensure_ascii=False, indent=2)
        except Exception as exc:
            try:
                self.log(f"[Wikidich] Không lưu được resume Works không chính chủ: {exc}")
            except Exception:
                pass

    def _wd_load_resume_state(self):
        """Đọc trạng thái resume Works theo site + profile hiện tại."""
        self._wd_resume_works = None
        try:
            current_site, current_profile, _safe_site, _safe_profile = self._wd_get_resume_scope()
            primary_path = self._wd_resume_state_path(current_site, current_profile)
            legacy_site_path = self._wd_resume_state_legacy_site_path(current_site)
            legacy_global_path = os.path.join(BASE_DIR, "local", "wd_resume_works.json")
            candidate_paths = [primary_path, legacy_site_path, legacy_global_path]
            for path in candidate_paths:
                if not os.path.isfile(path):
                    continue
                payload = None
                try:
                    with open(path, "r", encoding="utf-8") as f:
                        payload = json.load(f)
                except Exception:
                    continue
                if not isinstance(payload, dict):
                    continue
                site = (payload.get("site") or current_site or "").strip().lower()
                profile = (payload.get("profile") or "").strip()
                has_profile = bool(profile)
                if site and site != current_site:
                    continue
                if has_profile and profile != current_profile:
                    continue
                state = payload.get("state")
                if not isinstance(state, dict) and "data" in payload and "next_start" in payload:
                    state = payload
                if not isinstance(state, dict):
                    continue
                self._wd_resume_works = state
                if path != primary_path:
                    try:
                        migrated = {
                            "site": current_site,
                            "profile": current_profile,
                            "state": state,
                        }
                        os.makedirs(os.path.dirname(primary_path), exist_ok=True)
                        with open(primary_path, "w", encoding="utf-8") as f:
                            json.dump(migrated, f, ensure_ascii=False, indent=2)
                        os.remove(path)
                    except Exception:
                        pass
                try:
                    self.log(
                        f"[Wikidich] Phát hiện tiến độ Works cần resume "
                        f"(site={current_site}, profile={current_profile})."
                    )
                except Exception:
                    pass
                return
        except Exception as exc:
            try:
                self.log(f"[Wikidich] Không đọc được resume Works: {exc}")
            except Exception:
                pass

    def _wd_load_foreign_resume_state(self):
        self._wd_resume_foreign_works = None
        try:
            current_site, current_profile, _safe_site, _safe_profile = self._wd_get_resume_scope()
            primary_path = self._wd_resume_foreign_state_path(current_site, current_profile)
            legacy_site_path = self._wd_resume_foreign_state_legacy_site_path(current_site)
            candidate_paths = [primary_path, legacy_site_path]
            for path in candidate_paths:
                if not os.path.isfile(path):
                    continue
                payload = None
                try:
                    with open(path, "r", encoding="utf-8") as f:
                        payload = json.load(f)
                except Exception:
                    continue
                if not isinstance(payload, dict):
                    continue
                site = (payload.get("site") or current_site or "").strip().lower()
                profile = (payload.get("profile") or "").strip()
                has_profile = bool(profile)
                if site and site != current_site:
                    continue
                if has_profile and profile != current_profile:
                    continue
                state = payload.get("state")
                if not isinstance(state, dict) and "data" in payload and "next_start" in payload:
                    state = payload
                if not isinstance(state, dict):
                    continue
                self._wd_resume_foreign_works = state
                if path != primary_path:
                    try:
                        migrated = {
                            "site": current_site,
                            "profile": current_profile,
                            "state": state,
                        }
                        os.makedirs(os.path.dirname(primary_path), exist_ok=True)
                        with open(primary_path, "w", encoding="utf-8") as f:
                            json.dump(migrated, f, ensure_ascii=False, indent=2)
                        os.remove(path)
                    except Exception:
                        pass
                try:
                    self.log(
                        f"[Wikidich] Phát hiện tiến độ Works không chính chủ cần resume "
                        f"(site={current_site}, profile={current_profile})."
                    )
                except Exception:
                    pass
                return
        except Exception as exc:
            try:
                self.log(f"[Wikidich] Không đọc được resume Works không chính chủ: {exc}")
            except Exception:
                pass

    def _wd_clear_resume_state(self):
        """Xóa file resume Works theo scope hiện tại (kèm legacy cùng site)."""
        paths = [
            self._wd_resume_state_path(),
            self._wd_resume_state_legacy_site_path(),
            os.path.join(BASE_DIR, "local", "wd_resume_works.json"),
        ]
        for path in paths:
            try:
                if os.path.isfile(path):
                    os.remove(path)
            except Exception:
                pass
        self._wd_resume_works = None

    def _wd_clear_foreign_resume_state(self):
        paths = [
            self._wd_resume_foreign_state_path(),
            self._wd_resume_foreign_state_legacy_site_path(),
        ]
        for path in paths:
            try:
                if os.path.isfile(path):
                    os.remove(path)
            except Exception:
                pass
        self._wd_resume_foreign_works = None

    def _wd_detail_resume_path(self, site: Optional[str] = None) -> str:
        site_val = (site or getattr(self, "wd_site", "wikidich") or "wikidich").strip().lower()
        safe_site = re.sub(r"[^a-z0-9_-]+", "_", site_val)
        return os.path.join(BASE_DIR, "local", f"wd_resume_details_{safe_site}.json")

    def _wd_save_detail_resume(self, remaining_ids: list, phase: str = "detail"):
        """Lưu danh sách truyện còn lại khi tải chi tiết/quét tên quyển để resume."""
        try:
            if not remaining_ids:
                self._wd_clear_detail_resume()
                return
            site = getattr(self, "wd_site", "wikidich")
            phase = str(phase or "detail").strip().lower()
            if phase not in {"detail", "volume"}:
                phase = "detail"
            payload = {
                "site": site,
                "phase": phase,
                "ids": list(dict.fromkeys(remaining_ids)),
            }
            path = self._wd_detail_resume_path(site)
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(path, "w", encoding="utf-8") as f:
                json.dump(payload, f, ensure_ascii=False, indent=2)
            self._wd_resume_details = payload
        except Exception as exc:
            try:
                self.log(f"[Wikidich] Không lưu được resume chi tiết: {exc}")
            except Exception:
                pass

    def _wd_load_detail_resume(self):
        """Đọc danh sách truyện còn lại cần tải chi tiết (nếu cùng site)."""
        try:
            current_site = getattr(self, "wd_site", "wikidich")
            path = self._wd_detail_resume_path(current_site)
            payload = None
            if os.path.isfile(path):
                with open(path, "r", encoding="utf-8") as f:
                    payload = json.load(f)
            else:
                legacy_path = os.path.join(BASE_DIR, "local", "wd_resume_details.json")
                if os.path.isfile(legacy_path):
                    with open(legacy_path, "r", encoding="utf-8") as f:
                        payload = json.load(f)
                    legacy_site = payload.get("site") if isinstance(payload, dict) else None
                    if legacy_site and legacy_site != current_site:
                        payload = None
                    else:
                        try:
                            os.makedirs(os.path.dirname(path), exist_ok=True)
                            with open(path, "w", encoding="utf-8") as f:
                                json.dump(payload, f, ensure_ascii=False, indent=2)
                            os.remove(legacy_path)
                        except Exception:
                            pass
            if not isinstance(payload, dict):
                return
            site = payload.get("site") or current_site
            if site and site != current_site:
                return
            ids = payload.get("ids")
            phase = str(payload.get("phase") or "detail").strip().lower()
            if phase not in {"detail", "volume"}:
                phase = "detail"
            if isinstance(ids, list) and ids:
                self._wd_resume_details = {"site": site, "phase": phase, "ids": list(ids)}
                try:
                    phase_text = "quét tên quyển" if phase == "volume" else "tải chi tiết"
                    self.log(f"[Wikidich] Phát hiện tiến độ {phase_text} cần resume ({len(ids)} truyện).")
                except Exception:
                    pass
        except Exception as exc:
            try:
                self.log(f"[Wikidich] Không đọc được resume chi tiết: {exc}")
            except Exception:
                pass

    def _wd_clear_detail_resume(self):
        try:
            path = self._wd_detail_resume_path()
            if os.path.isfile(path):
                os.remove(path)
        except Exception:
            pass
        self._wd_resume_details = None

    def _wd_calculate_new_chapters(self, book: dict, proxies=None, headers=None):
        cookie_db_path = self._wd_get_cookie_db_path()
        handlers = [
            ("fanqienovel.com", None, {}),
            ("jjwxc.net", jjwxc_ext.fetch_chapters, {}),
            ("po18.tw", po18_ext.fetch_chapters, {"cookie_db_path": cookie_db_path}),
            ("qidian.com", qidian_ext.fetch_chapters, {"cookie_db_path": cookie_db_path}),
            ("ihuaben.com", ihuaben_ext.fetch_chapters, {}),
            ("read.douban.com", douban_ext.fetch_chapters, {}),
            ("qimao.com", qimao_ext.fetch_chapters, {}),
        ]
        handler_map = {domain: (fetcher, extra_args) for domain, fetcher, extra_args in handlers}
        supported = [item[0] for item in handlers]
        for domain, url in self._wd_iter_supported_extra_links(book, supported):
            fetcher, extra_args = handler_map[domain]
            try:
                if domain == "fanqienovel.com":
                    remote_total = self._wd_fetch_fanqie_chapter_count(url, proxies=proxies, headers=headers)
                    if remote_total is None:
                        # Fallback cuối cùng về extension cũ để giữ tương thích.
                        legacy = fanqienovel_ext.fetch_chapters(url, proxies=proxies, headers=headers)
                        if legacy and not legacy.get("error"):
                            remote_total = len(legacy.get("data") or [])
                        elif legacy and legacy.get("error"):
                            self.log(f"[Wikidich] Không thể lấy chương ({domain}): {legacy.get('error')}")
                    if remote_total is None:
                        continue
                else:
                    kwargs = {"proxies": proxies}
                    kwargs.update({k: v for k, v in extra_args.items() if v is not None})
                    result = fetcher(url, **kwargs)
                    if not result or result.get('error'):
                        if result and result.get('error'):
                            self.log(f"[Wikidich] Không thể lấy chương ({domain}) cho '{book.get('title', '')}': {result['error']}")
                        continue
                    remote_total = len(result.get('data') or [])
            except Exception as exc:
                self.log(f"[Wikidich] Lỗi kiểm tra link {domain} cho '{book.get('title', '')}': {exc}")
                continue
            current_total = book.get('chapters') or 0
            try:
                current_total = int(current_total)
            except Exception:
                current_total = 0
            diff = remote_total - current_total
            return diff if diff > 0 else 0
        return None

    def _wd_book_chapter_count(self, book: dict) -> int:
        try:
            return max(0, int((book or {}).get("chapters") or 0))
        except Exception:
            return 0

    def _wd_fanqie_book_id_from_url(self, fanqie_url: str) -> str:
        book_id = ""
        try:
            if hasattr(self, "_fanqie_extract_book_id"):
                book_id = self._fanqie_extract_book_id(fanqie_url) or ""
        except Exception:
            book_id = ""
        if not book_id:
            match = re.search(r"/(?:page|book|reader)/(\d+)", fanqie_url or "")
            if match:
                book_id = match.group(1)
        return str(book_id or "")

    def _wd_normalize_fanqie_toc_item(self, item: dict, idx: int) -> dict:
        if not isinstance(item, dict):
            item = {}
        cid = str(item.get("id") or item.get("item_id") or item.get("chapter_id") or item.get("cid") or idx)
        title = str(item.get("title") or item.get("name") or f"Chương {idx}")
        url = str(item.get("url") or "").strip()
        if not url and cid:
            url = f"https://fanqienovel.com/reader/{cid}"
        raw_count = (
            item.get("character_count")
            if item.get("character_count") is not None
            else item.get("chapter_word_number")
        )
        if raw_count is None:
            raw_count = item.get("chapterWordNumber")
        if raw_count is None:
            raw_count = item.get("word_count")
        if raw_count is None:
            raw_count = item.get("word_number")
        count_match = re.search(r"\d+", str(raw_count or "").replace(",", ""))
        character_count = int(count_match.group(0)) if count_match else 0
        normalized = {
            "num": idx,
            "id": cid,
            "title": title,
            "url": url,
            "character_count": max(0, character_count),
        }
        if item.get("changed"):
            normalized["changed"] = True
        try:
            previous_count = max(0, int(item.get("previous_character_count") or 0))
        except Exception:
            previous_count = 0
        if previous_count:
            normalized["previous_character_count"] = previous_count
        return normalized

    def _wd_update_fanqie_chapter_cache(self, fanqie_book_id: str, fanqie_url: str, toc: list) -> list:
        fanqie_book_id = str(fanqie_book_id or "").strip()
        if not fanqie_book_id or not isinstance(toc, list) or not toc:
            return []
        normalized = [
            self._wd_normalize_fanqie_toc_item(item, idx)
            for idx, item in enumerate(toc, start=1)
            if isinstance(item, dict)
        ]
        if not normalized:
            return []
        if not isinstance(getattr(self, "wd_fanqie_chapter_cache", None), dict):
            self.wd_fanqie_chapter_cache = {}
        old_entry = self.wd_fanqie_chapter_cache.get(fanqie_book_id) or {}
        old_chapters = old_entry.get("chapters") if isinstance(old_entry, dict) else []
        old_counts = {}
        for old in old_chapters or []:
            if not isinstance(old, dict):
                continue
            old_id = str(old.get("id") or "").strip()
            try:
                old_count = max(0, int(old.get("character_count") or 0))
            except Exception:
                old_count = 0
            if old_id:
                old_counts[old_id] = old_count

        changed_count = 0
        for chapter in normalized:
            chapter_id = str(chapter.get("id") or "").strip()
            current_count = int(chapter.get("character_count") or 0)
            previous_count = old_counts.get(chapter_id, 0)
            changed = bool(previous_count > 0 and current_count > 0 and previous_count != current_count)
            chapter["changed"] = changed
            if changed:
                chapter["previous_character_count"] = previous_count
                changed_count += 1
            else:
                chapter.pop("previous_character_count", None)

        checked_at = datetime.utcnow().isoformat()
        self.wd_fanqie_chapter_cache[fanqie_book_id] = {
            "source": "fanqie_bridge",
            "book_id": fanqie_book_id,
            "url": str(fanqie_url or "").strip(),
            "checked_at": checked_at,
            "changed_count": changed_count,
            "chapters": normalized,
        }
        return normalized

    def _wd_get_fanqie_chapter_cache_entry(self, book: Optional[dict]):
        if not isinstance(book, dict):
            return None
        fanqie_url = self._wd_get_fanqie_link(book) or ""
        fanqie_book_id = self._wd_fanqie_book_id_from_url(fanqie_url)
        cache_map = getattr(self, "wd_fanqie_chapter_cache", {}) or {}
        entry = cache_map.get(fanqie_book_id) if fanqie_book_id and isinstance(cache_map, dict) else None
        return entry if isinstance(entry, dict) else None

    def _wd_book_has_changed_fanqie_chapters(self, book: dict) -> bool:
        entry = self._wd_get_fanqie_chapter_cache_entry(book)
        if not entry:
            return False
        try:
            if int(entry.get("changed_count") or 0) > 0:
                return True
        except Exception:
            pass
        return any(bool(ch.get("changed")) for ch in (entry.get("chapters") or []) if isinstance(ch, dict))

    def _wd_fetch_fanqie_toc_from_bridge(self, fanqie_book_id: str) -> list:
        ensure_bridge = getattr(self, "_ensure_fanqie_bridge_ready", None)
        bridge_url = getattr(self, "_fanqie_bridge_url", None)
        if not callable(ensure_bridge) or not callable(bridge_url):
            return []
        if not ensure_bridge():
            raise RuntimeError("không khởi chạy được fanqie_bridge_win.exe")
        signed_url, signed_headers = prepare_bridge_url_and_headers(
            bridge_url("/api/toc"),
            method="GET",
            params={"book_id": str(fanqie_book_id)},
            headers={"Accept": "application/json"},
        )
        response = requests.get(
            signed_url,
            headers=signed_headers,
            proxies=None,
            timeout=40,
        )
        response.raise_for_status()
        payload = response.json() if response.content else {}
        if not isinstance(payload, dict) or payload.get("ok") is False:
            raise RuntimeError(str((payload or {}).get("error") or "bridge trả dữ liệu mục lục không hợp lệ"))
        data = payload.get("data")
        return data if isinstance(data, list) else []

    def _wd_calculate_new_chapters_with_cache(self, book: dict, proxies=None, headers=None):
        first_domain, fanqie_url = self._wd_first_supported_extra_link(book)
        if first_domain != "fanqienovel.com" or not fanqie_url:
            return self._wd_calculate_new_chapters(book, proxies=proxies, headers=headers), None
        toc = self._wd_fetch_fanqie_toc(fanqie_url, proxies=proxies, headers=headers)
        if not isinstance(toc, list) or not toc:
            return self._wd_calculate_new_chapters(book, proxies=proxies, headers=headers), None
        current_total = self._wd_book_chapter_count(book)
        normalized = [self._wd_normalize_fanqie_toc_item(item, idx) for idx, item in enumerate(toc, start=1)]
        remote_total = len(normalized)
        diff = max(0, remote_total - current_total)
        if diff <= 0:
            return 0, None
        cache_entry = {
            "source": "fanqie",
            "url": fanqie_url,
            "book_id": self._wd_fanqie_book_id_from_url(fanqie_url),
            "current_chapters": current_total,
            "remote_total": remote_total,
            "new_count": diff,
            "chapters": normalized[current_total:],
            "checked_at": datetime.utcnow().isoformat(),
        }
        return diff, cache_entry

    def _wd_store_new_chapter_cache_entry(self, book_id: str, entry: Optional[dict]):
        if not book_id:
            return
        if not isinstance(self.wd_new_chapter_cache, dict):
            self.wd_new_chapter_cache = {}
        if isinstance(entry, dict) and int(entry.get("new_count") or 0) > 0:
            self.wd_new_chapter_cache[str(book_id)] = dict(entry)
        else:
            self.wd_new_chapter_cache.pop(str(book_id), None)

    def _wd_get_cached_fanqie_update_plan(self, book: dict):
        if not isinstance(book, dict):
            return None
        bid = str(book.get("id") or "").strip()
        cache_map = getattr(self, "wd_new_chapter_cache", {}) or {}
        entry = cache_map.get(bid) if isinstance(cache_map, dict) else None
        if not isinstance(entry, dict) or entry.get("source") != "fanqie":
            return None
        first_domain, fanqie_url = self._wd_first_supported_extra_link(book)
        if first_domain != "fanqienovel.com":
            return None
        fanqie_url = fanqie_url or ""
        if fanqie_url and entry.get("url") and str(entry.get("url")) != fanqie_url:
            return None
        old_current = int(entry.get("current_chapters") or 0)
        current = self._wd_book_chapter_count(book)
        if current < old_current:
            return None
        chapters = [dict(x) for x in (entry.get("chapters") or []) if isinstance(x, dict)]
        advanced = max(0, current - old_current)
        if advanced > 0:
            chapters = chapters[advanced:]
        remote_total = int(entry.get("remote_total") or (current + len(chapters)))
        new_count = min(len(chapters), max(0, remote_total - current))
        if new_count <= 0:
            self._wd_store_new_chapter_cache_entry(bid, None)
            if isinstance(self.wd_new_chapters, dict):
                self.wd_new_chapters.pop(bid, None)
            return None
        chapters = chapters[:new_count]
        updated_entry = dict(entry)
        updated_entry["current_chapters"] = current
        updated_entry["new_count"] = new_count
        updated_entry["chapters"] = chapters
        self._wd_store_new_chapter_cache_entry(bid, updated_entry)
        if not isinstance(self.wd_new_chapters, dict):
            self.wd_new_chapters = {}
        self.wd_new_chapters[bid] = new_count
        return updated_entry

    def _wd_reduce_new_chapter_cache(self, book_id: str, count: int):
        if not book_id or count <= 0:
            return
        cache_map = getattr(self, "wd_new_chapter_cache", {}) or {}
        entry = cache_map.get(book_id) if isinstance(cache_map, dict) else None
        if not isinstance(entry, dict):
            return
        chapters = [dict(x) for x in (entry.get("chapters") or []) if isinstance(x, dict)]
        remaining = chapters[count:]
        if remaining:
            entry = dict(entry)
            entry["current_chapters"] = int(entry.get("current_chapters") or 0) + count
            entry["new_count"] = len(remaining)
            entry["chapters"] = remaining
            self._wd_store_new_chapter_cache_entry(book_id, entry)
        else:
            self._wd_store_new_chapter_cache_entry(book_id, None)

    def _wd_parse_fanqie_toc_from_api_payload(self, payload) -> list:
        toc = []
        data = payload.get("data") if isinstance(payload, dict) else None
        volumes = data.get("chapterListWithVolume") if isinstance(data, dict) else None
        if not isinstance(volumes, list):
            return toc
        for volume in volumes:
            chapter_list = []
            if isinstance(volume, list):
                chapter_list = volume
            elif isinstance(volume, dict):
                chapter_list = volume.get("chapterList") or volume.get("chapters") or []
            if not isinstance(chapter_list, list):
                continue
            for chapter in chapter_list:
                if not isinstance(chapter, dict):
                    continue
                title = chapter.get("title") or chapter.get("chapterTitle") or chapter.get("name") or ""
                if not title:
                    continue
                cid = chapter.get("itemId") or chapter.get("item_id") or chapter.get("chapterId") or chapter.get("chapter_id")
                toc.append({
                    "num": len(toc) + 1,
                    "id": str(cid or len(toc) + 1),
                    "title": title,
                    "character_count": (
                        chapter.get("characterCount")
                        or chapter.get("character_count")
                        or chapter.get("chapterWordNumber")
                        or chapter.get("chapter_word_number")
                        or 0
                    ),
                })
        return toc

    def _wd_fetch_fanqie_toc(self, fanqie_url: str, proxies=None, headers=None) -> list:
        book_id = None
        try:
            if hasattr(self, "_fanqie_extract_book_id"):
                book_id = self._fanqie_extract_book_id(fanqie_url)
        except Exception:
            book_id = None
        if not book_id:
            match = re.search(r"/(?:page|book|reader)/(\d+)", fanqie_url or "")
            if match:
                book_id = match.group(1)
        if not book_id:
            return []

        merged_headers = dict(self._get_fanqie_headers()) if hasattr(self, "_get_fanqie_headers") else dict(DEFAULT_API_SETTINGS.get("fanqie_headers", {}))
        if isinstance(headers, dict):
            for k, v in headers.items():
                if v:
                    merged_headers[k] = v

        # Ưu tiên bridge local; bridge tự được bật nếu chưa chạy.
        try:
            toc = self._wd_fetch_fanqie_toc_from_bridge(str(book_id))
            if isinstance(toc, list) and toc:
                normalized = self._wd_update_fanqie_chapter_cache(str(book_id), fanqie_url, toc)
                if normalized:
                    return normalized
        except Exception as exc:
            self.log(f"[Wikidich] Fanqie bridge TOC lỗi, fallback web: {exc}")

        # Fallback 1: parse TOC từ page Fanqie.
        try:
            if hasattr(self, "_fanqie_fetch_toc"):
                toc = self._fanqie_fetch_toc(book_id, proxies=proxies, headers=merged_headers)
                if isinstance(toc, list) and toc:
                    return [self._wd_normalize_fanqie_toc_item(item, idx) for idx, item in enumerate(toc, start=1)]
        except Exception as exc:
            self.log(f"[Wikidich] Fanqie web HTML TOC lỗi: {exc}")

        # Fallback 2: API web directory/detail.
        try:
            api_url = f"https://fanqienovel.com/api/reader/directory/detail?bookId={book_id}"
            if hasattr(self, "_fanqie_request_with_retry"):
                resp = self._fanqie_request_with_retry(api_url, headers=merged_headers, proxies=proxies)
            else:
                resp = requests.get(api_url, headers=merged_headers, proxies=proxies, timeout=30)
            resp.raise_for_status()
            payload = resp.json()
            toc = self._wd_parse_fanqie_toc_from_api_payload(payload)
            if isinstance(toc, list) and toc:
                return [self._wd_normalize_fanqie_toc_item(item, idx) for idx, item in enumerate(toc, start=1)]
        except Exception as exc:
            self.log(f"[Wikidich] Fanqie web API TOC lỗi: {exc}")
        return []

    def _wd_fetch_fanqie_chapter_count(self, fanqie_url: str, proxies=None, headers=None):
        toc = self._wd_fetch_fanqie_toc(fanqie_url, proxies=proxies, headers=headers)
        if isinstance(toc, list) and toc:
            return len(toc)
        return None

    def _wd_fetch_details_for_new_books(
        self,
        session,
        data: dict,
        new_ids: list,
        current_user: str,
        delay: float,
        proxies=None,
        skip_chapter_count: bool = False,
    ):
        total = len(new_ids)
        if total == 0:
            return
        self.log(f"[Wikidich] Lấy chi tiết cho {total} truyện mới thêm.")
        for idx, bid in enumerate(new_ids, start=1):
            self._wd_ensure_not_cancelled()
            book = data.get("books", {}).get(bid)
            if not book:
                continue
            try:
                updated = wikidich_ext.fetch_book_detail(
                    session,
                    book,
                    current_user,
                    base_url=self._wd_get_base_url(),
                    proxies=proxies,
                    skip_chapter_count=bool(skip_chapter_count),
                )
                data["books"][bid] = updated
            except requests.HTTPError as http_err:
                resp_cf = getattr(http_err, "response", None)
                if self._wd_detect_cloudflare(resp_cf):
                    self.log("[Wikidich] Bị Cloudflare khi lấy chi tiết truyện mới, tạm dừng.")
                    raise wikidich_ext.CloudflareBlocked(data, next_start=len(data.get("book_ids", []) or []), page_size=0)
                self.log(f"[Wikidich] Lỗi khi tải {book.get('title', bid)}: {http_err}")
            except Exception as exc:
                self.log(f"[Wikidich] Lỗi khi tải {book.get('title', bid)}: {exc}")
            self._wd_progress_callback("detail", idx, total, f"Chi tiết mới {idx}/{total}")
            if delay > 0:
                time.sleep(delay)

    def _wd_get_cover_cache_dir(self) -> str:
        """Trả về đường dẫn thư mục cache ảnh bìa."""
        cache_dir = os.path.join(BASE_DIR, "local", "cover_cache")
        os.makedirs(cache_dir, exist_ok=True)
        return cache_dir

    def _wd_get_cover_cache_path(self, url: str) -> str:
        """Tạo đường dẫn file cache từ URL ảnh bìa."""
        import hashlib
        url_hash = hashlib.md5(url.encode('utf-8')).hexdigest()
        return os.path.join(self._wd_get_cover_cache_dir(), f"{url_hash}.jpg")

    def _wd_load_cover_from_disk(self, url: str):
        """Đọc ảnh bìa từ cache đĩa. Trả về PhotoImage hoặc None."""
        cache_path = self._wd_get_cover_cache_path(url)
        if not os.path.isfile(cache_path):
            return None
        try:
            img = Image.open(cache_path)
            img.thumbnail((220, 320))
            return ImageTk.PhotoImage(img)
        except Exception:
            return None

    def _wd_save_cover_to_disk(self, url: str, img_bytes: bytes):
        """Lưu ảnh bìa vào cache đĩa."""
        try:
            cache_path = self._wd_get_cover_cache_path(url)
            with open(cache_path, 'wb') as f:
                f.write(img_bytes)
        except Exception:
            pass

    def _wd_clear_cover_cache(self):
        """Xóa toàn bộ cache ảnh bìa (cả memory và đĩa)."""
        self._wd_cover_cache.clear()
        cache_dir = self._wd_get_cover_cache_dir()
        try:
            import shutil
            if os.path.isdir(cache_dir):
                shutil.rmtree(cache_dir, ignore_errors=True)
                os.makedirs(cache_dir, exist_ok=True)
        except Exception:
            pass

    def _wd_get_cover_cache_size(self) -> int:
        """Trả về kích thước cache ảnh bìa (bytes)."""
        cache_dir = self._wd_get_cover_cache_dir()
        total = 0
        try:
            for f in os.listdir(cache_dir):
                fp = os.path.join(cache_dir, f)
                if os.path.isfile(fp):
                    total += os.path.getsize(fp)
        except Exception:
            pass
        return total

    def _wd_display_cover(self, url: str):
        if not url:
            self.wd_cover_label.config(image='', text="(Không có bìa)")
            return
        # Kiểm tra cache memory trước
        if url in self._wd_cover_cache:
            photo = self._wd_cover_cache[url]
            self.wd_cover_label.config(image=photo, text="")
            self.wd_cover_label.image = photo
            return
        # Kiểm tra cache đĩa
        photo = self._wd_load_cover_from_disk(url)
        if photo:
            self._wd_cover_cache[url] = photo
            self.wd_cover_label.config(image=photo, text="")
            self.wd_cover_label.image = photo
            return

        def _worker():
            try:
                proxies = self._get_proxy_for_request('images')
                cookies = load_browser_cookie_jar(
                    self._wd_get_cookie_domains(),
                    cookie_db_path=self._wd_get_cookie_db_path()
                )
                headers = {
                    "Referer": self._wd_get_base_url() + "/",
                    "User-Agent": self._browser_user_agent or DEFAULT_API_SETTINGS['wiki_headers'].get("User-Agent"),
                    "Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
                }
                headers = {k: v for k, v in headers.items() if v}
                resp = requests.get(url, timeout=25, proxies=proxies, headers=headers, cookies=cookies)
                resp.raise_for_status()
                img_bytes = resp.content
                # Lưu vào cache đĩa
                self._wd_save_cover_to_disk(url, img_bytes)
                img = Image.open(io.BytesIO(img_bytes))
                img.thumbnail((220, 320))
                photo = ImageTk.PhotoImage(img)
            except Exception:
                photo = None
            self.after(0, lambda: self._wd_set_cover_image(url, photo))
        threading.Thread(target=_worker, daemon=True).start()

    def _wd_set_cover_image(self, url: str, photo):
        if photo:
            self._wd_cover_cache[url] = photo
            self.wd_cover_label.config(image=photo, text="")
            self.wd_cover_label.image = photo
        else:
            self.wd_cover_label.config(image='', text="(Không tải được bìa)")
            self.wd_cover_label.image = None

    def _wd_refresh_current_cover(self):
        book = getattr(self, "wd_selected_book", None)
        if not book:
            return
        url = book.get("cover_url") or ""
        if not url:
            return
        self.log("[Wikidich] Refresh bìa: bắt đầu tải lại.")
        self.wd_cover_label.config(text="(Đang tải...)")

        def _worker():
            try:
                proxies = self._get_proxy_for_request('images')
                cookies = load_browser_cookie_jar(
                    self._wd_get_cookie_domains(),
                    cookie_db_path=self._wd_get_cookie_db_path()
                )
                headers = {
                    "Referer": self._wd_get_base_url() + "/",
                    "User-Agent": self._browser_user_agent or DEFAULT_API_SETTINGS['wiki_headers'].get("User-Agent"),
                    "Accept": "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
                }
                headers = {k: v for k, v in headers.items() if v}
                resp = requests.get(url, timeout=25, proxies=proxies, headers=headers, cookies=cookies)
                resp.raise_for_status()
                img_bytes = resp.content
                self._wd_save_cover_to_disk(url, img_bytes)
                img = Image.open(io.BytesIO(img_bytes))
                img.thumbnail((220, 320))
                photo = ImageTk.PhotoImage(img)
                self.log("[Wikidich] Refresh bìa: tải thành công.")
                self.after(0, lambda: self._wd_set_cover_image(url, photo))
            except Exception:
                self.log("[Wikidich] Refresh bìa: lỗi, dùng lại cache cũ.")
                self.after(0, lambda: self._wd_display_cover(url))

        threading.Thread(target=_worker, daemon=True).start()

    def _wd_get_cache_path(self):
        return (self._wd_cache_paths or {}).get(getattr(self, "wd_site", "wikidich"), self.wikidich_cache_path)

    def _wd_rewrite_url_domain_for_site(self, url: str, site: Optional[str] = None) -> str:
        raw = (url or "").strip()
        if not raw:
            return raw
        try:
            target = urlparse(self._wd_get_configured_domain(site))
            parsed = urlparse(raw)
            if not parsed.netloc:
                return raw
            if parsed.scheme and parsed.scheme.lower() not in ("http", "https"):
                return raw
            host = (parsed.hostname or "").lower()
            target_host = (target.hostname or "").lower()
            if not target_host or host == target_host:
                return raw
            new_netloc = target.netloc
            if parsed.port and ":" not in new_netloc:
                new_netloc = f"{new_netloc}:{parsed.port}"
            rewritten = parsed._replace(scheme=target.scheme or "https", netloc=new_netloc)
            return rewritten.geturl()
        except Exception:
            return raw

    def _wd_rewrite_cached_domains_if_needed(self) -> int:
        data = self.wikidich_data if isinstance(getattr(self, "wikidich_data", None), dict) else {}
        books = data.get("books") if isinstance(data, dict) else None
        if not isinstance(books, dict):
            return 0
        changed = 0
        site = getattr(self, "wd_site", "wikidich")
        for _bid, book in books.items():
            if not isinstance(book, dict):
                continue
            for key in ("url", "cover_url"):
                old = book.get(key)
                if not isinstance(old, str) or not old:
                    continue
                new = self._wd_rewrite_url_domain_for_site(old, site)
                if new != old:
                    book[key] = new
                    changed += 1
            chapter_list = book.get("chapter_list")
            if isinstance(chapter_list, list):
                for ch in chapter_list:
                    if not isinstance(ch, dict):
                        continue
                    old = ch.get("url")
                    if not isinstance(old, str) or not old:
                        continue
                    new = self._wd_rewrite_url_domain_for_site(old, site)
                    if new != old:
                        ch["url"] = new
                        changed += 1
        return changed

    def _wd_load_cache(self):
        cached = wikidich_ext.load_cache(self._wd_get_cache_path())
        if cached:
            self.wikidich_data = cached
            self.wd_new_chapters = dict(cached.get("_new_chapters") or {})
            self.wd_new_chapter_cache = dict(cached.get("_new_chapter_cache") or {})
            self.wd_fanqie_chapter_cache = dict(cached.get("_fanqie_chapter_cache") or {})
            domain_changed = self._wd_rewrite_cached_domains_if_needed()
            if domain_changed > 0:
                self.log(f"[Wikidich] Đã cập nhật {domain_changed} URL theo domain cài đặt.")
                self._wd_save_cache()
        else:
            # Reset về trống nếu không có cache (tránh giữ data cũ từ tab/profile khác)
            self.wikidich_data = {"username": None, "book_ids": [], "books": {}, "synced_at": None}
            self.wikidich_filtered = []
            self.wd_new_chapters = {}
            self.wd_new_chapter_cache = {}
            self.wd_fanqie_chapter_cache = {}
        self._wd_update_user_label()
        self._wd_refresh_category_options()
        self._wd_apply_filters()
        try:
            self._wd_load_autoupdate_state()
        except Exception:
            pass

    def _wd_save_cache(self):
        try:
            if self.wikidich_data.get('book_ids'):
                self.wikidich_data["_new_chapters"] = dict(getattr(self, "wd_new_chapters", {}) or {})
                self.wikidich_data["_new_chapter_cache"] = dict(getattr(self, "wd_new_chapter_cache", {}) or {})
                self.wikidich_data["_fanqie_chapter_cache"] = dict(getattr(self, "wd_fanqie_chapter_cache", {}) or {})
                wikidich_ext.save_cache(self._wd_get_cache_path(), self.wikidich_data)
        except Exception as e:
            self.log(f"[Wikidich] Không thể lưu cache: {e}")

    def _wd_get_works_source(self) -> dict:
        if not isinstance(self.wikidich_data, dict):
            return {}
        source = self.wikidich_data.get("works_source")
        if isinstance(source, dict):
            return source
        if self.wikidich_data.get("book_ids"):
            return {"type": "official"}
        return {}

    def _wd_is_foreign_works(self) -> bool:
        source = self._wd_get_works_source()
        if source.get("type") != "foreign":
            return False
        return bool(self.wikidich_data.get("book_ids") or [])

    def _wd_can_fetch_foreign_works(self) -> bool:
        if not (self.wikidich_data.get("book_ids") or []):
            return True
        return self._wd_is_foreign_works()

    def _wd_set_link_frame_visible(self, visible: bool):
        frame = getattr(self, "wd_link_frame", None)
        if not frame:
            return
        if visible:
            if getattr(self, "_wd_link_frame_grid", None):
                try:
                    frame.grid(**self._wd_link_frame_grid)
                except Exception:
                    frame.grid()
            else:
                frame.grid()
        else:
            if not getattr(self, "_wd_link_frame_grid", None):
                try:
                    self._wd_link_frame_grid = frame.grid_info()
                except Exception:
                    self._wd_link_frame_grid = None
            try:
                frame.grid_remove()
            except Exception:
                pass

    def _wd_update_foreign_mode_ui(self):
        if getattr(self, "_wd_foreign_ui_guard", False):
            return
        foreign = self._wd_is_foreign_works()
        can_foreign = self._wd_can_fetch_foreign_works()
        was_foreign = getattr(self, "_wd_foreign_ui_active", False)
        menu = getattr(self, "wd_sync_menu", None)
        if menu:
            try:
                menu.entryconfig("Cập nhật", state=tk.DISABLED if foreign else tk.NORMAL)
            except Exception:
                pass
            try:
                menu.entryconfig("Tải work", state=tk.DISABLED if foreign else tk.NORMAL)
            except Exception:
                pass
            try:
                menu.entryconfig("Tải Works (không chính chủ)", state=tk.NORMAL if can_foreign else tk.DISABLED)
            except Exception:
                pass
        tools_menu = getattr(self, "wd_tools_menu", None)
        if tools_menu:
            try:
                tools_menu.entryconfig("Liên kết", state=tk.DISABLED if foreign else tk.NORMAL)
            except Exception:
                pass
        if foreign:
            self._wd_foreign_ui_active = True
            self._wd_set_link_frame_visible(False)
            for btn in (getattr(self, "wd_auto_update_btn", None), getattr(self, "wd_edit_book_btn", None), getattr(self, "wd_update_button", None)):
                if btn:
                    btn.config(state=tk.DISABLED)
                    self._wd_set_flow_button_visible(btn, False)
            self._wd_update_manual_origin_ui(getattr(self, "wd_selected_book", None))
            self._wd_update_auto_menu_state()
            return
        if was_foreign:
            self._wd_foreign_ui_active = False
        self._wd_set_link_frame_visible(True)
        if was_foreign:
            for btn in (getattr(self, "wd_edit_book_btn", None), getattr(self, "wd_update_button", None)):
                if btn:
                    self._wd_set_flow_button_visible(btn, True)
            self._wd_foreign_ui_guard = True
            try:
                self._wd_show_detail(getattr(self, "wd_selected_book", None))
            finally:
                self._wd_foreign_ui_guard = False
        self._wd_update_manual_origin_ui(getattr(self, "wd_selected_book", None))
        self._wd_update_auto_menu_state()

    def _wd_parse_foreign_user_input(self, raw: str) -> str:
        raw = (raw or "").strip()
        if not raw:
            return ""
        slug = ""
        try:
            parsed = urlparse(raw)
            if parsed.scheme or parsed.netloc:
                path = parsed.path or ""
                match = re.search(r"/user/([^/]+)", path)
                if match:
                    slug = match.group(1)
        except Exception:
            slug = ""
        if not slug:
            match = re.search(r"/user/([^/]+)/works", raw)
            if match:
                slug = match.group(1)
        if not slug:
            slug = raw.split()[0]
        return unquote(slug).strip()

    def _wd_extract_book_id_from_url(self, url: str) -> str:
        url = (url or "").strip()
        if not url:
            return ""
        try:
            path = urlparse(url).path.rstrip("/")
            slug = path.split("/")[-1]
            if not slug:
                return ""
            slug = unquote(slug)
            if "-" in slug:
                return slug.rsplit("-", 1)[-1]
            return slug
        except Exception:
            return ""

    def _wd_has_manage_rights(self, flags: dict) -> bool:
        if not isinstance(flags, dict):
            return False
        return bool(
            flags.get("poster")
            or flags.get("managerOwner")
            or flags.get("managerGuest")
            or flags.get("editorOwner")
            or flags.get("editorGuest")
        )

    def _wd_prompt_deep_add_urls(self, missing_count: int) -> list:
        if missing_count > 0:
            prompt = (
                f"Đã gặp truyện mới nhất trong local nhưng vẫn thiếu {missing_count} truyện so với server.\n"
                f"Số truyện dự kiến thêm từ URL thủ công: tối đa {missing_count}.\n"
                "Nếu bạn vừa thêm truyện nằm sâu, hãy nhập URL (mỗi dòng 1 URL).\n"
                "Bạn phải là chủ truyện / đồng quản lý / biên tập truyện đó thì mới thêm được.\n"
                "Bỏ trống để bỏ qua."
            )
        else:
            prompt = (
                "Bạn có muốn nhập URL truyện mới thủ công không?\n"
                "Nhập URL (mỗi dòng 1 URL). Bạn phải là chủ/đồng quản lý/biên tập truyện đó.\n"
                "Bỏ trống để bỏ qua."
            )
        raw = self._wd_sync_prompt(lambda: self._wd_prompt_multiline_text("Nhập URL truyện mới", prompt))
        if not raw:
            return []
        parts = re.split(r"[\r\n\t ,]+", raw.strip())
        urls = []
        seen = set()
        for p in parts:
            u = p.strip()
            if not u:
                continue
            if u in seen:
                continue
            seen.add(u)
            urls.append(u)
        return urls

    def _wd_fetch_deep_books_by_urls(self, session, urls: list, user_slug: str, proxies=None) -> list:
        added = []
        if not urls:
            return added
        base_url = self._wd_get_base_url()
        existing_ids = set()
        try:
            existing_ids = {str(bid).strip() for bid in (self.wikidich_data.get("book_ids") or []) if str(bid).strip()}
        except Exception:
            existing_ids = set()
        seen_input_urls = set()
        invalid_count = 0
        duplicate_count = 0
        no_right_count = 0
        error_count = 0
        for raw in urls:
            url = self._wd_normalize_url_for_site(raw)
            bid = self._wd_extract_book_id_from_url(url)
            if not url or not bid:
                self.log(f"[Wikidich] URL không hợp lệ: {raw}")
                invalid_count += 1
                continue
            input_key = url.rstrip("/")
            if input_key in seen_input_urls:
                self.log(f"[Wikidich] Bỏ qua URL trùng trong input: {raw}")
                duplicate_count += 1
                continue
            seen_input_urls.add(input_key)
            book = {"id": bid, "url": url, "title": ""}
            try:
                updated = wikidich_ext.fetch_book_detail(
                    session,
                    book,
                    user_slug,
                    base_url=base_url,
                    proxies=proxies,
                    skip_chapter_count=False
                )
                flags = updated.get("flags") or {}
                if not self._wd_has_manage_rights(flags):
                    self.log(
                        f"[Wikidich] Bỏ qua '{updated.get('title') or bid}': không có quyền "
                        "(chủ/đồng quản lý/biên tập)."
                    )
                    no_right_count += 1
                    continue
                updated = dict(updated)
                real_bid = str(updated.get("id") or bid or "").strip()
                if not real_bid:
                    self.log(f"[Wikidich] Không lấy được book_id thật từ URL: {raw}")
                    invalid_count += 1
                    continue
                if real_bid in existing_ids:
                    self.log(f"[Wikidich] Bỏ qua ID đã có trong local: {real_bid}")
                    duplicate_count += 1
                    continue
                updated["id"] = real_bid
                updated["url"] = self._wd_normalize_url_for_site(updated.get("url") or url)
                updated["manual_added"] = True
                added.append(updated)
                existing_ids.add(real_bid)
            except Exception as e:
                self.log(f"[Wikidich] Không thể thêm truyện từ URL {raw}: {e}")
                error_count += 1
        self.log(
            f"[Wikidich] URL thủ công: thêm={len(added)}, trùng={duplicate_count}, "
            f"sai_url={invalid_count}, không_quyền={no_right_count}, lỗi={error_count}."
        )
        return added

    def _wd_parse_foreign_work_item(self, node, base_url: str) -> Optional[dict]:
        try:
            title_anchor = node.select_one(".info-col a[href]") or node.select_one(".cover-wrapper[href]")
            title_el = node.select_one(".book-title")
            title = title_el.get_text(strip=True) if title_el else ""
            url = urljoin(base_url, title_anchor.get("href", "")) if title_anchor else ""
            book_id = ""
            for holder in (title_anchor, node):
                if not holder:
                    continue
                book_id = (
                    holder.get("data-book-id")
                    or holder.get("data-bookid")
                    or holder.get("data-book")
                    or ""
                )
                if book_id:
                    break
            if not book_id:
                book_id = self._wd_extract_book_id_from_url(url)
            if not book_id or not url:
                return None
            cover_img = node.select_one(".cover-col img") or node.select_one(".cover-wrapper img")
            cover_url = urljoin(base_url, cover_img.get("src", "")) if cover_img else ""
            author_el = node.select_one(".book-author a") or node.select_one(".book-author")
            author = author_el.get_text(strip=True) if author_el else ""

            status = ""
            tags = []
            publisher_id = ""
            for p in node.select(".book-publisher"):
                text = p.get_text(strip=True)
                if not text:
                    continue
                anchor = p.select_one("a")
                href = anchor.get("href", "") if anchor else ""
                if href.startswith("/user/") and not publisher_id:
                    publisher_id = unquote(href.split("/user/", 1)[-1].split("/", 1)[0])
                    continue
                if "status=" in href:
                    status = text
                    continue
                tags.append(text)

            stats = {"views": None, "rating": None, "comments": None}
            for span in node.select(".book-stats"):
                icon = span.select_one("i")
                value_node = span.select_one("[data-ready]") or span
                raw = value_node.get_text(strip=True)
                icon_name = (
                    icon.get_text(strip=True)
                    if icon and "material-icons" in (icon.get("class") or [])
                    else (icon.get("class", [""])[0] if icon else "")
                )
                if icon_name == "visibility":
                    stats["views"] = wikidich_ext._parse_abbr(raw)
                elif icon_name == "star":
                    stats["rating"] = wikidich_ext._parse_abbr(raw)
                elif "fa-comment" in icon_name:
                    stats["comments"] = wikidich_ext._parse_abbr(raw)

            return {
                "id": book_id,
                "title": title,
                "title_norm": wikidich_ext._normalize(title),
                "author": author,
                "author_norm": wikidich_ext._normalize(author),
                "status": status,
                "status_norm": wikidich_ext._normalize(status),
                "url": url,
                "cover_url": cover_url,
                "stats": stats,
                "chapters": None,
                "updated_text": "",
                "updated_iso": "",
                "updated_ts": 0,
                "collections": [],
                "tags": tags,
                "summary": "",
                "summary_norm": "",
                "flags": wikidich_ext._default_flags(),
                "extra_links": [],
                "collected_at": datetime.utcnow().isoformat(),
                "publisher_id": publisher_id,
            }
        except Exception:
            return None

    def _wd_parse_foreign_works_page(self, html_text: str, base_url: str):
        soup = BeautifulSoup(html_text, "html.parser")
        items = []
        for node in soup.select(".book-list .book-item"):
            item = self._wd_parse_foreign_work_item(node, base_url)
            if item:
                items.append(item)
        if not items:
            for node in soup.select(".book-list .book-info"):
                try:
                    item = wikidich_ext._parse_book_node(node, base_url)
                except Exception:
                    item = None
                if item:
                    items.append(item)
        total = None
        starts = []
        for a in soup.select("ul.pagination a[href]"):
            href = (a.get("href") or "").strip()
            if "start=" not in href:
                continue
            parsed = urlparse(href)
            qs = parse_qs(parsed.query)
            start_vals = qs.get("start") or []
            if start_vals and str(start_vals[0]).lstrip("-").isdigit():
                starts.append(int(start_vals[0]))
        if starts:
            page_size = len(items)
            if page_size:
                total = max(starts) + page_size
        return items, total

    def _wd_prompt_fetch_foreign_works(self):
        if self._wd_loading:
            messagebox.showinfo("Đang chạy", "Đang có tác vụ Wikidich khác đang chạy.")
            return
        if not self._wd_can_fetch_foreign_works():
            messagebox.showinfo(
                "Không thể tải",
                "Profile này đang có Works chính chủ. Hãy dùng profile trống hoặc profile đã tải Works không chính chủ.",
                parent=self
            )
            return
        raw = simpledialog.askstring(
            "Tải Works không chính chủ",
            "Nhập URL Works hoặc user_id cần tải:",
            parent=self
        )
        if not raw:
            return
        user_slug = self._wd_parse_foreign_user_input(raw)
        if not user_slug:
            messagebox.showerror("Không hợp lệ", "Không đọc được user_id từ input.", parent=self)
            return
        self._wd_load_foreign_resume_state()
        resume_state = getattr(self, "_wd_resume_foreign_works", None) or {}
        resume_slug = (resume_state.get("user_slug") or "").strip()
        if resume_slug and resume_slug != user_slug:
            self._wd_clear_foreign_resume_state()
        if self.wikidich_data.get("book_ids"):
            confirm = messagebox.askyesno(
                "Ghi đè Works",
                "Đang có Works không chính chủ trong profile.\nBạn muốn tải lại và ghi đè dữ liệu hiện có?",
                parent=self
            )
            if not confirm:
                return
        self._wd_cancel_requested = False
        threading.Thread(target=self._wd_fetch_foreign_works_worker, args=(user_slug, raw), daemon=True).start()

    def _wd_fetch_foreign_works_worker(self, user_slug: str, input_label: str):
        pythoncom.CoInitialize()
        self._wd_loading = True
        self._wd_loading_site = getattr(self, "wd_site", "wikidich")
        self._wd_cancel_requested = False
        cancelled = False
        existing_data = None
        start_offset = None
        page_size_hint = None
        checkpoint_data = None
        checkpoint_next_start = None
        checkpoint_page_size = 0
        self.log(f"[Wikidich] Bắt đầu tải Works (không chính chủ): {user_slug}")
        self._wd_set_progress("Đang tải Works (không chính chủ)...", 0, 0)
        try:
            self._wd_load_foreign_resume_state()
            resume_state = getattr(self, "_wd_resume_foreign_works", None) or {}
            resume_slug = (resume_state.get("user_slug") or "").strip()
            existing_data = resume_state.get("data") if resume_slug == user_slug else None
            start_offset = resume_state.get("next_start") if resume_slug == user_slug else None
            page_size_hint = resume_state.get("page_size") if resume_slug == user_slug else None
            if existing_data:
                start_msg = start_offset if start_offset is not None else len(existing_data.get("book_ids", []))
                self.log(f"[Wikidich] Tiếp tục Works (không chính chủ) từ vị trí {start_msg}")
                checkpoint_data = {
                    "username": user_slug,
                    "book_ids": list(existing_data.get("book_ids") or []),
                    "books": dict(existing_data.get("books") or {}),
                    "synced_at": existing_data.get("synced_at") or datetime.utcnow().isoformat(),
                    "total_count": existing_data.get("total_count") or len(existing_data.get("book_ids") or []),
                }
                checkpoint_next_start = start_offset if start_offset is not None else len(checkpoint_data.get("book_ids") or [])
                try:
                    checkpoint_page_size = int(page_size_hint or 0)
                except Exception:
                    checkpoint_page_size = 0
            session, _user, proxies = self._wd_build_wiki_session(include_user=False)
            if not session:
                self.after(0, lambda: messagebox.showerror(
                    "Thiếu cookie",
                    "Không đọc được cookie Wikidich từ trình duyệt tích hợp. Hãy đăng nhập rồi thử lại.",
                    parent=self
                ))
                self.log("[Wikidich] Không có cookie, dừng tải.")
                return
            try:
                user_check = wikidich_ext.fetch_current_user(session, base_url=self._wd_get_base_url(), proxies=proxies) or ""
            except Exception:
                user_check = ""
            if user_check:
                self.log(f"[Wikidich] Đăng nhập: {user_check}")
            else:
                self.log("[Wikidich] Không tìm thấy 'Hồ sơ của tôi' -> chưa đăng nhập.")
            try:
                resp_probe = session.get(self._wd_get_base_url(), timeout=25, proxies=proxies)
                self._wd_log_request_headers(resp_probe, "Probe")
                if self._wd_detect_cloudflare(resp_probe):
                    self._wd_pause_for_cloudflare(self._wd_get_base_url())
                    return
            except Exception:
                pass
            wiki_delay_min, wiki_delay_max = self._get_delay_range(
                'wiki_delay_min',
                'wiki_delay_max',
                DEFAULT_API_SETTINGS['wiki_delay_min'],
                DEFAULT_API_SETTINGS['wiki_delay_max']
            )
            delay_avg = (wiki_delay_min + wiki_delay_max) / 2 if wiki_delay_max > 0 else 0
            base_url = self._wd_get_base_url()
            works_url = f"{base_url}/user/{quote(user_slug)}/works"
            book_ids = list(existing_data.get("book_ids") or []) if existing_data else []
            books = dict(existing_data.get("books") or {}) if existing_data else {}
            previous_books = {}
            try:
                previous_books = dict((self.wikidich_data or {}).get("books") or {})
            except Exception:
                previous_books = {}
            if isinstance(existing_data, dict):
                for old_bid, old_book in (existing_data.get("books") or {}).items():
                    if old_bid and old_bid not in previous_books and isinstance(old_book, dict):
                        previous_books[old_bid] = old_book
            total_count = None
            start = start_offset if start_offset is not None else len(book_ids)
            page_size = page_size_hint
            while True:
                params = {"start": start} if start else {}
                resp = session.get(works_url, params=params, timeout=50, proxies=proxies)
                if self._wd_detect_cloudflare(resp):
                    partial = {
                        "username": user_slug,
                        "book_ids": book_ids,
                        "books": books,
                        "synced_at": datetime.utcnow().isoformat(),
                        "total_count": total_count if total_count is not None else len(book_ids),
                    }
                    raise wikidich_ext.CloudflareBlocked(partial, next_start=start, page_size=page_size or 0)
                resp.raise_for_status()
                items, total = self._wd_parse_foreign_works_page(resp.text, base_url)
                if start == 0 and not items:
                    self.log(f"[Wikidich] Không tìm thấy Works cho user '{user_slug}' (danh sách rỗng).")
                    self.after(0, lambda: messagebox.showinfo(
                        "Không có Works",
                        f"Không tìm thấy Works cho user '{user_slug}'.\n"
                        "Có thể user không có truyện hoặc bạn chưa đăng nhập đúng tài khoản.",
                        parent=self
                    ))
                if total is not None and total_count is None:
                    total_count = total
                if not items:
                    break
                for item in items:
                    bid = item.get("id")
                    if not bid:
                        continue
                    old_book = previous_books.get(bid)
                    if isinstance(old_book, dict):
                        old_links = list(old_book.get("extra_links") or [])
                        if old_links and not (item.get("extra_links") or []):
                            item = dict(item)
                            item["extra_links"] = old_links
                    if bid not in books:
                        book_ids.append(bid)
                    books[bid] = item
                if page_size is None:
                    page_size = len(items)
                next_start = start + (page_size or 0)
                partial = {
                    "username": user_slug,
                    "book_ids": book_ids,
                    "books": books,
                    "synced_at": datetime.utcnow().isoformat(),
                    "total_count": total_count if total_count is not None else len(book_ids),
                }
                checkpoint_data = {
                    "username": user_slug,
                    "book_ids": list(book_ids),
                    "books": dict(books),
                    "synced_at": partial.get("synced_at"),
                    "total_count": partial.get("total_count"),
                }
                checkpoint_next_start = next_start
                checkpoint_page_size = page_size or checkpoint_page_size or 0
                self._wd_resume_foreign_works = {
                    "user_slug": user_slug,
                    "data": partial,
                    "next_start": next_start,
                    "page_size": page_size or 0,
                }
                self._wd_save_foreign_resume_state()
                if total_count is None:
                    self._wd_progress_callback("works", len(book_ids), 0, f"Đã lấy {len(book_ids)} truyện")
                else:
                    self._wd_progress_callback("works", len(book_ids), total_count, f"Đã lấy {len(book_ids)} truyện")
                if not page_size:
                    break
                if total_count is not None and len(book_ids) >= total_count:
                    break
                start = next_start
                if delay_avg:
                    time.sleep(delay_avg)
            self._wd_ensure_not_cancelled()
            data = {
                "username": user_slug,
                "book_ids": book_ids,
                "books": books,
                "synced_at": datetime.utcnow().isoformat(),
                "total_count": total_count if total_count is not None else len(book_ids),
            }
            self.log(f"[Wikidich] Đã lấy {len(book_ids)} works (không chính chủ).")
            self.wikidich_data = data
            self.wikidich_data["works_source"] = {
                "type": "foreign",
                "user_slug": user_slug,
                "input": input_label,
                "site": getattr(self, "wd_site", "wikidich"),
                "fetched_at": datetime.utcnow().isoformat(),
            }
            self._wd_update_user_label()
            self._wd_save_cache()
            self.after(0, self._wd_refresh_category_options)
            self.after(0, self._wd_apply_filters)
            self._wd_set_progress(f"Đã tải {len(data.get('book_ids', []))} works", len(data.get('book_ids', [])), len(data.get('book_ids', [])))
            self._wd_clear_foreign_resume_state()
        except wikidich_ext.CloudflareBlocked as cf_exc:
            partial = cf_exc.partial_data or {}
            self.wikidich_data = partial or self.wikidich_data
            if isinstance(self.wikidich_data, dict):
                self.wikidich_data["works_source"] = {
                    "type": "foreign",
                    "user_slug": user_slug,
                    "input": input_label,
                    "site": getattr(self, "wd_site", "wikidich"),
                    "fetched_at": datetime.utcnow().isoformat(),
                }
            self._wd_resume_foreign_works = {
                "user_slug": user_slug,
                "data": partial,
                "next_start": cf_exc.next_start,
                "page_size": cf_exc.page_size,
            }
            self._wd_save_foreign_resume_state()
            total = partial.get("total_count") or 0
            current = len(partial.get("book_ids") or [])
            self._wd_set_progress("Tạm dừng: cần vượt Cloudflare", current, total or 1)
            self._wd_save_cache()
            self._wd_pause_for_cloudflare(self._wd_get_base_url())
            return
        except WikidichCancelled:
            cancelled = True
            try:
                if isinstance(checkpoint_data, dict):
                    self._wd_resume_foreign_works = {
                        "user_slug": user_slug,
                        "data": checkpoint_data,
                        "next_start": int(checkpoint_next_start if checkpoint_next_start is not None else len(checkpoint_data.get("book_ids") or [])),
                        "page_size": int(checkpoint_page_size or page_size_hint or 0),
                    }
                    self._wd_save_foreign_resume_state()
                elif isinstance(existing_data, dict):
                    self._wd_resume_foreign_works = {
                        "user_slug": user_slug,
                        "data": existing_data,
                        "next_start": int(start_offset if start_offset is not None else len(existing_data.get("book_ids") or [])),
                        "page_size": int(page_size_hint or 0),
                    }
                    self._wd_save_foreign_resume_state()
            except Exception as ck_exc:
                self.log(f"[Wikidich] Không lưu được checkpoint Works không chính chủ khi hủy: {ck_exc}")
            self.log("[Wikidich] Đã hủy tải Works theo yêu cầu người dùng.")
            self._wd_mark_cancelled()
        except Exception as e:
            try:
                if isinstance(checkpoint_data, dict):
                    self._wd_resume_foreign_works = {
                        "user_slug": user_slug,
                        "data": checkpoint_data,
                        "next_start": int(checkpoint_next_start if checkpoint_next_start is not None else len(checkpoint_data.get("book_ids") or [])),
                        "page_size": int(checkpoint_page_size or page_size_hint or 0),
                    }
                    self._wd_save_foreign_resume_state()
                elif isinstance(existing_data, dict):
                    self._wd_resume_foreign_works = {
                        "user_slug": user_slug,
                        "data": existing_data,
                        "next_start": int(start_offset if start_offset is not None else len(existing_data.get("book_ids") or [])),
                        "page_size": int(page_size_hint or 0),
                    }
                    self._wd_save_foreign_resume_state()
            except Exception as ck_exc:
                self.log(f"[Wikidich] Không lưu được checkpoint Works không chính chủ khi lỗi: {ck_exc}")
            self.log(f"[Wikidich] Lỗi tải works không chính chủ: {e}")
            self.after(0, lambda: messagebox.showerror("Lỗi Wikidich", f"Không thể tải works: {e}", parent=self))
        finally:
            self._wd_loading = False
            self._wd_loading_site = None
            self._wd_cancel_requested = False
            pythoncom.CoUninitialize()
            self._wd_progress_running = False
            if not cancelled:
                self._wd_set_progress("Chờ thao tác...", 0, 1)
            if not getattr(self, "_wd_resume_foreign_works", None):
                self._wd_clear_foreign_resume_state()

    def _wd_refresh_table_from_ram(self):
        """Làm mới bảng từ data hiện có trong RAM (không tải lại từ đĩa/server)."""
        try:
            self._wd_apply_filters()
        except Exception as e:
            self.log(f"[Wikidich] Lỗi khi refresh bảng: {e}")

    def _open_api_settings_dialog(self):        
        current = self.api_settings or {}
        wiki_min = current.get('wiki_delay_min', DEFAULT_API_SETTINGS['wiki_delay_min'])
        wiki_max = current.get('wiki_delay_max', DEFAULT_API_SETTINGS['wiki_delay_max'])
        fanqie_min = current.get('fanqie_delay_min', DEFAULT_API_SETTINGS['fanqie_delay_min'])
        fanqie_max = current.get('fanqie_delay_max', DEFAULT_API_SETTINGS['fanqie_delay_max'])
        wiki_domain = current.get('wikidich_domain', DEFAULT_API_SETTINGS.get('wikidich_domain', "https://wikicv.net/"))
        koanchay_domain = current.get('koanchay_domain', DEFAULT_API_SETTINGS.get('koanchay_domain', "https://koanchay.org/"))
        open_mode_var = tk.StringVar(value=getattr(self, "wikidich_open_mode", "in_app"))
        upload_cfg = self.wikidich_upload_settings if isinstance(getattr(self, "wikidich_upload_settings", None), dict) else {}
        up_filename_var = tk.StringVar(value=upload_cfg.get("filename_regex", DEFAULT_UPLOAD_SETTINGS["filename_regex"]))
        up_content_var = tk.StringVar(value=upload_cfg.get("content_regex", DEFAULT_UPLOAD_SETTINGS["content_regex"]))
        up_template_var = tk.StringVar(value=upload_cfg.get("template", DEFAULT_UPLOAD_SETTINGS["template"]))
        up_priority_var = tk.StringVar(value=upload_cfg.get("priority", DEFAULT_UPLOAD_SETTINGS["priority"]))
        up_warn_var = tk.DoubleVar(value=upload_cfg.get("warn_kb", DEFAULT_UPLOAD_SETTINGS["warn_kb"]))
        up_sort_var = tk.BooleanVar(value=upload_cfg.get("sort_by_number", DEFAULT_UPLOAD_SETTINGS["sort_by_number"]))
        up_append_desc_var = tk.StringVar(value=upload_cfg.get("append_desc", DEFAULT_UPLOAD_SETTINGS["append_desc"]))
        auto_credit_var = tk.BooleanVar(value=bool(current.get("auto_credit", True)))
        
        wiki_retry_var = tk.IntVar(value=int(current.get("wiki_retry_count", 5)))
        high_new_thresh_var = tk.IntVar(value=int(current.get("wiki_high_new_threshold", 50)))
        high_new_color_var = tk.StringVar(value=current.get("wiki_high_new_color", "#dc2626"))

        win = tk.Toplevel(self)
        self._apply_window_icon(win)
        win.title("Cài đặt request")
        win.geometry("520x550")
        win.minsize(450, 400)
        
        # Main wrapper
        main_wrapper = ttk.Frame(win)
        main_wrapper.pack(fill="both", expand=True)
        main_wrapper.rowconfigure(0, weight=1)
        main_wrapper.columnconfigure(0, weight=1)
        
        # Scrollable area
        scroll_canvas = tk.Canvas(main_wrapper, highlightthickness=0, bd=0)
        scrollbar = ttk.Scrollbar(main_wrapper, orient="vertical", command=scroll_canvas.yview)
        scroll_canvas.configure(yscrollcommand=scrollbar.set)
        
        scroll_canvas.grid(row=0, column=0, sticky="nsew")
        scrollbar.grid(row=0, column=1, sticky="ns")
        
        # Container inside canvas
        container = ttk.Frame(scroll_canvas, padding=12)
        container_window = scroll_canvas.create_window((0, 0), window=container, anchor="nw")
        
        def _on_container_configure(event):
            scroll_canvas.configure(scrollregion=scroll_canvas.bbox("all"))
        
        def _on_canvas_configure(event):
            scroll_canvas.itemconfigure(container_window, width=event.width)
        
        container.bind("<Configure>", _on_container_configure)
        scroll_canvas.bind("<Configure>", _on_canvas_configure)
        
        # Bind mousewheel
        def _on_mousewheel(event):
            scroll_canvas.yview_scroll(int(-1 * (event.delta / 120)), "units")
        scroll_canvas.bind("<MouseWheel>", _on_mousewheel)
        container.bind("<MouseWheel>", _on_mousewheel)
        scroll_canvas.bind("<Enter>", lambda e: scroll_canvas.focus_set())

        delay_frame = ttk.LabelFrame(container, text="Độ trễ giữa các request (giây)", padding=10)
        delay_frame.pack(fill="x", expand=True)

        wiki_row = ttk.Frame(delay_frame)
        wiki_row.pack(fill="x", pady=4)
        ttk.Label(wiki_row, text="Wiki:").pack(side=tk.LEFT)
        wiki_min_var = tk.DoubleVar(value=wiki_min)
        wiki_max_var = tk.DoubleVar(value=wiki_max)
        ttk.Label(wiki_row, text="Từ").pack(side=tk.LEFT, padx=(8, 2))
        ttk.Entry(wiki_row, textvariable=wiki_min_var, width=8).pack(side=tk.LEFT)
        ttk.Label(wiki_row, text="đến").pack(side=tk.LEFT, padx=(6, 2))
        ttk.Entry(wiki_row, textvariable=wiki_max_var, width=8).pack(side=tk.LEFT)

        fanqie_row = ttk.Frame(delay_frame)
        fanqie_row.pack(fill="x", pady=4)
        ttk.Label(fanqie_row, text="Fanqie:").pack(side=tk.LEFT)
        fanqie_min_var = tk.DoubleVar(value=fanqie_min)
        fanqie_max_var = tk.DoubleVar(value=fanqie_max)
        ttk.Label(fanqie_row, text="Từ").pack(side=tk.LEFT, padx=(8, 2))
        ttk.Entry(fanqie_row, textvariable=fanqie_min_var, width=8).pack(side=tk.LEFT)
        ttk.Label(fanqie_row, text="đến").pack(side=tk.LEFT, padx=(6, 2))
        ttk.Entry(fanqie_row, textvariable=fanqie_max_var, width=8).pack(side=tk.LEFT)
        
        # New Settings Frame
        misc_frame = ttk.LabelFrame(container, text="Cấu hình khác", padding=10)
        misc_frame.pack(fill="x", expand=True, pady=(10, 0))

        domain_row_1 = ttk.Frame(misc_frame)
        domain_row_1.pack(fill="x", pady=(0, 4))
        ttk.Label(domain_row_1, text="Domain Wikidich:").pack(side=tk.LEFT)
        wiki_domain_var = tk.StringVar(value=wiki_domain)
        ttk.Entry(domain_row_1, textvariable=wiki_domain_var).pack(side=tk.LEFT, fill="x", expand=True, padx=(8, 0))

        domain_row_2 = ttk.Frame(misc_frame)
        domain_row_2.pack(fill="x", pady=(0, 4))
        ttk.Label(domain_row_2, text="Domain Koanchay:").pack(side=tk.LEFT)
        koanchay_domain_var = tk.StringVar(value=koanchay_domain)
        ttk.Entry(domain_row_2, textvariable=koanchay_domain_var).pack(side=tk.LEFT, fill="x", expand=True, padx=(8, 0))
        
        r_row = ttk.Frame(misc_frame)
        r_row.pack(fill="x", pady=2)
        ttk.Label(r_row, text="Retry request (Wiki):").pack(side=tk.LEFT)
        ttk.Entry(r_row, textvariable=wiki_retry_var, width=5).pack(side=tk.LEFT, padx=(6, 2))
        ttk.Label(r_row, text="lần (áp dụng khi tải Works/Chi tiết)").pack(side=tk.LEFT)

        h_row = ttk.Frame(misc_frame)
        h_row.pack(fill="x", pady=(6, 2))
        ttk.Label(h_row, text="Highlight truyện có >").pack(side=tk.LEFT)
        ttk.Entry(h_row, textvariable=high_new_thresh_var, width=5).pack(side=tk.LEFT, padx=(4, 4))
        ttk.Label(h_row, text="chương mới, màu:").pack(side=tk.LEFT)
        
        # Color preview label
        color_preview = tk.Label(h_row, text="  ", width=3, relief="solid", bg=high_new_color_var.get())
        color_preview.pack(side=tk.LEFT, padx=(4, 4))
        
        def _pick_color():
            initial = high_new_color_var.get()
            result = colorchooser.askcolor(color=initial, title="Chọn màu highlight", parent=win)
            if result and result[1]:
                conflict = self._wd_highlight_color_conflict(result[1])
                if conflict:
                    messagebox.showerror(
                        "Màu bị trùng",
                        f"Màu này đang dành cho trạng thái '{conflict}'. Vui lòng chọn màu khác.",
                        parent=win,
                    )
                    return
                high_new_color_var.set(result[1])
                color_preview.configure(bg=result[1])
        
        ttk.Button(h_row, text="Chọn màu", command=_pick_color).pack(side=tk.LEFT)
        
        # Update preview when var changes
        def _update_color_preview(*args):
            try:
                color_preview.configure(bg=high_new_color_var.get())
            except Exception:
                pass
        high_new_color_var.trace_add("write", _update_color_preview)

        # Column visibility configuration
        columns_frame = ttk.LabelFrame(container, text="Cột hiển thị bảng", padding=10)
        columns_frame.pack(fill="x", expand=True, pady=(10, 0))
        
        # Get current visible columns
        current_visible = self.app_config.get('wikidich_visible_columns', list(DEFAULT_VISIBLE_COLUMNS))
        column_vars = {}  # Store checkbutton variables
        
        # Create checkbuttons for each column
        col_row1 = ttk.Frame(columns_frame)
        col_row1.pack(fill="x", pady=2)
        col_row2 = ttk.Frame(columns_frame)
        col_row2.pack(fill="x", pady=2)
        
        # Define column order for UI display
        column_order = ['stt', 'title', 'status', 'updated', 'chapters', 'new_chapters', 'notes', 'views', 'rating', 'author']
        
        for i, col_id in enumerate(column_order):
            if col_id not in WIKIDICH_COLUMNS_CONFIG:
                continue
            label, _, _ = WIKIDICH_COLUMNS_CONFIG[col_id]
            is_visible = col_id in current_visible
            var = tk.BooleanVar(value=is_visible)
            column_vars[col_id] = var
            
            parent_row = col_row1 if i < 5 else col_row2
            cb = ttk.Checkbutton(parent_row, text=label, variable=var)
            cb.pack(side=tk.LEFT, padx=(0, 12))
            
            # "title" column is mandatory - always checked and disabled
            if col_id == 'title':
                var.set(True)
                cb.configure(state='disabled')
        
        # Store column_vars for save function
        win.column_vars = column_vars

        open_mode_frame = ttk.LabelFrame(container, text="Mở link Wikidich", padding=10)
        open_mode_frame.pack(fill="x", expand=True, pady=(10, 0))
        ttk.Radiobutton(open_mode_frame, text="Trình duyệt tích hợp (Overlay)", variable=open_mode_var, value="in_app").pack(anchor="w")
        ttk.Radiobutton(open_mode_frame, text="Trình duyệt ngoài (mặc định hệ thống)", variable=open_mode_var, value="external").pack(anchor="w", pady=(4, 0))

        upload_frame = ttk.LabelFrame(container, text="Upload chương Wikidich", padding=10)
        upload_frame.pack(fill="x", expand=True, pady=(10, 0))
        ttk.Label(upload_frame, text="Regex tên file:").grid(row=0, column=0, sticky="w")
        ttk.Entry(upload_frame, textvariable=up_filename_var, width=42).grid(row=0, column=1, sticky="ew", padx=(6, 0))
        ttk.Label(upload_frame, text="Regex nội dung:").grid(row=1, column=0, sticky="w", pady=(6, 0))
        ttk.Entry(upload_frame, textvariable=up_content_var, width=42).grid(row=1, column=1, sticky="ew", padx=(6, 0), pady=(6, 0))
        ttk.Label(upload_frame, text="Template tên chương:").grid(row=2, column=0, sticky="w", pady=(6, 0))
        ttk.Entry(upload_frame, textvariable=up_template_var, width=42).grid(row=2, column=1, sticky="ew", padx=(6, 0), pady=(6, 0))
        ttk.Label(upload_frame, text="Mô tả bổ sung mặc định:").grid(row=3, column=0, sticky="w", pady=(6, 0))
        ttk.Entry(upload_frame, textvariable=up_append_desc_var, width=42).grid(row=3, column=1, sticky="ew", padx=(6, 0), pady=(6, 0))
        ttk.Label(upload_frame, text="Hỗ trợ {num-d}/{num-c} ({num-đầu}/{num-cuối}).", foreground="#6b7280").grid(row=4, column=1, sticky="w", padx=(6, 0))
        priority_row = ttk.Frame(upload_frame)
        priority_row.grid(row=5, column=0, columnspan=2, sticky="w", pady=(6, 0))
        ttk.Label(priority_row, text="Ưu tiên parse:").pack(side=tk.LEFT)
        ttk.Radiobutton(priority_row, text="Tên file", variable=up_priority_var, value="filename").pack(side=tk.LEFT, padx=(8, 0))
        ttk.Radiobutton(priority_row, text="Dòng đầu", variable=up_priority_var, value="content").pack(side=tk.LEFT, padx=(8, 0))
        opts_row = ttk.Frame(upload_frame)
        opts_row.grid(row=6, column=0, columnspan=2, sticky="w", pady=(6, 0))
        ttk.Checkbutton(opts_row, text="Sắp xếp theo số chương", variable=up_sort_var).pack(side=tk.LEFT)
        ttk.Label(opts_row, text="Cảnh báo nếu file <").pack(side=tk.LEFT, padx=(10, 4))
        ttk.Entry(opts_row, textvariable=up_warn_var, width=6).pack(side=tk.LEFT)
        ttk.Label(opts_row, text="KB").pack(side=tk.LEFT, padx=(4, 0))
        credit_row = ttk.Frame(upload_frame)
        credit_row.grid(row=7, column=0, columnspan=2, sticky="w", pady=(6, 0))
        ttk.Checkbutton(credit_row, text="Auto update: tự động thêm Credit vào file tải bổ sung", variable=auto_credit_var).pack(side=tk.LEFT)
        upload_frame.columnconfigure(1, weight=1)

        # Fixed action frame at bottom (outside scrollable area)
        action_frame = ttk.Frame(main_wrapper, padding=(12, 8))
        action_frame.grid(row=1, column=0, columnspan=2, sticky="ew")

        def _reset_defaults():
            wiki_min_var.set(DEFAULT_API_SETTINGS['wiki_delay_min'])
            wiki_max_var.set(DEFAULT_API_SETTINGS['wiki_delay_max'])
            fanqie_min_var.set(DEFAULT_API_SETTINGS['fanqie_delay_min'])
            fanqie_max_var.set(DEFAULT_API_SETTINGS['fanqie_delay_max'])
            wiki_domain_var.set(DEFAULT_API_SETTINGS.get('wikidich_domain', "https://wikicv.net/"))
            koanchay_domain_var.set(DEFAULT_API_SETTINGS.get('koanchay_domain', "https://koanchay.org/"))
            open_mode_var.set("in_app")
            up_filename_var.set(DEFAULT_UPLOAD_SETTINGS["filename_regex"])
            up_content_var.set(DEFAULT_UPLOAD_SETTINGS["content_regex"])
            up_template_var.set(DEFAULT_UPLOAD_SETTINGS["template"])
            up_priority_var.set(DEFAULT_UPLOAD_SETTINGS["priority"])
            up_warn_var.set(DEFAULT_UPLOAD_SETTINGS["warn_kb"])
            up_sort_var.set(DEFAULT_UPLOAD_SETTINGS["sort_by_number"])
            up_append_desc_var.set(DEFAULT_UPLOAD_SETTINGS["append_desc"])
            auto_credit_var.set(True)
            wiki_retry_var.set(5)
            high_new_thresh_var.set(50)
            high_new_color_var.set("#dc2626")
            color_preview.configure(bg="#dc2626")
            # Reset column visibility to defaults
            if hasattr(win, 'column_vars'):
                for col_id, var in win.column_vars.items():
                    var.set(col_id in DEFAULT_VISIBLE_COLUMNS)

        def _save_settings():
            def _normalize_domain_input(raw: str, fallback: str) -> str:
                text = (raw or "").strip()
                if not text:
                    text = fallback
                if "://" not in text:
                    text = "https://" + text
                p = urlparse(text)
                scheme = p.scheme or "https"
                netloc = p.netloc or p.path
                netloc = (netloc or "").strip().strip("/")
                if not netloc:
                    p2 = urlparse(fallback)
                    netloc = (p2.netloc or p2.path or "").strip().strip("/")
                return f"{scheme}://{netloc}/"

            try:
                wiki_min_val = float(wiki_min_var.get())
                wiki_max_val = float(wiki_max_var.get())
                fanqie_min_val = float(fanqie_min_var.get())
                fanqie_max_val = float(fanqie_max_var.get())
                warn_val = float(up_warn_var.get())
                retry_val = int(wiki_retry_var.get())
                high_thresh_val = int(high_new_thresh_var.get())
                high_color_val = high_new_color_var.get()
            except Exception:
                messagebox.showerror("Lỗi", "Giá trị số không hợp lệ.", parent=win)
                return
            color_conflict = self._wd_highlight_color_conflict(high_color_val)
            if color_conflict:
                messagebox.showerror(
                    "Màu bị trùng",
                    f"Màu Highlight đang trùng màu '{color_conflict}'. Vui lòng chọn màu khác.",
                    parent=win,
                )
                return
            if wiki_min_val < 0 or wiki_max_val < 0 or fanqie_min_val < 0 or fanqie_max_val < 0:
                messagebox.showerror("Lỗi", "Độ trễ không được âm.", parent=win)
                return
            if wiki_max_val < wiki_min_val:
                wiki_max_val = wiki_min_val
            if fanqie_max_val < fanqie_min_val:
                fanqie_max_val = fanqie_min_val
            warn_val = max(0.0, warn_val)
            wiki_domain_val = _normalize_domain_input(
                wiki_domain_var.get(),
                DEFAULT_API_SETTINGS.get('wikidich_domain', "https://wikicv.net/")
            )
            koanchay_domain_val = _normalize_domain_input(
                koanchay_domain_var.get(),
                DEFAULT_API_SETTINGS.get('koanchay_domain', "https://koanchay.org/")
            )
            try:
                fanqie_bridge_port_val = int((self.api_settings or {}).get('fanqie_bridge_port', DEFAULT_API_SETTINGS.get('fanqie_bridge_port', 9999)))
            except Exception:
                fanqie_bridge_port_val = int(DEFAULT_API_SETTINGS.get('fanqie_bridge_port', 9999))
            if fanqie_bridge_port_val < 1 or fanqie_bridge_port_val > 65535:
                fanqie_bridge_port_val = int(DEFAULT_API_SETTINGS.get('fanqie_bridge_port', 9999))

            self.api_settings = {
                'wiki_delay_min': wiki_min_val,
                'wiki_delay_max': wiki_max_val,
                'fanqie_delay_min': fanqie_min_val,
                'fanqie_delay_max': fanqie_max_val,
                'fanqie_bridge_port': fanqie_bridge_port_val,
                'wikidich_domain': wiki_domain_val,
                'koanchay_domain': koanchay_domain_val,
                'wiki_headers': dict(DEFAULT_API_SETTINGS['wiki_headers']),
                'fanqie_headers': dict(DEFAULT_API_SETTINGS['fanqie_headers']),
                'auto_credit': auto_credit_var.get(),
                'wiki_retry_count': retry_val,
                'wiki_high_new_threshold': high_thresh_val,
                'wiki_high_new_color': high_color_val
            }
            self.wikidich_open_mode = open_mode_var.get() or "in_app"
            # save_config() lấy cấu hình tab từ _wd_controllers[*].state.to_config(),
            # nên cần sync lại open_mode vào controller để tránh bị ghi đè về "in_app".
            if hasattr(self, "_wd_controllers") and isinstance(self._wd_controllers, dict):
                try:
                    wd_ctrl = self._wd_controllers.get("wikidich")
                    if wd_ctrl and hasattr(wd_ctrl, "state"):
                        wd_ctrl.state.open_mode = self.wikidich_open_mode
                except Exception:
                    pass
            priority_val = up_priority_var.get() if up_priority_var.get() in ("filename", "content") else DEFAULT_UPLOAD_SETTINGS["priority"]
            self.wikidich_upload_settings = {
                "filename_regex": up_filename_var.get().strip() or DEFAULT_UPLOAD_SETTINGS["filename_regex"],
                "content_regex": up_content_var.get().strip() or DEFAULT_UPLOAD_SETTINGS["content_regex"],
                "template": up_template_var.get().strip() or DEFAULT_UPLOAD_SETTINGS["template"],
                "priority": priority_val,
                "warn_kb": warn_val,
                "append_desc": up_append_desc_var.get().strip(),
                "sort_by_number": bool(up_sort_var.get()),
            }
            domain_changed = self._wd_rewrite_cached_domains_if_needed()
            if domain_changed:
                self.log(f"[Wikidich] Đã cập nhật {domain_changed} URL local theo domain mới.")
                self._wd_save_cache()
            self.app_config['api_settings'] = dict(self.api_settings)
            self.app_config['wikidich_upload_settings'] = dict(self.wikidich_upload_settings)
            
            # Save visible columns (in order)
            if hasattr(win, 'column_vars'):
                column_order = ['stt', 'title', 'status', 'updated', 'chapters', 'new_chapters', 'notes', 'views', 'rating', 'author']
                new_visible = [col for col in column_order if win.column_vars.get(col, tk.BooleanVar()).get()]
                if 'title' not in new_visible:
                    if 'stt' in new_visible:
                        new_visible.insert(1, 'title')
                    else:
                        new_visible.insert(0, 'title')
                if 'stt' in new_visible:
                    new_visible = ['stt', 'title'] + [col for col in new_visible if col not in ('stt', 'title')]
                else:
                    new_visible = ['title'] + [col for col in new_visible if col != 'title']
                self.app_config['wikidich_visible_columns'] = new_visible
                self._wd_visible_columns = new_visible
            
            self.save_config()
            
            # Rebuild treeview with new columns if changed
            if hasattr(self, 'wd_tree') and hasattr(win, 'column_vars'):
                try:
                    # Reconfigure tree columns
                    visible_cols = self._wd_visible_columns
                    self.wd_tree.configure(columns=tuple(visible_cols))
                    for col in visible_cols:
                        label, width, _ = WIKIDICH_COLUMNS_CONFIG[col]
                        self.wd_tree.heading(col, text=label)
                        self.wd_tree.column(col, width=width, anchor="w")
                    self._wd_tree_fit_job = None
                    self.after(50, self._wd_fit_tree_columns)
                except Exception:
                    pass
            
            try:
                if getattr(self, "wikidich_filtered", None) is not None:
                     self._wd_refresh_tree(self.wikidich_filtered)
            except Exception:
                pass
            messagebox.showinfo("Đã lưu", "Đã lưu cài đặt request.", parent=win)
            win.destroy()

        ttk.Button(action_frame, text="Trở về mặc định", command=_reset_defaults).pack(side=tk.LEFT)
        ttk.Button(action_frame, text="Lưu", command=_save_settings).pack(side=tk.RIGHT, padx=(6, 0))
        ttk.Button(action_frame, text="Đóng", command=win.destroy).pack(side=tk.RIGHT)

    def _wd_prompt_detail_fetch(self):
        if self._wd_loading:
            messagebox.showinfo("Đang chạy", "Đang có tác vụ Wikidich khác đang chạy.")
            return
        if not self.wikidich_data.get('book_ids'):
            messagebox.showinfo("Chưa có dữ liệu", "Vui lòng tải works trước.")
            return
        win = tk.Toplevel(self)
        self._apply_window_icon(win)
        win.title("Tùy chọn tải chi tiết")
        container = ttk.Frame(win, padding=12)
        container.pack(fill="both", expand=True)
        ttk.Label(container, text="Chọn phạm vi tải chi tiết").pack(anchor="w")
        missing_var = tk.BooleanVar(value=self.wd_missing_only_var.get())
        ttk.Checkbutton(container, text="Chỉ bổ sung chi tiết còn thiếu", variable=missing_var).pack(anchor="w", pady=(6, 0))
        sync_counts_only_var = tk.BooleanVar(value=False)
        sync_counts_only_cb = ttk.Checkbutton(container, text="Chỉ đồng bộ số chương (dùng Works, không tải văn án)", variable=sync_counts_only_var)
        sync_counts_only_cb.pack(anchor="w", pady=(6, 0))
        scan_volume_names_var = tk.BooleanVar(value=self.wd_scan_volume_names_var.get() if hasattr(self, "wd_scan_volume_names_var") else False)
        scan_volume_names_cb = ttk.Checkbutton(
            container,
            text="Quét tên quyển trong phạm vi tải chi tiết (chỉ Works chính chủ)",
            variable=scan_volume_names_var,
        )
        scan_volume_names_cb.pack(anchor="w", pady=(6, 0))
        if self._wd_is_foreign_works():
            sync_counts_only_var.set(False)
            sync_counts_only_cb.config(state=tk.DISABLED)
            ttk.Label(container, text="(Không hỗ trợ đồng bộ số chương cho Works không chính chủ)", foreground="#b45309").pack(anchor="w", pady=(2, 0))
            scan_volume_names_var.set(False)
            scan_volume_names_cb.config(state=tk.DISABLED)
            ttk.Label(container, text="(Không hỗ trợ quét tên quyển cho Works không chính chủ)", foreground="#b45309").pack(anchor="w", pady=(2, 0))

        def _sync_detail_option_state(*_args):
            if self._wd_is_foreign_works() or sync_counts_only_var.get():
                scan_volume_names_var.set(False)
                scan_volume_names_cb.config(state=tk.DISABLED)
            else:
                scan_volume_names_cb.config(state=tk.NORMAL)

        sync_counts_only_var.trace_add("write", _sync_detail_option_state)
        _sync_detail_option_state()

        scope_var = tk.StringVar(value=self.wd_detail_scope_var.get())
        ttk.Label(container, text="Phạm vi:").pack(anchor="w", pady=(12, 4))
        ttk.Radiobutton(container, text="Tất cả truyện đã thu thập", variable=scope_var, value="all").pack(anchor="w")
        ttk.Radiobutton(container, text="Chỉ các truyện đang áp dụng bộ lọc (kể cả nâng cao)", variable=scope_var, value="filtered").pack(anchor="w", pady=(2, 0))

        btn_frame = ttk.Frame(container)
        btn_frame.pack(fill=tk.X, pady=(16, 0))

        def _start():
            self.wd_missing_only_var.set(missing_var.get())
            self.wd_detail_scope_var.set(scope_var.get())
            if hasattr(self, "wd_scan_volume_names_var"):
                self.wd_scan_volume_names_var.set(scan_volume_names_var.get())
            win.destroy()
            self._wd_start_fetch_details(
                sync_counts_only=sync_counts_only_var.get(),
                scan_volume_names=bool(
                    scan_volume_names_var.get()
                    and not sync_counts_only_var.get()
                    and not self._wd_is_foreign_works()
                ),
            )

        ttk.Button(btn_frame, text="Bắt đầu tải", command=_start).pack(side=tk.RIGHT)
        ttk.Button(btn_frame, text="Hủy", command=win.destroy).pack(side=tk.RIGHT, padx=(0, 8))

    def _wd_toggle_advanced_section(self, show=None):
        if not hasattr(self, "wd_adv_container"):
            return
        if show is None:
            show = not getattr(self, "_wd_adv_section_visible", False)
        if show:
            self.wd_adv_container.grid()
        else:
            self.wd_adv_container.grid_remove()
        self._wd_adv_section_visible = show
        if hasattr(self, "wd_adv_toggle_btn"):
            self.wd_adv_toggle_btn.config(text="Ẩn lọc nâng cao" if show else "Hiện lọc nâng cao")
        self._wd_update_filter_scroll()

    def _wd_has_advanced_filters(self):
        if not hasattr(self, "wd_role_vars"):
            return False
        if self.wd_from_date_var.get().strip() or self.wd_to_date_var.get().strip():
            return True
        if self._wd_get_selected_categories():
            return True
        if any(var.get() for var in self.wd_role_vars.values()):
            return True
        return False

    def _wd_update_adv_status(self):
        if not hasattr(self, "wd_adv_status_var"):
            return
        parts = []
        if self.wd_from_date_var.get().strip() or self.wd_to_date_var.get().strip():
            parts.append("Ngày cập nhật")
        selected_categories = self._wd_get_selected_categories()
        if selected_categories:
            mode_label = "đủ tất cả" if self._wd_get_category_mode() == "and" else "bất kỳ"
            parts.append(f"{len(selected_categories)} tag ({mode_label})")
        if any(var.get() for var in getattr(self, "wd_role_vars", {}).values()):
            parts.append("Vai trò")
        text = f"Đang áp dụng lọc nâng cao ({', '.join(parts)})" if parts else ""
        self.wd_adv_status_var.set(text)
        self._wd_update_status_ticker()

    def _wd_update_basic_status(self):
        if not hasattr(self, "wd_basic_status_var"):
            return
        parts = []
        search = self.wd_search_var.get().strip()
        if search:
            parts.append(f"Tên/TG chứa '{search}'")
        summary = self.wd_summary_var.get().strip()
        if summary:
            parts.append(f"Văn án chứa '{summary}'")
        extra_link = getattr(self, "wd_extra_link_var", tk.StringVar(value="")).get().strip() if hasattr(self, "wd_extra_link_var") else ""
        if extra_link:
            parts.append(f"Link bổ sung chứa '{extra_link}'")
        volume_name = getattr(self, "wd_volume_name_var", tk.StringVar(value="")).get().strip() if hasattr(self, "wd_volume_name_var") else ""
        if volume_name:
            parts.append(f"Tên quyển chứa '{volume_name}'")
        status = self.wd_status_var.get()
        if status and status != "all":
            parts.append(f"Trạng thái: {status}")
        if hasattr(self, "wd_flag_vars"):
            flag_labels = {
                "embedLink": "Có nhúng link",
                "embedFile": "Có nhúng file"
            }
            active_flags = [flag_labels.get(flag, flag) for flag, var in self.wd_flag_vars.items() if var.get()]
            if active_flags:
                parts.append(f"Thuộc tính: {', '.join(active_flags)}")
        text = f"Đang lọc cơ bản ({', '.join(parts)})" if parts else ""
        self.wd_basic_status_var.set(text)
        self._wd_update_status_ticker()

    def _wd_update_status_ticker(self):
        if not hasattr(self, "wd_status_ticker_var"):
            return
        if getattr(self, "_wd_status_ticker_job", None):
            try:
                self.after_cancel(self._wd_status_ticker_job)
            except Exception:
                pass
            self._wd_status_ticker_job = None
        basic = self.wd_basic_status_var.get().strip() if hasattr(self, "wd_basic_status_var") else ""
        adv = self.wd_adv_status_var.get().strip() if hasattr(self, "wd_adv_status_var") else ""
        combined = " | ".join([t for t in (basic, adv) if t])
        self.wd_status_ticker_text = combined
        self._wd_status_ticker_index = 0
        self._wd_tick_status_ticker()

    def _wd_tick_status_ticker(self):
        if not hasattr(self, "wd_status_ticker_var"):
            return
        text = getattr(self, "wd_status_ticker_text", "") or ""
        window = max(8, int(getattr(self, "_wd_status_ticker_window", 60)))
        if not text:
            self.wd_status_ticker_var.set("")
            self._wd_status_ticker_job = None
            return
        buffer = text + "   |   "
        start = getattr(self, "_wd_status_ticker_index", 0) % len(buffer)
        doubled = buffer + buffer + buffer
        display = doubled[start:start + window]
        self.wd_status_ticker_var.set(display)
        self._wd_status_ticker_index = (start + 1) % len(buffer)
        try:
            delay = max(40, getattr(self, "_wd_status_ticker_delay", 80))
            self._wd_status_ticker_job = self.after(delay, self._wd_tick_status_ticker)
        except Exception:
            self._wd_status_ticker_job = None

    def _wd_update_filter_scroll(self):
        canvas = getattr(self, "_wd_filter_canvas", None)
        frame = getattr(self, "_wd_filter_frame", None)
        window_id = getattr(self, "_wd_filter_window_id", None)
        if not canvas or not frame or not window_id:
            return
        try:
            self._wd_filter_scroll_job = None
            canvas.update_idletasks()
            canvas.configure(scrollregion=canvas.bbox("all"))
            canvas.itemconfigure(window_id, width=canvas.winfo_width())
            max_h = getattr(self, "_wd_filter_max_height", 220)
            req_h = frame.winfo_reqheight() + 6
            target = min(max_h, max(80, req_h))
            if int(canvas.cget("height")) != target:
                canvas.configure(height=target)
        except Exception:
            pass

    def _wd_schedule_filter_scroll(self):
        if getattr(self, "_wd_filter_scroll_job", None):
            try:
                self.after_cancel(self._wd_filter_scroll_job)
            except Exception:
                pass
        self._wd_filter_scroll_job = self.after_idle(self._wd_update_filter_scroll)

    def _wd_schedule_flow_layout(self):
        if getattr(self, "_wd_flow_layout_job", None):
            try:
                self.after_cancel(self._wd_flow_layout_job)
            except Exception:
                pass
        self._wd_flow_layout_job = self.after_idle(self._wd_layout_flow_buttons)

    def _wd_layout_flow_buttons(self):
        self._wd_flow_layout_job = None
        if getattr(self, "_wd_flow_layouting", False):
            return
        self._wd_flow_layouting = True
        try:
            container = getattr(self, "wd_btn_flow", None)
            buttons = getattr(self, "_wd_flow_buttons", [])
            if not container or not buttons or not container.winfo_ismapped():
                return
            width = container.winfo_width()
            if width <= 1:
                self.after(60, self._wd_layout_flow_buttons)
                return

            for btn in buttons:
                try:
                    btn.grid_forget()
                except Exception:
                    pass

            row = 0
            col = 0
            used = 0
            pad_x = getattr(self, "_wd_flow_padx", 8)
            pad_y = getattr(self, "_wd_flow_pady", 4)

            for btn in buttons:
                if getattr(btn, "_wd_flow_hidden", False):
                    continue
                try:
                    req = btn.winfo_width() or btn.winfo_reqwidth()
                except Exception:
                    req = 80

                if used and used + req + pad_x > width:
                    row += 1
                    col = 0
                    used = 0

                btn.grid(row=row, column=col, sticky="w", padx=(0, pad_x), pady=(0, pad_y))
                used += req + pad_x
                col += 1
        finally:
            self._wd_flow_layouting = False

    def _wd_set_flow_button_visible(self, btn, visible: bool):
        if not btn:
            return
        btn._wd_flow_hidden = not visible
        self._wd_layout_flow_buttons()

    def _wd_expand_basic_section(self):
        container = getattr(self, "_wd_filter_container", None)
        if container:
            try:
                container.grid()
            except Exception:
                pass
        self._wd_basic_collapsed = False
        if hasattr(self, "wd_basic_toggle_btn"):
            try:
                self.wd_basic_toggle_btn.config(text="Thu gọn lọc cơ bản")
            except Exception:
                pass
        self._wd_update_filter_scroll()

    def _wd_collapse_basic_section(self):
        container = getattr(self, "_wd_filter_container", None)
        if container:
            try:
                container.grid_remove()
            except Exception:
                pass
        self._wd_basic_collapsed = True
        if hasattr(self, "wd_basic_toggle_btn"):
            try:
                self.wd_basic_toggle_btn.config(text="Mở lọc cơ bản")
            except Exception:
                pass

    def _wd_toggle_basic_section(self, collapse=None):
        if collapse is None:
            collapse = not getattr(self, "_wd_basic_collapsed", False)
        if collapse:
            self._wd_collapse_basic_section()
        else:
            self._wd_expand_basic_section()

    def _wd_apply_credit_to_files(self, files: list):
        if not getattr(self, "_should_auto_credit", lambda: True)() or not files:
            return
        credit_text = ""
        pos = "top"
        line_num = 1
        try:
            credit_text = self.credit_text_widget.get("1.0", tk.END).strip()
            pos = self.credit_position.get()
            line_num = int(self.credit_line_num.get())
        except Exception:
            cfg = self.app_config or {}
            credit_text = str(cfg.get("credit_text", "")).strip()
            pos = cfg.get("credit_position", "top")
            try:
                line_num = int(cfg.get("credit_line_num", 1))
            except Exception:
                line_num = 1
        if not credit_text:
            return
        for item in files:
            path = item.get("path")
            if not path or not os.path.isfile(path):
                continue
            try:
                logic.modify_content(path, credit_text, pos, line_num)
            except Exception as exc:
                self.log(f"[AutoCredit] Lỗi thêm credit vào {os.path.basename(path)}: {exc}")

    def _wd_fetch_detail_for_book(self, book: dict):
        if not book or not book.get("id"):
            return None
        session, current_user, proxies = self._wd_build_wiki_session(include_user=True)
        if not session or not current_user:
            return None
        try:
            updated = wikidich_ext.fetch_book_detail(
                session,
                book,
                current_user,
                base_url=self._wd_get_base_url(),
                proxies=proxies,
                skip_chapter_count=True
            )
            self.wikidich_data["books"][book["id"]] = updated
            self._wd_save_cache()
            return updated
        except Exception as exc:
            self.log(f"[Wikidich] Lỗi tải chi tiết nhanh: {exc}")
            return None

    def _wd_apply_volume_snapshot_to_book(self, book: dict, fetched: dict):
        if not isinstance(book, dict):
            return
        volumes = fetched.get("volumes") if isinstance(fetched, dict) else []
        names = []
        for volume in volumes or []:
            if not isinstance(volume, dict):
                continue
            name = str(volume.get("name") or "").strip()
            if name and name not in names:
                names.append(name)
        book["volume_names"] = names
        book["volume_count"] = len(names)
        book["volume_names_norm"] = [wikidich_ext._normalize(name) for name in names]
        book["volume_scanned_at"] = datetime.now().isoformat(timespec="seconds")

    def _wd_commit_volume_snapshot(self, book: dict, fetched: dict, *, save_cache: bool = True, refresh_ui: bool = True):
        if not isinstance(book, dict) or not isinstance(fetched, dict) or not fetched.get("ok"):
            return
        bid = str(book.get("id") or "").strip()
        self._wd_apply_volume_snapshot_to_book(book, fetched)
        local_book = None
        if bid:
            books = self.wikidich_data.setdefault("books", {})
            local_book = books.get(bid)
            if isinstance(local_book, dict) and local_book is not book:
                self._wd_apply_volume_snapshot_to_book(local_book, fetched)
            else:
                books[bid] = book
                local_book = book
        if save_cache:
            try:
                self._wd_save_cache()
            except Exception:
                pass
        if refresh_ui and bid:
            def _refresh():
                try:
                    sel = getattr(self, "wd_selected_book", None)
                    if sel and sel.get("id") == bid:
                        book_ref = self.wikidich_data.get("books", {}).get(bid) or local_book or book
                        self._wd_update_volume_names_panel(book_ref)
                except Exception:
                    pass
            self.after(0, _refresh)

    def _wd_fetch_upload_volumes(self, book: dict, silent: bool = False, session=None, proxies=None) -> dict:
        if not isinstance(book, dict) or not book.get("id"):
            return {"ok": False, "error_message": "Thiếu thông tin truyện."}
        book_url = self._wd_normalize_url_for_site(book.get("url", ""))
        edit_page_url = book_url + "/chinh-sua"
        edit_headers = self._wd_build_edit_headers(edit_page_url, referer_url=book_url or edit_page_url, ajax=False)
        active_session = session
        active_proxies = proxies
        if active_session is None:
            active_session, _user, active_proxies = self._wd_build_wiki_session(include_user=True)
        if not active_session:
            msg = "Không đọc được cookie Wikidich."
            if not silent:
                self.log(f"[Wikidich] {msg}")
            return {"ok": False, "error_message": msg, "error_kind": "session"}
        try:
            if book_url:
                try:
                    warm_resp = active_session.get(book_url, proxies=active_proxies or {}, timeout=20)
                    if self._wd_detect_cloudflare(warm_resp):
                        return {
                            "ok": False,
                            "error_message": "Cloudflare chặn trang truyện trước khi mở chỉnh sửa.",
                            "error_kind": "cloudflare",
                            "edit_page_url": edit_page_url,
                        }
                except requests.RequestException:
                    pass
            resp = active_session.get(edit_page_url, proxies=active_proxies or {}, timeout=30, headers=edit_headers)
            if self._wd_detect_cloudflare(resp):
                return {
                    "ok": False,
                    "error_message": "Cloudflare chặn trang chỉnh sửa.",
                    "error_kind": "cloudflare",
                    "edit_page_url": edit_page_url,
                }
            resp.raise_for_status()
            html_text = resp.text
            soup = BeautifulSoup(html_text, "html.parser")
            book_id = ""
            m = re.search(r'var\\s+bookId\\s*=\\s*"([^"]+)"', html_text)
            if m:
                book_id = m.group(1)
            if not book_id:
                hidden_book = soup.select_one("input#bookId[name='bookId']") or soup.select_one("input[name='bookId']")
                if hidden_book:
                    book_id = (hidden_book.get("value") or "").strip()
            vols = []
            for wrap in soup.select(".volume-info-wrapper"):
                vol_id = (wrap.get("data-volume") or "").strip()
                name_input = wrap.select_one("input[name='nameCn']")
                name_val = name_input.get("value", "").strip() if name_input else ""
                vol_div = wrap.select_one(".volume-wrapper")
                editable = True
                appendable = False
                if vol_div and "readonly" in (vol_div.get("class") or []):
                    editable = False
                if vol_div and str(vol_div.get("data-append") or "").lower() == "true":
                    appendable = True
                    editable = True
                vols.append(
                    {
                        "name": name_val or vol_id or "(Không tên)",
                        "volume_id": vol_id,
                        "editable": editable,
                        "appendable": appendable,
                        "book_id": book_id,
                    }
                )
            if not vols and book_id:
                vols.append({"name": "(Mặc định)", "volume_id": "", "editable": True, "appendable": False, "book_id": book_id})
            if not vols:
                return {"ok": False, "error_message": "Không tìm thấy volume trên trang chỉnh sửa."}
            return {
                "ok": True,
                "volumes": vols,
                "book_id": book_id,
                "edit_page_url": edit_page_url,
            }
        except requests.HTTPError as exc:
            status = getattr(getattr(exc, "response", None), "status_code", "")
            msg = f"Lỗi tải trang chỉnh sửa{f' (HTTP {status})' if status else ''}: {exc}"
            if not silent:
                self.log(f"[Wikidich] {msg}")
            return {"ok": False, "error_message": msg, "error_kind": "http", "edit_page_url": edit_page_url}
        except requests.RequestException as exc:
            msg = f"Lỗi tải trang chỉnh sửa: {exc}"
            if not silent:
                self.log(f"[Wikidich] {msg}")
            return {"ok": False, "error_message": msg, "error_kind": "network", "edit_page_url": edit_page_url}
        except Exception as exc:
            msg = f"Lỗi tải trang chỉnh sửa: {exc}"
            if not silent:
                self.log(f"[Wikidich] {msg}")
            return {"ok": False, "error_message": msg, "error_kind": "parse", "edit_page_url": edit_page_url}

    def _wd_pick_auto_upload_volume(self, volumes: list):
        if not isinstance(volumes, list) or not volumes:
            return None
        for vol in volumes:
            if isinstance(vol, dict) and vol.get("appendable") and vol.get("editable"):
                return vol
        for vol in reversed(volumes):
            if isinstance(vol, dict) and vol.get("editable"):
                return vol
        return None

    def _wd_build_upload_parse_settings(self) -> dict:
        upload_cfg = {**DEFAULT_UPLOAD_SETTINGS, **(self.wikidich_upload_settings or {})}
        return {
            "filename_regex": upload_cfg.get("filename_regex", DEFAULT_UPLOAD_SETTINGS["filename_regex"]),
            "content_regex": upload_cfg.get("content_regex", DEFAULT_UPLOAD_SETTINGS["content_regex"]),
            "template": upload_cfg.get("template", DEFAULT_UPLOAD_SETTINGS["template"]),
            "priority": upload_cfg.get("priority", DEFAULT_UPLOAD_SETTINGS["priority"]),
            "warn_kb": upload_cfg.get("warn_kb", DEFAULT_UPLOAD_SETTINGS["warn_kb"]),
            "sort_by_number": bool(upload_cfg.get("sort_by_number", DEFAULT_UPLOAD_SETTINGS["sort_by_number"])),
        }

    def _wd_parse_upload_file_paths(self, paths: list, parse_settings: Optional[dict] = None) -> dict:
        parse_settings = parse_settings or self._wd_build_upload_parse_settings()
        priority = (parse_settings.get("priority", "filename") or "filename").lower()
        fn_regex = parse_settings.get("filename_regex", "")
        ct_regex = parse_settings.get("content_regex", "")
        pattern_fn = re.compile(fn_regex, re.IGNORECASE) if fn_regex else None
        pattern_ct = re.compile(ct_regex, re.IGNORECASE) if ct_regex else None
        parsed_files = []
        parse_errors = []

        def _match(text, pattern):
            if not text or not pattern:
                return None
            m = pattern.search(text)
            if not m or not m.group(1):
                return None
            try:
                num = int(m.group(1))
            except Exception:
                return None
            title = m.group(2) or ""
            return num, title

        files_info = []
        for raw_path in paths or []:
            path = str(raw_path or "")
            if not path:
                continue
            try:
                size = os.path.getsize(path)
            except Exception:
                size = 0
            files_info.append((path, size))

        for path, size in files_info:
            name = os.path.basename(path)
            base = os.path.splitext(name)[0]
            first_line = ""
            info = None
            if priority == "filename":
                info = _match(base, pattern_fn)
                if not info:
                    try:
                        with open(path, "r", encoding="utf-8", errors="ignore") as f:
                            first_line = (f.readline() or "").strip()
                    except Exception:
                        first_line = ""
                    info = _match(first_line, pattern_ct)
            else:
                try:
                    with open(path, "r", encoding="utf-8", errors="ignore") as f:
                        first_line = (f.readline() or "").strip()
                except Exception:
                    first_line = ""
                info = _match(first_line, pattern_ct)
                if not info:
                    info = _match(base, pattern_fn)
            if not info:
                parse_errors.append(f"{name}: Không tìm thấy số chương (tên/dòng đầu).")
                continue
            num, raw_title = info
            parsed_files.append({"path": path, "num": num, "raw_title": raw_title, "size": size})

        if parse_settings.get("sort_by_number", True):
            parsed_files.sort(key=lambda x: x["num"])
        else:
            parsed_files.sort(key=lambda x: os.path.basename(x["path"]).lower())
        nums = [p["num"] for p in parsed_files]
        missing = []
        if nums:
            nums_set = set(nums)
            for number in range(nums[0], nums[-1] + 1):
                if number not in nums_set:
                    missing.append(number)
        dupes = sorted({n for n in nums if nums.count(n) > 1})
        if dupes:
            parse_errors.append("Có chương trùng: " + ", ".join(str(d) for d in dupes))
        return {
            "parsed_files": parsed_files,
            "parse_errors": parse_errors,
            "missing": missing,
            "dupes": dupes,
        }

    def _wd_scan_upload_files_for_icon_warning(self, parsed_files: list, max_samples: int = 6) -> dict:
        if not parsed_files:
            return {"has_warning": False, "message": ""}
        non_utf8_files = 0
        four_byte_files = 0
        total_four_byte = 0
        total_emoji = 0
        samples = []
        file_entries = []

        def _format_cp(cp: int) -> str:
            return f"U+{cp:X}"

        def _read_text_for_scan(raw: bytes):
            if raw.startswith(b"\xef\xbb\xbf"):
                try:
                    return raw.decode("utf-8-sig"), "", "utf-8"
                except UnicodeDecodeError as exc:
                    return "", f"không decode được UTF-8 tại byte {exc.start}", "unknown"
            if raw.startswith((b"\xff\xfe", b"\xfe\xff")):
                enc = "utf-16le" if raw.startswith(b"\xff\xfe") else "utf-16be"
                try:
                    return raw.decode("utf-16"), f"{enc} BOM", enc
                except UnicodeDecodeError as exc:
                    return "", f"{enc} lỗi tại byte {exc.start}", enc
            head = raw[:4096]
            if head and head.count(b"\x00") >= max(2, len(head) // 16):
                even_null = sum(1 for idx, byte in enumerate(head) if byte == 0 and idx % 2 == 0)
                odd_null = sum(1 for idx, byte in enumerate(head) if byte == 0 and idx % 2 == 1)
                enc = "utf-16le" if odd_null >= even_null else "utf-16be"
                try:
                    return raw.decode(enc), f"nghi {enc}", enc
                except UnicodeDecodeError as exc:
                    return "", f"nghi {enc}, lỗi tại byte {exc.start}", enc
            try:
                return raw.decode("utf-8"), "", "utf-8"
            except UnicodeDecodeError as exc:
                return "", f"không decode được UTF-8 tại byte {exc.start}", "unknown"

        for item in parsed_files:
            path = str((item or {}).get("path") or "")
            if not path:
                continue
            filename = os.path.basename(path) or path
            try:
                with open(path, "rb") as f:
                    raw = f.read()
            except Exception as exc:
                self.log(f"[Wikidich] Không kiểm tra được UTF-8 trong {filename}: {exc}")
                continue
            text, reason, _encoding = _read_text_for_scan(raw)
            if reason:
                non_utf8_files += 1
                if len(samples) < max_samples:
                    samples.append(f"{filename}: {reason}")

            local_four_byte = 0
            local_emoji = 0
            local_samples = []
            for ch in text or "":
                cp = ord(ch)
                if cp <= 0xFFFF:
                    continue
                local_four_byte += 1
                if 0x1F000 <= cp <= 0x1FAFF:
                    local_emoji += 1
                if len(local_samples) < 3:
                    local_samples.append(f"{ch} ({_format_cp(cp)})")
            if local_four_byte > 0:
                four_byte_files += 1
                total_four_byte += local_four_byte
                total_emoji += local_emoji
                if len(samples) < max_samples:
                    sample_text = ", ".join(local_samples)
                    samples.append(
                        f"{filename}: 4-byte={local_four_byte}, emoji/icon={local_emoji}"
                        + (f", mẫu {sample_text}" if sample_text else "")
                    )
            if reason or local_four_byte > 0:
                file_entries.append(
                    {
                        "path": path,
                        "name": filename,
                        "num": (item or {}).get("num") or 0,
                        "raw_title": str((item or {}).get("raw_title") or ""),
                        "reason": reason,
                        "four_byte": local_four_byte,
                        "emoji": local_emoji,
                        "samples": local_samples,
                    }
                )
        if non_utf8_files <= 0 and four_byte_files <= 0:
            return {"has_warning": False, "message": ""}
        sample_text = "; ".join(samples)
        if len(samples) >= max_samples:
            sample_text += "; ..."
        parts = []
        if non_utf8_files > 0:
            parts.append(f"{non_utf8_files} file không phải UTF-8/nghi UTF-16")
        if four_byte_files > 0:
            parts.append(f"{four_byte_files} file có {total_four_byte} ký tự 4-byte (emoji/icon: {total_emoji})")
        message = (". ".join(parts) + (f". {sample_text}" if sample_text else "")).strip()
        return {
            "has_warning": True,
            "warning": "upload_text_encoding_or_icon",
            "message": message[:500],
            "non_utf8_files": non_utf8_files,
            "four_byte_files": four_byte_files,
            "total_four_byte": total_four_byte,
            "total_emoji": total_emoji,
            "samples": samples,
            "files": self._wd_normalize_icon_warning_files(file_entries),
        }

    def _wd_upload_parsed_files_to_volume(
        self,
        book: dict,
        volume_info: dict,
        parsed_files: list,
        *,
        desc_text: str = "",
        raw_title_only: bool = False,
        template: Optional[str] = None,
        sort_by_number: bool = True,
        edit_page_url: Optional[str] = None,
        silent: bool = False,
    ) -> dict:
        if not isinstance(book, dict) or not book.get("id"):
            return {"ok": False, "error_message": "Thiếu thông tin truyện."}
        if not isinstance(volume_info, dict):
            return {"ok": False, "error_message": "Thiếu volume upload."}
        if not parsed_files or len(parsed_files) < 2:
            return {"ok": False, "error_message": "Cần ít nhất 2 file chương để upload."}
        volume_id = str(volume_info.get("volume_id") or "")
        book_id = str(volume_info.get("book_id") or "")
        if not volume_id and not book_id:
            return {"ok": False, "error_message": "Không tìm thấy thông tin volume/book để upload."}

        session, current_user, proxies = self._wd_build_wiki_session(include_user=True)
        if not session or not current_user:
            return {"ok": False, "error_message": "Không đọc được cookie Wikidich hoặc chưa đăng nhập."}
        try:
            user_check = wikidich_ext.fetch_current_user(session, base_url=self._wd_get_base_url(), proxies=proxies)
        except Exception:
            user_check = None
        if not user_check:
            return {"ok": False, "error_message": "Cookie không hợp lệ (không nhận diện được tài khoản)."}

        if sort_by_number:
            files_sorted = sorted(parsed_files, key=lambda x: x.get("num", 0))
        else:
            files_sorted = sorted(parsed_files, key=lambda x: os.path.basename(str(x.get("path") or "")).lower())

        tpl = template or DEFAULT_UPLOAD_SETTINGS.get("template", "第{num}章 {title}")
        if raw_title_only:
            tpl = "{title}"
        append_mode = bool(volume_info.get("appendable"))
        append_desc = desc_text.strip() or DEFAULT_UPLOAD_SETTINGS.get("append_desc", "")

        form_fields = [
            ("bookId", book_id),
            ("volumeId", volume_id),
            ("numFile", str(len(files_sorted))),
        ]
        if append_mode:
            form_fields.append(("appendMode", "true"))
            form_fields.append(("descCn", append_desc))

        handles = []
        file_parts = []
        try:
            for item in files_sorted:
                path = str(item.get("path") or "")
                if not path or not os.path.isfile(path):
                    raise RuntimeError(f"Không tìm thấy file: {path}")
                raw_title = str(item.get("raw_title", "")).strip()
                chapter_name = tpl.replace("{num}", str(item.get("num") or "")).replace("{title}", raw_title)
                fh = open(path, "rb")
                handles.append(fh)
                form_fields.append(("name", chapter_name))
                file_parts.append(("files", (os.path.basename(path), fh)))
        except Exception as exc:
            for fh in handles:
                try:
                    fh.close()
                except Exception:
                    pass
            return {"ok": False, "error_message": f"Không đọc được file upload: {exc}"}

        try:
            target_edit_url = edit_page_url or (self._wd_normalize_url_for_site(book.get("url", "")) + "/chinh-sua")
            try:
                session.get(target_edit_url, proxies=proxies or {}, timeout=15)
            except Exception:
                pass
            base_url = self._wd_get_base_url()
            url = base_url.rstrip("/") + "/upload-content"
            headers = dict(session.headers or {})
            headers.update(
                {
                    "X-Requested-With": "XMLHttpRequest",
                    "Referer": target_edit_url,
                    "Origin": base_url.rstrip("/"),
                    "Accept": "*/*",
                    "Accept-Language": "vi-VN,vi;q=0.9,zh-CN;q=0.8,zh;q=0.7,en-US;q=0.4,en;q=0.3",
                    "Cache-Control": "no-cache",
                    "Pragma": "no-cache",
                    "Priority": "u=1, i",
                    "sec-ch-ua": '"Chromium";v="142", "Google Chrome";v="142", "Not_A Brand";v="99"',
                    "sec-ch-ua-mobile": "?0",
                    "sec-ch-ua-platform": '"Windows"',
                    "Sec-Fetch-Site": "same-origin",
                    "Sec-Fetch-Mode": "cors",
                    "Sec-Fetch-Dest": "empty",
                }
            )
            headers.pop("Content-Type", None)
            resp = session.post(url, data=form_fields, files=file_parts, proxies=proxies or {}, headers=headers, timeout=60)
            ok = False
            err_msg = (resp.text or "").strip()
            try:
                js = resp.json()
                if js.get("err") == 0:
                    ok = True
                else:
                    err_msg = str(js)
            except Exception:
                pass
            total_fields = len(form_fields) + len(file_parts)
            summary = f"[Wikidich] Upload {len(files_sorted)} file(s) -> vol {volume_id or '(mặc định)'} ({total_fields} fields) status={resp.status_code} err={err_msg[:200]}"
            self.log(summary)
            if ok:
                return {
                    "ok": True,
                    "error_message": "",
                    "uploaded_count": len(files_sorted),
                    "volume_id": volume_id,
                }
            return {
                "ok": False,
                "error_message": err_msg or f"Upload thất bại (HTTP {resp.status_code})",
                "uploaded_count": 0,
                "volume_id": volume_id,
            }
        except Exception as exc:
            if not silent:
                self.log(f"[Wikidich] Lỗi upload: {exc}")
            return {"ok": False, "error_message": str(exc), "uploaded_count": 0, "volume_id": volume_id}
        finally:
            for fh in handles:
                try:
                    fh.close()
                except Exception:
                    pass

    def _wd_collect_auto_update_files_for_book(
        self,
        book: dict,
        fanqie_link: str,
        *,
        require_min_new: int = 2,
        precomputed_diff: Optional[int] = None,
        precomputed_new_items: Optional[list] = None,
        ensure_bridge: bool = False,
    ) -> dict:
        if not isinstance(book, dict) or not book.get("id"):
            return {"ok": False, "error_message": "Thiếu dữ liệu truyện.", "new_before": 0}
        if not fanqie_link:
            return {"ok": False, "error_message": "Không có link Fanqie.", "new_before": 0}
        book_id = str(book.get("id"))
        ensure_bridge_fn = getattr(self, "_ensure_fanqie_bridge_ready", None)
        if ensure_bridge:
            if not callable(ensure_bridge_fn):
                return {
                    "ok": False,
                    "error_message": "Thiếu hàm kiểm tra fanqie_bridge.",
                    "new_before": 0,
                }
            if not ensure_bridge_fn():
                return {
                    "ok": False,
                    "error_message": "Không khởi chạy được fanqie_bridge_win.exe.",
                    "new_before": 0,
                }
        try:
            wiki_chapters = int(book.get("chapters") or 0)
        except Exception:
            wiki_chapters = 0
        proxies = self._get_proxy_for_request("fanqie")
        fanqie_headers = self._get_fanqie_headers()

        diff = precomputed_diff if isinstance(precomputed_diff, int) else None
        if diff is None:
            check_proxies = self._get_proxy_for_request("fetch_titles")
            check_headers = self.api_settings.get("fanqie_headers") if isinstance(self.api_settings, dict) else {}
            diff = self._wd_calculate_new_chapters(book, proxies=check_proxies, headers=check_headers)
        if diff is None:
            try:
                diff = int((self.wd_new_chapters or {}).get(book_id, 0) or 0)
            except Exception:
                diff = 0
        cached_items = [dict(x) for x in (precomputed_new_items or []) if isinstance(x, dict)]
        if cached_items:
            new_items = cached_items
            fanqie_total = wiki_chapters + len(new_items)
        else:
            toc = self._wd_fetch_fanqie_toc(fanqie_link, proxies=proxies, headers=fanqie_headers)
            fanqie_total = len(toc or [])
            if fanqie_total <= 0:
                return {"ok": False, "error_message": "Không lấy được mục lục Fanqie.", "new_before": 0}
            new_items = toc[wiki_chapters:]
        if not isinstance(diff, int) or diff <= 0:
            return {"ok": False, "error_message": "Không có chương mới.", "new_before": 0}
        if len(new_items) < require_min_new:
            return {
                "ok": False,
                "error_message": f"Cần > {require_min_new - 1} chương mới (hiện tại: {len(new_items)}).",
                "new_before": diff,
            }

        fallback_titles = {str(item.get("id") or item["num"]): item.get("title") for item in new_items}
        ids = [str(item.get("id") or item["num"]) for item in new_items if item.get("id") or item.get("num")]
        fetched = {}
        cleaned_by_id = {}
        batch_size = self._wd_fanqie_auto_batch_size()
        try:
            max_attempts = int((self.nd5_options or {}).get("request_retries", DEFAULT_API_SETTINGS.get("wiki_retry_count", 5)))
        except Exception:
            max_attempts = 5
        max_attempts = max(1, max_attempts)
        for idx in range(0, len(ids), batch_size):
            batch_ids = ids[idx:idx + batch_size]
            missing_ids = list(batch_ids)
            for attempt in range(1, max_attempts + 1):
                if missing_ids:
                    part = self._fanqie_download_batch(missing_ids, fallback_titles)
                    fetched.update(part)
                next_missing = []
                for cid in batch_ids:
                    normalized, reason = self._wd_validate_fanqie_payload(fetched.get(cid))
                    if reason:
                        next_missing.append(cid)
                        cleaned_by_id.pop(cid, None)
                        continue
                    cleaned_by_id[cid] = normalized
                if not next_missing:
                    break
                missing_ids = next_missing
                if attempt < max_attempts:
                    self.log(f"[Fanqie][Auto][{book_id}] Batch còn {len(missing_ids)} chương lỗi, thử lại ({attempt}/{max_attempts})...")
                    if ensure_bridge and callable(ensure_bridge_fn):
                        try:
                            ensure_bridge_fn(attempts=3, delay=0.5)
                        except TypeError:
                            ensure_bridge_fn()
                        except Exception:
                            pass
                    try:
                        self._nd5_sleep_between_requests()
                    except Exception:
                        pass

        start_num = wiki_chapters + 1
        missing_content = []
        html_fail = []
        for offset, item in enumerate(new_items):
            chap_num = start_num + offset
            cid = str(item.get("id") or item["num"])
            if cid not in fetched:
                missing_content.append((chap_num, cid))
                continue
            if cid not in cleaned_by_id:
                normalized, reason = self._wd_validate_fanqie_payload(fetched.get(cid))
                if reason:
                    if reason == "html":
                        html_fail.append((chap_num, cid))
                    else:
                        missing_content.append((chap_num, cid))
                    continue
                cleaned_by_id[cid] = normalized
        if html_fail:
            sample = ", ".join(f"#{c} (id={cid})" for c, cid in html_fail[:5])
            more = "" if len(html_fail) <= 5 else f"... và {len(html_fail) - 5} chương khác"
            return {
                "ok": False,
                "error_message": f"{len(html_fail)} chương còn thẻ HTML ({sample}{more})",
                "new_before": diff,
            }
        if missing_content:
            sample = ", ".join(f"#{c} (id={cid})" for c, cid in missing_content[:5])
            more = "" if len(missing_content) <= 5 else f"... và {len(missing_content) - 5} chương khác"
            return {
                "ok": False,
                "error_message": f"Thiếu nội dung {len(missing_content)} chương ({sample}{more})",
                "new_before": diff,
            }

        tmp_dir = self._prepare_auto_update_dir(book_id or "auto")
        parsed_files = []
        for offset, item in enumerate(new_items):
            chap_num = start_num + offset
            cid = str(item.get("id") or item["num"])
            payload = fetched.get(cid, {})
            title = payload.get("title") or item.get("title") or f"Chương {chap_num}"
            content_text = cleaned_by_id.get(cid, "")
            safe_title = re.sub(r'[\\/:*?"<>|]+', "_", title).strip() or f"{chap_num}"
            filename = f"{safe_title}.txt"
            path = os.path.join(tmp_dir, filename)
            final_text = f"{title}\n\n{content_text}".strip() + "\n"
            try:
                with open(path, "w", encoding="utf-8") as f:
                    f.write(final_text)
            except Exception as exc:
                self.log(f"[Fanqie][Auto][{book_id}] Lỗi ghi file {filename}: {exc}")
                continue
            try:
                size = os.path.getsize(path)
            except Exception:
                size = 0
            parsed_files.append({"path": path, "num": chap_num, "raw_title": title, "size": size})

        try:
            warn_kb = float((self.wikidich_upload_settings or {}).get("warn_kb", DEFAULT_UPLOAD_SETTINGS["warn_kb"]))
        except Exception:
            warn_kb = DEFAULT_UPLOAD_SETTINGS["warn_kb"]
        warn_kb = max(0.0, warn_kb)
        warn_messages = []
        if warn_kb > 0:
            warn_bytes = warn_kb * 1024
            small = [p for p in parsed_files if p.get("size", 0) and p["size"] < warn_bytes]
            if small:
                names = ", ".join(os.path.basename(p["path"]) for p in small[:5])
                more = "" if len(small) <= 5 else f"... (+{len(small) - 5})"
                warn_messages.append(f"{len(small)} file < {int(warn_kb)}KB: {names}{more}")
        if not parsed_files:
            return {"ok": False, "error_message": "Không tạo được file chương mới.", "new_before": diff}

        try:
            self._wd_apply_credit_to_files(parsed_files)
        except Exception as exc:
            self.log(f"[AutoCredit] Lỗi khi thêm credit tự động: {exc}")
        end_num = start_num + len(parsed_files) - 1
        desc_text = f"{start_num}-{end_num}"
        return {
            "ok": True,
            "book": book,
            "book_id": book_id,
            "new_before": diff,
            "parsed_files": parsed_files,
            "warn_messages": warn_messages,
            "desc_text": desc_text,
            "start_num": start_num,
            "end_num": end_num,
        }

    def _wd_auto_update_marked_worker(self, marked_ids: list, run_mode: str = "marked"):
        if pythoncom:
            pythoncom.CoInitialize()
        self._wd_loading = True
        self._wd_loading_site = getattr(self, "wd_site", "wikidich")
        self._wd_cancel_requested = False
        cancelled = False
        fatal_error = ""
        success_count = 0
        failed_count = 0
        skipped_count = 0
        history_entries = []
        icon_warning_entries = []
        processed_ids = set()
        run_now = datetime.now()
        run_date = run_now.strftime("%Y-%m-%d")
        mode_label = "Tiếp tục Auto Update" if run_mode == "continue" else "Auto Update"
        run_id = run_now.strftime("%Y%m%d%H%M%S%f")
        site, profile, _safe_site, _safe_profile = self._wd_get_autoupdate_scope()

        def _add_history(
            book_id: str,
            title: str,
            result: str,
            message: str,
            new_before: int = 0,
            uploaded_count: int = 0,
            warning: str = "",
            warning_message: str = "",
            warning_files=None,
        ):
            item = {
                "run_id": run_id,
                "date": run_date,
                "time": datetime.now().strftime("%H:%M:%S"),
                "site": site,
                "profile": profile,
                "book_id": str(book_id or ""),
                "title": str(title or ""),
                "result": result,
                "message": str(message or "")[:500],
                "new_before": int(new_before or 0),
                "uploaded_count": int(uploaded_count or 0),
            }
            if warning:
                item["warning"] = str(warning)
            if warning_message:
                item["warning_message"] = str(warning_message)[:500]
            clean_warning_files = self._wd_normalize_icon_warning_files(warning_files or [])
            if clean_warning_files:
                item["warning_files"] = clean_warning_files
            history_entries.append(item)

        def _with_warning_message(message: str, warning_message: str) -> str:
            base = str(message or "").strip()
            warn = str(warning_message or "").strip()
            if not warn:
                return base
            if not base:
                return f"Cảnh báo: {warn}"[:500]
            return f"{base} Cảnh báo: {warn}"[:500]

        try:
            all_ids = [str(bid).strip() for bid in (marked_ids or []) if str(bid).strip()]
            if not all_ids:
                self._wd_set_progress("Không có truyện được đánh dấu.", 0, 1)
                return
            books_map = self.wikidich_data.get("books", {}) if isinstance(self.wikidich_data, dict) else {}
            proxies = self._get_proxy_for_request("fetch_titles")
            fanqie_headers = self.api_settings.get("fanqie_headers") if isinstance(self.api_settings, dict) else {}
            total = len(all_ids)
            if total <= 0:
                self._wd_set_progress("Không có truyện đủ điều kiện để chạy.", 0, 1)
            for idx, bid in enumerate(all_ids, start=1):
                self._wd_ensure_not_cancelled()
                book = books_map.get(bid) if isinstance(books_map, dict) else None
                if not isinstance(book, dict):
                    skipped_count += 1
                    processed_ids.add(bid)
                    _add_history(bid, "", "not_run", "Không tìm thấy truyện trong dữ liệu local.")
                    self._wd_set_progress(f"{mode_label}: {idx}/{total}", idx, total)
                    continue
                title = str(book.get("title") or bid)
                self._wd_set_progress(f"{mode_label}: {idx}/{total} - đồng bộ {title}", idx - 1, total)
                not_found = self._wd_sync_counts_from_server([book], silent=True)
                not_found_ids = set()
                for item in (not_found or []):
                    if isinstance(item, dict):
                        not_found_ids.add(str(item.get("id") or ""))
                if bid in not_found_ids:
                    skipped_count += 1
                    processed_ids.add(bid)
                    msg = "Truyện trả về 404 hoặc không truy cập được trên server."
                    self.log(f"[AutoUpdate][{bid}] {msg}")
                    _add_history(bid, title, "not_run", msg)
                    self._wd_set_progress(f"{mode_label}: {idx}/{total}", idx, total)
                    continue

                if isinstance(books_map, dict):
                    synced_book = books_map.get(bid)
                    if isinstance(synced_book, dict):
                        book = synced_book
                        title = str(book.get("title") or bid)

                cached_diff = 0
                try:
                    cached_diff = int((self.wd_new_chapters or {}).get(bid, 0) or 0)
                except Exception:
                    cached_diff = 0
                cached_plan = self._wd_get_cached_fanqie_update_plan(book)
                cached_new_items = []
                if cached_plan:
                    cached_new_items = list(cached_plan.get("chapters") or [])
                    diff = int(cached_plan.get("new_count") or len(cached_new_items) or 0)
                    effective_diff = diff
                    self.log(f"[AutoUpdate][{bid}] Dùng cache Check cập nhật: {effective_diff} chương mới.")
                else:
                    diff, cache_entry = self._wd_calculate_new_chapters_with_cache(book, proxies=proxies, headers=fanqie_headers)
                    if cache_entry:
                        self._wd_store_new_chapter_cache_entry(bid, cache_entry)
                        cached_new_items = list(cache_entry.get("chapters") or [])
                    effective_diff = diff if isinstance(diff, int) else cached_diff
                    if diff is None and cached_diff > 0:
                        self.log(f"[AutoUpdate][{bid}] Không lấy được New theo Check cập nhật, dùng New local={cached_diff}.")
                if not isinstance(self.wd_new_chapters, dict):
                    self.wd_new_chapters = {}
                if isinstance(effective_diff, int) and effective_diff > 0:
                    self.wd_new_chapters[bid] = effective_diff
                else:
                    self.wd_new_chapters.pop(bid, None)
                self.after(0, lambda: self._wd_refresh_tree(getattr(self, "wikidich_filtered", [])))

                fanqie_link = self._wd_get_fanqie_link(book)
                if not fanqie_link:
                    skipped_count += 1
                    processed_ids.add(bid)
                    _add_history(bid, title, "not_run", "Không có link Fanqie.")
                    self._wd_set_progress(f"{mode_label}: {idx}/{total}", idx, total)
                    continue

                try:
                    new_before = int((self.wd_new_chapters or {}).get(bid, 0) or 0)
                except Exception:
                    new_before = 0
                if not isinstance(effective_diff, int) or effective_diff <= 1:
                    skipped_count += 1
                    processed_ids.add(bid)
                    _add_history(
                        bid,
                        title,
                        "not_run",
                        f"Không đủ điều kiện New > 1 (hiện tại: {new_before}).",
                        new_before=new_before,
                    )
                    self._wd_set_progress(f"{mode_label}: {idx}/{total}", idx, total)
                    continue

                self._wd_set_progress(f"{mode_label}: {idx}/{total} - bật fanqie_bridge", idx - 1, total)
                if not self._ensure_fanqie_bridge_ready():
                    failed_count += 1
                    processed_ids.add(bid)
                    err = "Không khởi chạy được fanqie_bridge_win.exe."
                    self.log(f"[AutoUpdate][{bid}] {err}")
                    _add_history(bid, title, "failed", err, new_before=new_before)
                    self._wd_set_progress(f"{mode_label}: {idx}/{total}", idx, total)
                    continue

                self._wd_set_progress(f"{mode_label}: {idx}/{total} - tải Fanqie {title}", idx - 1, total)
                payload = self._wd_collect_auto_update_files_for_book(
                    book,
                    fanqie_link,
                    require_min_new=2,
                    precomputed_diff=effective_diff if isinstance(effective_diff, int) else None,
                    precomputed_new_items=cached_new_items,
                    ensure_bridge=True,
                )
                try:
                    payload_new_before = int(payload.get("new_before") or new_before or 0)
                except Exception:
                    payload_new_before = new_before
                if not payload.get("ok"):
                    err = payload.get("error_message") or "Không thể chuẩn bị file upload."
                    msg_lower = err.lower()
                    if "không có chương mới" in msg_lower or ("cần >" in msg_lower and "chương mới" in msg_lower):
                        skipped_count += 1
                        self.log(f"[AutoUpdate][{bid}] Bỏ qua: {err}")
                        _add_history(bid, title, "not_run", err, new_before=payload_new_before)
                    else:
                        failed_count += 1
                        self.log(f"[AutoUpdate][{bid}] Thất bại chuẩn bị: {err}")
                        _add_history(bid, title, "failed", err, new_before=payload_new_before)
                    processed_ids.add(bid)
                    self._wd_set_progress(f"{mode_label}: {idx}/{total}", idx, total)
                    continue
                for warn_msg in payload.get("warn_messages") or []:
                    self.log(f"[AutoUpdate][{bid}] {warn_msg}")
                volumes_data = self._wd_fetch_upload_volumes(book, silent=True)
                if not volumes_data.get("ok"):
                    failed_count += 1
                    processed_ids.add(bid)
                    err = volumes_data.get("error_message") or "Không lấy được volume upload."
                    self.log(f"[AutoUpdate][{bid}] {err}")
                    _add_history(bid, title, "failed", err, new_before=payload_new_before)
                    self._wd_set_progress(f"{mode_label}: {idx}/{total}", idx, total)
                    continue
                self._wd_commit_volume_snapshot(book, volumes_data, save_cache=True, refresh_ui=False)
                volume = self._wd_pick_auto_upload_volume(volumes_data.get("volumes") or [])
                if not volume:
                    failed_count += 1
                    processed_ids.add(bid)
                    err = "Không có volume editable để upload."
                    self.log(f"[AutoUpdate][{bid}] {err}")
                    _add_history(bid, title, "failed", err, new_before=payload_new_before)
                    self._wd_set_progress(f"{mode_label}: {idx}/{total}", idx, total)
                    continue
                self._wd_set_progress(f"{mode_label}: {idx}/{total} - kiểm tra icon {title}", idx - 1, total)
                icon_warning_type = ""
                icon_warning_message = ""
                icon_warning_files = []
                icon_warning = self._wd_scan_upload_files_for_icon_warning(payload.get("parsed_files") or [])
                if icon_warning.get("has_warning"):
                    icon_warning_type = str(icon_warning.get("warning") or "upload_text_encoding_or_icon")
                    icon_warning_message = str(icon_warning.get("message") or "Có file không phải UTF-8 hoặc có ký tự 4-byte.")
                    icon_warning_files = self._wd_normalize_icon_warning_files(icon_warning.get("files") or [])
                    icon_warning_entries.append(
                        {
                            "book_id": bid,
                            "title": title,
                            "message": icon_warning_message,
                        }
                    )
                    self.log(f"[AutoUpdate][{bid}] Cảnh báo trước upload: {icon_warning_message}")
                upload_res = self._wd_upload_parsed_files_to_volume(
                    book=book,
                    volume_info=volume,
                    parsed_files=payload.get("parsed_files") or [],
                    desc_text=payload.get("desc_text") or "",
                    raw_title_only=True,
                    template="{title}",
                    sort_by_number=True,
                    edit_page_url=volumes_data.get("edit_page_url"),
                    silent=True,
                )
                if upload_res.get("ok"):
                    uploaded_count = int(upload_res.get("uploaded_count") or 0)
                    success_count += 1
                    processed_ids.add(bid)
                    self.log(f"[AutoUpdate][{bid}] Upload thành công {uploaded_count} chương.")
                    self.after(0, lambda b=book, c=uploaded_count: self._wd_handle_uploaded_chapters(b, c))
                    _add_history(
                        bid,
                        title,
                        "success",
                        _with_warning_message("Upload thành công.", icon_warning_message),
                        new_before=payload_new_before,
                        uploaded_count=uploaded_count,
                        warning=icon_warning_type,
                        warning_message=icon_warning_message,
                        warning_files=icon_warning_files,
                    )
                else:
                    failed_count += 1
                    processed_ids.add(bid)
                    err = upload_res.get("error_message") or "Upload thất bại."
                    self.log(f"[AutoUpdate][{bid}] {err}")
                    _add_history(
                        bid,
                        title,
                        "failed",
                        _with_warning_message(err, icon_warning_message),
                        new_before=payload_new_before,
                        warning=icon_warning_type,
                        warning_message=icon_warning_message,
                        warning_files=icon_warning_files,
                    )
                self._wd_set_progress(f"{mode_label}: {idx}/{total} - {title}", idx, total)
        except WikidichCancelled:
            cancelled = True
            self.log("[AutoUpdate] Đã dừng theo yêu cầu người dùng.")
        except Exception as exc:
            fatal_error = str(exc)
            self.log(f"[AutoUpdate] Lỗi: {exc}")
        finally:
            all_marked = [str(bid).strip() for bid in (marked_ids or []) if str(bid).strip()]
            if cancelled or fatal_error:
                books_map = self.wikidich_data.get("books", {}) if isinstance(self.wikidich_data, dict) else {}
                for bid in all_marked:
                    if bid in processed_ids:
                        continue
                    skipped_count += 1
                    title = ""
                    if isinstance(books_map, dict):
                        title = (books_map.get(bid) or {}).get("title", "")
                    reason = "Chưa thực hiện do tác vụ bị dừng."
                    if fatal_error:
                        reason = f"Chưa thực hiện do lỗi ngoài dự kiến: {fatal_error}"
                    _add_history(bid, title, "not_run", reason)
            replace_date = run_date if run_mode == "continue" else None
            replace_book_ids = all_marked if run_mode == "continue" else None
            self._wd_append_autoupdate_history(
                history_entries,
                replace_date=replace_date,
                replace_book_ids=replace_book_ids,
            )
            try:
                self._wd_save_cache()
            except Exception:
                pass
            self.after(0, lambda: self._wd_refresh_tree(getattr(self, "wikidich_filtered", [])))
            final_msg = (
                f"Kết thúc {mode_label}.\n"
                f"- Thành công: {success_count}\n"
                f"- Thất bại: {failed_count}\n"
                f"- Chưa thực hiện: {skipped_count}"
            )
            if icon_warning_entries:
                lines = []
                for item in icon_warning_entries[:8]:
                    label = str(item.get("title") or item.get("book_id") or "").strip()
                    msg = str(item.get("message") or "").strip()
                    if len(msg) > 160:
                        msg = msg[:157] + "..."
                    lines.append(f"- {label}: {msg}" if label else f"- {msg}")
                more = "" if len(icon_warning_entries) <= 8 else f"\n... và {len(icon_warning_entries) - 8} truyện khác."
                final_msg += (
                    "\n\nCảnh báo UTF-8/icon: vẫn đã upload, nhưng các dòng này được tô vàng trong lịch sử. "
                    "Cần lên web kiểm tra/sửa tay:\n"
                    + "\n".join(lines)
                    + more
                )
            self.after(
                0,
                lambda msg=final_msg, has_warn=bool(icon_warning_entries): (
                    messagebox.showwarning(mode_label, msg, parent=self)
                    if has_warn
                    else messagebox.showinfo(mode_label, msg, parent=self)
                ),
            )
            self._wd_loading = False
            self._wd_loading_site = None
            self._wd_progress_running = False
            self._wd_cancel_requested = False
            if pythoncom:
                pythoncom.CoUninitialize()
            self._wd_set_progress("Chờ thao tác...", 0, 1)

    def _wd_auto_update_fanqie(self):
        book = getattr(self, "wd_selected_book", None)
        if not book:
            messagebox.showinfo("Chưa chọn truyện", "Chọn một truyện có link Fanqie hoặc Liên kết thư mục trước.", parent=self)
            return
        linked_folder = self._wd_get_linked_folder(book)
        if linked_folder:
            self._wd_auto_update_linked_folder(book)
            return
        fanqie_link = self._wd_get_fanqie_link(book)
        if not fanqie_link:
            messagebox.showinfo("Không có nguồn", "Auto update cần link Fanqie hoặc Liên kết thư mục.", parent=self)
            return
        if self._wd_loading:
            messagebox.showinfo("Đang chạy", "Vui lòng chờ tác vụ Wikidich hiện tại kết thúc.", parent=self)
            return
        threading.Thread(target=self._wd_auto_update_worker, args=(dict(book), fanqie_link), daemon=True).start()

    def _wd_fanqie_auto_batch_size(self) -> int:
        try:
            plugin_values = self._nd5_get_plugin_values("fanqie") if hasattr(self, "_nd5_get_plugin_values") else None
            runtime_cfg = self._nd5_runtime_options_for_plugin(
                "fanqie",
                plugin_values=plugin_values,
                global_overrides=self.nd5_options if isinstance(getattr(self, "nd5_options", None), dict) else None,
            )
            batch_size = int(runtime_cfg.get("batch_size") or 1)
        except Exception:
            batch_size = 1
        return max(1, min(20, batch_size))

    def _wd_has_residual_html_in_text(self, text: str) -> bool:
        raw = (text or "").strip()
        if not raw:
            return False
        # Nếu sau khi convert vẫn còn tag html phổ biến, xem là payload lỗi.
        return bool(re.search(r"<\s*/?\s*[a-zA-Z][\w:-]*(?:\s+[^<>]*)?>", raw))

    def _wd_validate_fanqie_payload(self, payload: dict):
        if not isinstance(payload, dict):
            return "", "missing"
        content_val = payload.get("content")
        if content_val is None:
            return "", "missing"
        normalized = self._fanqie_content_to_text(content_val)
        if not normalized.strip():
            return normalized, "empty"
        if self._wd_has_residual_html_in_text(normalized):
            return normalized, "html"
        return normalized, ""

    def _wd_auto_update_worker(self, book: dict, fanqie_link: str):
        if pythoncom:
            pythoncom.CoInitialize()
        self._wd_loading = True
        self._wd_loading_site = getattr(self, "wd_site", "wikidich")
        desc_text = ""
        try:
            book_id = book.get("id")
            self._wd_set_progress("Đang bật fanqie_bridge...", 0, 0)
            if not self._ensure_fanqie_bridge_ready():
                self._wd_set_progress("Không bật được fanqie_bridge", 0, 1)
                self.after(0, lambda: messagebox.showerror("Lỗi", "Không khởi chạy được fanqie_bridge_win.exe.", parent=self))
                return

            # Đồng bộ số chương + thông tin giống luồng "Kiểm tra cập nhật (Yes)"
            self._wd_set_progress("Đang đồng bộ thông tin truyện...", 0, 1)
            sync_404 = self._wd_sync_counts_from_server([book])
            if sync_404:
                self.after(0, lambda: self._wd_handle_not_found_books(sync_404))
                self._wd_set_progress("Truyện không còn tồn tại", 0, 1)
                self.after(0, lambda: messagebox.showerror("Không tìm thấy truyện", "Truyện đã bị xóa hoặc không truy cập được trên server.", parent=self))
                return
            if book_id and isinstance(self.wikidich_data.get("books"), dict):
                synced = self.wikidich_data["books"].get(book_id)
                if isinstance(synced, dict):
                    book = synced
                    self.wd_selected_book = synced
            try:
                wiki_chapters = int(book.get("chapters") or 0)
            except Exception:
                wiki_chapters = 0

            proxies = self._get_proxy_for_request("fetch_titles")
            fanqie_headers = self.api_settings.get('fanqie_headers') if isinstance(self.api_settings, dict) else {}
            cached_diff = 0
            try:
                cached_diff = int((self.wd_new_chapters or {}).get(book_id, 0) or 0)
            except Exception:
                cached_diff = 0
            cached_plan = self._wd_get_cached_fanqie_update_plan(book)
            cached_new_items = []
            if cached_plan:
                cached_new_items = list(cached_plan.get("chapters") or [])
                diff = int(cached_plan.get("new_count") or len(cached_new_items) or 0)
                effective_diff = diff
                self.log(f"[Fanqie][Auto] Dùng cache Check cập nhật: {effective_diff} chương mới.")
            else:
                diff, cache_entry = self._wd_calculate_new_chapters_with_cache(book, proxies=proxies, headers=fanqie_headers)
                if cache_entry:
                    self._wd_store_new_chapter_cache_entry(book_id, cache_entry)
                    cached_new_items = list(cache_entry.get("chapters") or [])
                effective_diff = diff if isinstance(diff, int) else cached_diff
            def _update_new_count(new_count: int):
                if not isinstance(self.wd_new_chapters, dict):
                    self.wd_new_chapters = {}
                if isinstance(new_count, int) and new_count > 0 and book_id:
                    self.wd_new_chapters[book_id] = new_count
                elif book_id and book_id in self.wd_new_chapters:
                    self.wd_new_chapters.pop(book_id, None)
                try:
                    self._wd_save_cache()
                except Exception:
                    pass
                if getattr(self, "wikidich_filtered", None) is not None:
                    self._wd_refresh_tree(self.wikidich_filtered)
                else:
                    self._wd_apply_filters()
                if book_id:
                    self._wd_select_tree_item(book_id)

            if diff is None:
                self.log(f"[Fanqie][Auto] Không lấy được New theo Check cập nhật, dùng New local={cached_diff}.")
            self.after(0, lambda c=effective_diff: _update_new_count(c))
            if not isinstance(effective_diff, int) or effective_diff <= 0:
                self._wd_set_progress("Không có chương mới", 0, 1)
                self.after(0, lambda: messagebox.showinfo("Không có chương mới", f"Wiki hiện tại: {wiki_chapters}", parent=self))
                return

            proxies = self._get_proxy_for_request("fanqie")
            fanqie_headers = self._get_fanqie_headers()
            if cached_new_items:
                new_items = cached_new_items
            else:
                self._wd_set_progress("Đang tải mục lục Fanqie...", 0, 0)
                toc = self._wd_fetch_fanqie_toc(fanqie_link, proxies=proxies, headers=fanqie_headers)
                fanqie_total = len(toc)
                if fanqie_total == 0:
                    self.after(0, lambda: messagebox.showerror("Lỗi", "Không lấy được mục lục Fanqie.", parent=self))
                    self._wd_set_progress("Không có mục lục Fanqie", 0, 1)
                    return
                new_items = toc[wiki_chapters:]
            if not new_items:
                self._wd_set_progress("Không tìm thấy chương mới", 0, 1)
                return
            if len(new_items) < 2:
                self._wd_set_progress("Cần >=2 chương để Auto update", 0, 1)
                self.after(0, lambda: messagebox.showinfo("Quá ít chương", "Auto update chỉ chạy khi có từ 2 chương mới trở lên.", parent=self))
                return

            tmp_dir = self._prepare_auto_update_dir(book_id or "auto")
            fallback_titles = {str(item.get("id") or item["num"]): item.get("title") for item in new_items}
            ids = [str(item.get("id") or item["num"]) for item in new_items if item.get("id") or item.get("num")]
            fetched = {}
            cleaned_by_id = {}
            batch_size = self._wd_fanqie_auto_batch_size()
            try:
                max_attempts = int((self.nd5_options or {}).get("request_retries", DEFAULT_API_SETTINGS.get("wiki_retry_count", 5)))
            except Exception:
                max_attempts = 5
            max_attempts = max(1, max_attempts)

            for idx in range(0, len(ids), batch_size):
                batch_ids = ids[idx:idx + batch_size]
                missing_ids = list(batch_ids)
                for attempt in range(1, max_attempts + 1):
                    if missing_ids:
                        part = self._fanqie_download_batch(missing_ids, fallback_titles)
                        fetched.update(part)
                    next_missing = []
                    for cid in batch_ids:
                        normalized, reason = self._wd_validate_fanqie_payload(fetched.get(cid))
                        if reason:
                            next_missing.append(cid)
                            cleaned_by_id.pop(cid, None)
                            continue
                        cleaned_by_id[cid] = normalized
                    if not next_missing:
                        break
                    missing_ids = next_missing
                    if attempt < max_attempts:
                        self.log(f"[Fanqie][Auto] Batch còn {len(missing_ids)} chương lỗi, thử lại ({attempt}/{max_attempts})...")
                        try:
                            self._nd5_sleep_between_requests()
                        except Exception:
                            pass
                self._wd_set_progress(f"Tải chương Fanqie {min(len(ids), idx + batch_size)}/{len(ids)}", idx + len(batch_ids), len(ids))
            upload_cfg = {**DEFAULT_UPLOAD_SETTINGS, **(self.wikidich_upload_settings or {})}
            tpl = upload_cfg.get("template", DEFAULT_UPLOAD_SETTINGS["template"]) or "第{num}章 {title}"
            parsed_files = []
            start_num = wiki_chapters + 1
            missing_content = []
            html_fail = []
            for offset, item in enumerate(new_items):
                chap_num = start_num + offset
                cid = str(item.get("id") or item["num"])
                if cid not in fetched:
                    missing_content.append((chap_num, cid))
                    continue
                if cid not in cleaned_by_id:
                    normalized, reason = self._wd_validate_fanqie_payload(fetched.get(cid))
                    if reason:
                        if reason == "html":
                            html_fail.append((chap_num, cid))
                        else:
                            missing_content.append((chap_num, cid))
                        continue
                    cleaned_by_id[cid] = normalized
            if html_fail:
                sample = ", ".join(f"#{c} (id={cid})" for c, cid in html_fail[:5])
                more = "" if len(html_fail) <= 5 else f"... và {len(html_fail) - 5} chương khác"
                self.log(f"[Fanqie][Auto] Dừng: {len(html_fail)} chương còn thẻ HTML sau {max_attempts} lần thử ({sample}{more}).")
                self._wd_set_progress("Nội dung chương chưa sạch HTML", 0, 1)
                self.after(0, lambda: messagebox.showerror(
                    "Nội dung lỗi",
                    f"Phát hiện {len(html_fail)} chương còn thẻ HTML sau khi xử lý: {sample}{more}",
                    parent=self
                ))
                return
            if missing_content:
                sample = ", ".join(f"#{c} (id={cid})" for c, cid in missing_content[:5])
                more = "" if len(missing_content) <= 5 else f"... và {len(missing_content) - 5} chương khác"
                self.log(f"[Fanqie][Auto] Dừng: {len(missing_content)} chương thiếu nội dung ({sample}{more}).")
                self._wd_set_progress("Thiếu nội dung Fanqie", 0, 1)
                self.after(0, lambda: messagebox.showerror(
                    "Thiếu nội dung",
                    f"Không tải được nội dung {len(missing_content)} chương: {sample}{more}",
                    parent=self
                ))
                return

            for offset, item in enumerate(new_items):
                chap_num = start_num + offset
                cid = str(item.get("id") or item["num"])
                payload = fetched.get(cid, {})
                title = payload.get("title") or item.get("title") or f"Chương {chap_num}"
                content_text = cleaned_by_id.get(cid, "")
                safe_title = re.sub(r'[\\/:*?"<>|]+', "_", title).strip() or f"{chap_num}"
                filename = f"{safe_title}.txt"
                path = os.path.join(tmp_dir, filename)
                # Lưu file chỉ chứa tiêu đề Fanqie (không thêm số chương)
                heading = title
                final_text = f"{heading}\n\n{content_text}".strip() + "\n"
                try:
                    with open(path, "w", encoding="utf-8") as f:
                        f.write(final_text)
                except Exception as exc:
                    self.log(f"[Fanqie][Auto] Lỗi ghi file {filename}: {exc}")
                    continue
                size = 0
                try:
                    size = os.path.getsize(path)
                except Exception:
                    size = 0
                parsed_files.append({"path": path, "num": chap_num, "raw_title": title, "size": size})
            try:
                warn_kb = float(upload_cfg.get("warn_kb", DEFAULT_UPLOAD_SETTINGS["warn_kb"]))
            except Exception:
                warn_kb = DEFAULT_UPLOAD_SETTINGS["warn_kb"]
            warn_kb = max(0.0, warn_kb)
            warn_bytes = warn_kb * 1024
            warn_messages = []
            if warn_bytes > 0:
                small = [p for p in parsed_files if p.get("size", 0) and p["size"] < warn_bytes]
                if small:
                    names = ", ".join(os.path.basename(p["path"]) for p in small[:5])
                    more = "" if len(small) <= 5 else f"... (+{len(small) - 5})"
                    msg = f"{len(small)} file < {int(warn_kb)}KB: {names}{more}"
                    self.log(f"[Fanqie][Auto] {msg}")
                    self.after(0, lambda: messagebox.showwarning("File quá nhỏ", msg, parent=self))
                    warn_messages.append(msg)
            try:
                self._wd_apply_credit_to_files(parsed_files)
            except Exception as exc:
                self.log(f"[AutoCredit] Lỗi khi thêm credit tự động: {exc}")
            if not parsed_files:
                self._wd_set_progress("Không tạo được file mới", 0, 1)
                self.after(0, lambda: messagebox.showerror("Lỗi", "Không tạo được file chương mới.", parent=self))
                return
            end_num = start_num + len(parsed_files) - 1
            desc_text = f"{start_num}-{end_num}"
            self._wd_set_progress("Sẵn sàng upload bổ sung", 0, 1)
            self.after(0, lambda b=dict(book): self._wd_open_wiki_edit_uploader(prefill={
                "parsed_files": parsed_files,
                "desc": desc_text,
                "select_append_volume": True,
                "full_preview": True,
                "raw_title_only": True,
                "source_label": f"Tự động tải {len(parsed_files)} chương mới",
                "warn_messages": warn_messages,
                "history_source": "manual_auto_update",
                "close_on_success": True,
                "wiki_chapters_before": wiki_chapters,
            }, book_override=b))
        except Exception as exc:
            self.log(f"[Fanqie][Auto] Lỗi: {exc}")
            self.after(0, lambda: messagebox.showerror("Lỗi", f"Tác vụ Auto update thất bại: {exc}", parent=self))
        finally:
            self._wd_loading = False
            self._wd_loading_site = None
            self._wd_progress_running = False
            if pythoncom:
                pythoncom.CoUninitialize()
            self._wd_set_progress("Chờ thao tác...", 0, 1)

    def _wd_profile_safe_name(self, profile_name: Optional[str]) -> str:
        name = (profile_name or "Profile 1").strip()
        return re.sub(r"[^a-zA-Z0-9_-]+", "_", name).strip("_")

    def _wd_list_existing_profiles(self) -> list:
        profiles = []
        try:
            default_dir = os.path.join(BASE_DIR, "qt_browser_profile")
            if os.path.isdir(default_dir):
                profiles.append("Profile 1")
            for name in os.listdir(BASE_DIR):
                full = os.path.join(BASE_DIR, name)
                if os.path.isdir(full) and name.startswith("qt_browser_profile_"):
                    pname = name.replace("qt_browser_profile_", "").replace("_", " ")
                    if pname and pname not in profiles:
                        profiles.append(pname)
            profiles.sort(key=lambda x: (0 if x == "Profile 1" else 1, x))
        except Exception:
            pass
        deleted = self._wd_get_deleted_profile_names()
        if deleted:
            profiles = [p for p in profiles if p not in deleted]
        return profiles

    def _wd_sync_profile_for_startup(self):
        if not hasattr(self, "wd_profile_var"):
            return
        profiles = self._wd_list_existing_profiles()
        if not profiles:
            profiles = ["Profile 1"]
        current = (self.wd_profile_var.get() or "").strip()
        if current not in profiles:
            self.wd_profile_var.set(profiles[0])
        self._wd_on_profile_change(update_browser=False, reload_cache=False)

    def _wd_get_profile_cache_paths(self, profile_name: Optional[str] = None) -> dict:
        name = (profile_name or "Profile 1").strip()
        safe_name = self._wd_profile_safe_name(name)
        base_wd = "wikidich_cache"
        base_kc = "koanchay_cache"
        if safe_name and safe_name != "Profile_1" and name != "Profile 1":
            base_wd += f"_{safe_name}"
            base_kc += f"_{safe_name}"
        return {
            "wikidich": os.path.join(BASE_DIR, "local", f"{base_wd}.json"),
            "koanchay": os.path.join(BASE_DIR, "local", f"{base_kc}.json"),
        }

    def _wd_get_profile_recycle_dir(self, profile_name: Optional[str] = None) -> str:
        safe_name = self._wd_profile_safe_name(profile_name or "")
        if not safe_name:
            safe_name = "unknown"
        return os.path.join(BASE_DIR, "local", "profile_recycle", safe_name)

    def _wd_get_profile_recycle_entries(self) -> dict:
        entries = getattr(self, "profile_recycle", None)
        if isinstance(entries, dict):
            return entries
        return {}

    def _wd_get_deleted_profile_names(self) -> set:
        deleted = set()
        for key, entry in self._wd_get_profile_recycle_entries().items():
            if isinstance(entry, dict):
                deleted.add(entry.get("profile") or key)
            else:
                deleted.add(key)
        return deleted

    def _wd_find_profile_recycle_entry(self, profile_name: str):
        target = (profile_name or "").strip()
        if not target:
            return None, None
        for key, entry in self._wd_get_profile_recycle_entries().items():
            if isinstance(entry, dict) and entry.get("profile") == target:
                return key, entry
        return None, None

    def _wd_get_browser_profile_name(self) -> str:
        if hasattr(self, "browser_overlay") and self.browser_overlay and self.browser_overlay.profile_dir:
            dir_name = os.path.basename(self.browser_overlay.profile_dir)
            if dir_name == "qt_browser_profile":
                return "Profile 1"
            if dir_name.startswith("qt_browser_profile_"):
                return dir_name.replace("qt_browser_profile_", "").replace("_", " ")
        return "Profile 1"

    def _wd_restart_browser_overlay(self, profile_name: str, create_if_missing: bool = False):
        if not hasattr(self, "browser_overlay") or not self.browser_overlay:
            return
        profile_dir = self._wd_get_profile_dir(profile_name)
        if not os.path.isdir(profile_dir):
            profiles = self._wd_list_existing_profiles()
            fallback_name = None
            for candidate in profiles:
                candidate_dir = self._wd_get_profile_dir(candidate)
                if os.path.isdir(candidate_dir):
                    fallback_name = candidate
                    profile_dir = candidate_dir
                    break
            if not fallback_name and create_if_missing:
                try:
                    os.makedirs(profile_dir, exist_ok=True)
                except Exception:
                    pass
            elif not fallback_name:
                return
            if fallback_name and hasattr(self, "wd_profile_var") and self.wd_profile_var.get() != fallback_name:
                self.wd_profile_var.set(fallback_name)
        self.browser_overlay.set_profile(profile_dir)
        self.after(200, self.browser_overlay.show)

    def _wd_pick_profile_after_delete(self, deleted_profile: str) -> tuple[str, list]:
        deleted = (deleted_profile or "").strip()
        profiles = [
            profile
            for profile in self._wd_list_existing_profiles()
            if profile and profile != deleted and os.path.isdir(self._wd_get_profile_dir(profile))
        ]
        return (profiles[0] if profiles else "Profile 1", profiles)

    def _wd_get_profile_dir(self, profile_name: Optional[str] = None) -> str:
        name = profile_name
        if not name and hasattr(self, "wd_profile_var"):
            name = self.wd_profile_var.get()
        name = (name or "Profile 1").strip()
        safe_name = self._wd_profile_safe_name(name)
        if not safe_name or safe_name == "Profile_1" or name == "Profile 1":
            return os.path.join(BASE_DIR, "qt_browser_profile")
        return os.path.join(BASE_DIR, f"qt_browser_profile_{safe_name}")

    def _wd_get_cookie_db_path(self, profile_name: Optional[str] = None) -> str:
        profile_dir = self._wd_get_profile_dir(profile_name)
        return os.path.join(profile_dir, "storage", "Cookies")

    def _wd_on_profile_change(self, event=None, reload_cache: bool = True, update_browser: bool = True):
        if not hasattr(self, "wd_profile_var"):
            return
        profile_name = (self.wd_profile_var.get() or "Profile 1").strip()
        profile_dir = self._wd_get_profile_dir(profile_name)
        safe_name = self._wd_profile_safe_name(profile_name)
        if not safe_name:
            return

        self.log(f"[App] Chuyển profile: {profile_name} (Dir: {os.path.basename(profile_dir)})")
        
        # 1. Update Cookie DB Path
        self.cookies_db_path = self._wd_get_cookie_db_path(profile_name)
        
        # 2. Update BrowserOverlay if it exists
        if update_browser and hasattr(self, "browser_overlay") and self.browser_overlay:
            was_running = self.browser_overlay.is_running()
            self.browser_overlay.set_profile(profile_dir)
            if was_running:
                 self.log("[App] Khởi động lại trình duyệt với profile mới...")
                 # Delay slightly to ensure process cleanup
                 self.after(500, self.browser_overlay.show)
            
        # 3. Close Cookie Manager if open
        if self.cookie_window and self.cookie_window.winfo_exists():
            try:
                self.cookie_window.destroy()
            except Exception:
                pass
            self.cookie_window = None
            self._update_cookie_menu_state()
            
        # 4. Clear memory cookies
        self._browser_cookies = {}
        
        # 5. Switch Cache
        cache_paths = self._wd_get_profile_cache_paths(profile_name)
        self.wikidich_cache_path = cache_paths["wikidich"]
        if not hasattr(self, "_wd_cache_paths"):
            self._wd_cache_paths = {}
        self._wd_cache_paths["wikidich"] = cache_paths["wikidich"]
        self._wd_cache_paths["koanchay"] = cache_paths["koanchay"]
        if hasattr(self, "_wd_controllers"):
            for site in ("wikidich", "koanchay"):
                ctrl = self._wd_controllers.get(site)
                if ctrl:
                    ctrl.state.cache_path = self._wd_cache_paths[site]
                    ctrl.state.profile = profile_name
        
        if reload_cache:
            # Reload cache
            self.wikidich_data = {"username": None, "book_ids": [], "books": {}, "synced_at": None}
            self._wd_load_cache()
            if getattr(self, "wikidich_filtered", None) is not None:
                 self._wd_refresh_tree(self.wikidich_filtered)
            else:
                 self._wd_refresh_tree()
        self._wd_load_resume_state()
        self._wd_load_foreign_resume_state()
        self._wd_load_autoupdate_state()
        self._wd_update_user_label()
        self._wd_update_foreign_mode_ui()
        self._wd_update_auto_menu_state()

    def _wd_update_user_label(self):
        if not hasattr(self, "wd_user_label"):
            return
        username = self.wikidich_data.get("username")
        
        # Color logic
        site = getattr(self, "wd_site", "wikidich") or "wikidich"
        if site == "koanchay":
            self.wd_user_label.config(foreground="#ec4899") # Pink
        else:
            # Check theme? Or just default
            fg = getattr(self, "_theme_colors", {}).get('text', 'black') if hasattr(self, "_theme_colors") else 'black'
            self.wd_user_label.config(foreground=fg)
            
        full_text = f"User: {username}" if username else "Chưa đăng nhập / Chưa tải Works"
        
        # Truncate if too long (approx chars)
        max_chars = 30
        if len(full_text) > max_chars:
             display_text = full_text[:max_chars-3] + "..."
        else:
             display_text = full_text
             
        self.wd_user_label.config(text=display_text)
        # Tooltip for full text?
        # Standard tooltip mechanism not present in mixin? 
        # I'll modify the label width in creation instead (already done).

    def _wd_cleanup_profile_recycle(self):
        entries = self._wd_get_profile_recycle_entries()
        if not entries:
            return
        now = time.time()
        ttl_seconds = 7 * 24 * 3600
        changed = False
        for key, entry in list(entries.items()):
            if not isinstance(entry, dict):
                entries.pop(key, None)
                changed = True
                continue
            deleted_at = entry.get("deleted_at")
            if not isinstance(deleted_at, (int, float)) or now - deleted_at < ttl_seconds:
                continue
            for path in (entry.get("cache_files") or {}).values():
                if path and os.path.isfile(path):
                    try:
                        os.remove(path)
                    except Exception:
                        pass
            recycle_dir = entry.get("recycle_dir") or self._wd_get_profile_recycle_dir(entry.get("profile") or key)
            try:
                if os.path.isdir(recycle_dir) and not os.listdir(recycle_dir):
                    os.rmdir(recycle_dir)
            except Exception:
                pass
            entries.pop(key, None)
            changed = True
        if changed:
            self.profile_recycle = entries
            if hasattr(self, "app_config"):
                self.app_config['profile_recycle'] = dict(entries)
            if hasattr(self, "save_config"):
                try:
                    self.save_config()
                except Exception:
                    pass

    def _wd_restore_profile_from_recycle(self, profile_name: str, *, switch_after: bool = False) -> bool:
        key, entry = self._wd_find_profile_recycle_entry(profile_name)
        if not entry:
            return False
        was_running = False
        browser_profile = self._wd_get_browser_profile_name()
        if hasattr(self, "browser_overlay") and self.browser_overlay:
            try:
                was_running = self.browser_overlay.is_running()
                if was_running:
                    self.browser_overlay.hide()
            except Exception:
                pass
        cache_paths = self._wd_get_profile_cache_paths(profile_name)
        restored = False
        for site, dest in cache_paths.items():
            src = (entry.get("cache_files") or {}).get(site)
            if src and os.path.isfile(src):
                os.makedirs(os.path.dirname(dest), exist_ok=True)
                if os.path.isfile(dest):
                    try:
                        os.remove(dest)
                    except Exception:
                        pass
                try:
                    shutil.move(src, dest)
                    restored = True
                except Exception:
                    pass
        profile_dir = self._wd_get_profile_dir(profile_name)
        os.makedirs(profile_dir, exist_ok=True)
        recycle_dir = entry.get("recycle_dir") or self._wd_get_profile_recycle_dir(profile_name)
        try:
            if os.path.isdir(recycle_dir) and not os.listdir(recycle_dir):
                os.rmdir(recycle_dir)
        except Exception:
            pass
        entries = self._wd_get_profile_recycle_entries()
        entries.pop(key, None)
        self.profile_recycle = entries
        if hasattr(self, "app_config"):
            self.app_config['profile_recycle'] = dict(entries)
        if hasattr(self, "save_config"):
            try:
                self.save_config()
            except Exception:
                pass
        if switch_after and hasattr(self, "wd_profile_var"):
            self.wd_profile_var.set(profile_name)
            self._wd_on_profile_change(update_browser=False)
            browser_profile = profile_name
        if was_running:
            self._wd_restart_browser_overlay(browser_profile, create_if_missing=True)
        return restored

    def _wd_offer_restore_for_profile(self, profile_name: str) -> bool:
        _key, entry = self._wd_find_profile_recycle_entry(profile_name)
        if not entry:
            return False
        if messagebox.askyesno(
            "Khôi phục cache",
            f"Tìm thấy cache Wikidich/Koanchay của profile '{profile_name}' đã xóa.\n"
            "Bạn có muốn khôi phục không?"
        ):
            return self._wd_restore_profile_from_recycle(profile_name)
        return False

    def _wd_delete_profile(self, profile_name: str) -> bool:
        name = (profile_name or "").strip()
        if not name:
            return False
        current_profile = self.wd_profile_var.get() if hasattr(self, "wd_profile_var") else ""
        fallback_profiles = None
        was_running = False
        browser_profile = self._wd_get_browser_profile_name()
        deleting_browser_profile = browser_profile == name
        stopped_browser_for_delete = False
        if hasattr(self, "browser_overlay") and self.browser_overlay:
            try:
                was_running = self.browser_overlay.is_running()
                if was_running and deleting_browser_profile:
                    self.browser_overlay.stop()
                    stopped_browser_for_delete = True
            except Exception:
                pass
        profile_dir = self._wd_get_profile_dir(name)
        cache_paths = self._wd_get_profile_cache_paths(name)
        recycle_dir = None
        moved = {}
        had_profile_dir = os.path.isdir(profile_dir)
        for site, src in cache_paths.items():
            if src and os.path.isfile(src):
                if not recycle_dir:
                    recycle_dir = self._wd_get_profile_recycle_dir(name)
                    os.makedirs(recycle_dir, exist_ok=True)
                dest = os.path.join(recycle_dir, os.path.basename(src))
                if os.path.isfile(dest):
                    try:
                        os.remove(dest)
                    except Exception:
                        pass
                try:
                    shutil.move(src, dest)
                    moved[site] = dest
                except Exception:
                    pass
        removed_profile_dir = False
        try:
            if os.path.isdir(profile_dir):
                shutil.rmtree(profile_dir)
                removed_profile_dir = True
        except Exception as exc:
            if deleting_browser_profile:
                messagebox.showerror("Lỗi", f"Không thể xóa profile '{name}': {exc}")
                return False
            try:
                self.log(f"[App] Không thể xóa profile '{name}': {exc}")
            except Exception:
                pass
            return False
        entries = self._wd_get_profile_recycle_entries()
        changed = False
        if moved or had_profile_dir or removed_profile_dir:
            entries[self._wd_profile_safe_name(name) or name] = {
                "profile": name,
                "deleted_at": time.time(),
                "cache_files": moved,
                "recycle_dir": recycle_dir,
            }
            changed = True
        else:
            key, _entry = self._wd_find_profile_recycle_entry(name)
            if key:
                entries.pop(key, None)
                changed = True
            if recycle_dir and os.path.isdir(recycle_dir):
                try:
                    if not os.listdir(recycle_dir):
                        os.rmdir(recycle_dir)
                except Exception:
                    pass
        if changed:
            self.profile_recycle = entries
            if hasattr(self, "app_config"):
                self.app_config['profile_recycle'] = dict(entries)
            if hasattr(self, "save_config"):
                try:
                    self.save_config()
                except Exception:
                    pass
        self._wd_scan_profiles()
        self._wd_sync_profiles_all_sites()
        if (current_profile == name or deleting_browser_profile) and hasattr(self, "wd_profile_var"):
            fallback, fallback_profiles = self._wd_pick_profile_after_delete(name)
            self.wd_profile_var.set(fallback)
            self._wd_on_profile_change(update_browser=False)
            browser_profile = fallback
        if stopped_browser_for_delete:
            create_if_missing = False
            if fallback_profiles is not None:
                create_if_missing = not bool(fallback_profiles)
            self._wd_restart_browser_overlay(browser_profile, create_if_missing=create_if_missing)
        return True

    def _wd_rename_profile(self, old_name: str, new_name: str) -> bool:
        old = (old_name or "").strip()
        new = (new_name or "").strip()
        if not old or not new or old == new:
            return False
        was_running = False
        browser_profile = self._wd_get_browser_profile_name()
        if hasattr(self, "browser_overlay") and self.browser_overlay:
            try:
                was_running = self.browser_overlay.is_running()
                if was_running:
                    self.browser_overlay.hide()
            except Exception:
                pass
        deleted = self._wd_get_deleted_profile_names()
        if new in deleted:
            messagebox.showwarning("Profile đã xóa", "Tên profile này đang nằm trong thùng rác, hãy khôi phục hoặc chọn tên khác.")
            return False
        new_dir = self._wd_get_profile_dir(new)
        if os.path.exists(new_dir):
            messagebox.showwarning("Trùng tên", "Profile này đã tồn tại.")
            return False
        old_dir = self._wd_get_profile_dir(old)
        if os.path.isdir(old_dir):
            try:
                shutil.move(old_dir, new_dir)
            except Exception as exc:
                messagebox.showerror("Lỗi", f"Không thể đổi tên profile: {exc}")
                return False
        old_paths = self._wd_get_profile_cache_paths(old)
        new_paths = self._wd_get_profile_cache_paths(new)
        for site, src in old_paths.items():
            dest = new_paths.get(site)
            if src and dest and os.path.isfile(src):
                os.makedirs(os.path.dirname(dest), exist_ok=True)
                if os.path.isfile(dest):
                    try:
                        os.remove(dest)
                    except Exception:
                        pass
                try:
                    shutil.move(src, dest)
                except Exception:
                    pass
        if hasattr(self, "wd_profile_var") and self.wd_profile_var.get() == old:
            self.wd_profile_var.set(new)
            self._wd_on_profile_change(update_browser=False)
            browser_profile = new
        self._wd_scan_profiles()
        if hasattr(self, "save_config"):
            try:
                self.save_config()
            except Exception:
                pass
        if was_running:
            self._wd_restart_browser_overlay(browser_profile, create_if_missing=False)
        return True

    def _on_browser_profile_delete_request(self, profile_name: str):
        if not profile_name:
            return
        ok = self._wd_delete_profile(profile_name)
        if ok:
            messagebox.showinfo(
                "Đã xóa profile",
                "Profile đã được xóa. Cache Wikidich/Koanchay được chuyển vào thùng rác và sẽ tự xóa sau 7 ngày."
            )

    def _on_browser_profile_rename_request(self, payload: dict):
        if not isinstance(payload, dict):
            return
        old = payload.get("old")
        new = payload.get("new")
        if not old or not new:
            return
        self._wd_rename_profile(old, new)

    def _on_browser_profile_restore_request(self, profile_name: str):
        if not profile_name:
            return
        restored = self._wd_restore_profile_from_recycle(profile_name, switch_after=True)
        if restored:
            self._wd_scan_profiles()
            self._wd_sync_profiles_all_sites()
            messagebox.showinfo("Khôi phục", f"Đã khôi phục cache cho profile '{profile_name}'.")
        else:
            messagebox.showwarning("Khôi phục", "Không tìm thấy cache để khôi phục.")

    def _on_browser_profile_switched(self, name):
        self.log(f"[App] Trình duyệt yêu cầu chuyển Profile: {name}")
        # Rescan to ensure new profile exists in list if created
        self._wd_scan_profiles()
        self._wd_offer_restore_for_profile(name)
        
        if hasattr(self, "wd_profile_var"):
             # We set the var and force update
             self.wd_profile_var.set(name)
             self._wd_on_profile_change()
