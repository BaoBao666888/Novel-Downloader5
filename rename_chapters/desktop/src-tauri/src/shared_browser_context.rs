use tauri::{AppHandle, Emitter, Manager, Webview};
use webview2_com::Microsoft::Web::WebView2::Win32::*;
use webview2_com::{ContextMenuRequestedEventHandler, CustomItemSelectedEventHandler, take_pwstr};
use windows::core::{BOOL, HSTRING, Interface, PWSTR};

use super::{SharedBrowserState, is_allowed_web_url, open_browser_tab};

pub(super) fn install(view: &Webview, app: &AppHandle, tab_id: u64) {
    let app = app.clone();
    let _ = view.with_webview(move |platform| unsafe {
        let result: windows::core::Result<()> = (|| {
            let core = platform.controller().CoreWebView2()?;
            let environment: ICoreWebView2Environment9 = platform.environment().cast()?;
            let core: ICoreWebView2_11 = core.cast()?;
            let handler = ContextMenuRequestedEventHandler::create(Box::new(move |_, args| {
                if let Some(args) = args {
                    append_actions(&environment, &args, &app, tab_id)?;
                }
                Ok(())
            }));
            core.add_ContextMenuRequested(&handler, &mut 0)
        })();
        let _ = result;
    });
}

unsafe fn append_actions(
    environment: &ICoreWebView2Environment9,
    args: &ICoreWebView2ContextMenuRequestedEventArgs,
    app: &AppHandle,
    tab_id: u64,
) -> windows::core::Result<()> {
    unsafe {
        let target = args.ContextMenuTarget()?;
        let mut kind = COREWEBVIEW2_CONTEXT_MENU_TARGET_KIND::default();
        target.Kind(&mut kind)?;
        let mut uris = Vec::new();
        let mut has_link = BOOL(0);
        target.HasLinkUri(&mut has_link)?;
        if has_link.as_bool() {
            let mut raw = PWSTR::null();
            target.LinkUri(&mut raw)?;
            uris.push(("liên kết", take_pwstr(raw)));
        }
        let mut has_source = BOOL(0);
        target.HasSourceUri(&mut has_source)?;
        if kind == COREWEBVIEW2_CONTEXT_MENU_TARGET_KIND_IMAGE && has_source.as_bool() {
            let mut raw = PWSTR::null();
            target.SourceUri(&mut raw)?;
            uris.push(("ảnh", take_pwstr(raw)));
        }

        let items = args.MenuItems()?;
        for (label, raw) in uris {
            let Ok(url) = tauri::Url::parse(&raw) else {
                continue;
            };
            if !is_allowed_web_url(&url) {
                continue;
            }
            for share in [false, true] {
                let label = HSTRING::from(if share {
                    format!("Chia sẻ {label}")
                } else {
                    format!("Mở {label} trong tab nền")
                });
                let item = environment.CreateContextMenuItem(
                    &label,
                    None,
                    COREWEBVIEW2_CONTEXT_MENU_ITEM_KIND_COMMAND,
                )?;
                let app = app.clone();
                let url = url.clone();
                let handler = CustomItemSelectedEventHandler::create(Box::new(move |_, _| {
                    let active = app
                        .state::<SharedBrowserState>()
                        .tabs
                        .lock()
                        .is_ok_and(|state| state.active_tab_id == Some(tab_id));
                    if !active {
                        return Ok(());
                    }
                    if share {
                        let _ = app.emit_to("main", "shared-browser-share-link", url.as_str());
                    } else {
                        let app = app.clone();
                        let url = url.clone();
                        tauri::async_runtime::spawn_blocking(move || {
                            if let Err(message) =
                                open_browser_tab(&app, url.as_str(), None, true, false)
                            {
                                let _ =
                                    app.emit_to("main", "shared-browser-context-error", message);
                            }
                        });
                    }
                    Ok(())
                }));
                item.add_CustomItemSelected(&handler, &mut 0)?;
                items.InsertValueAtIndex(0, &item)?;
            }
        }
        Ok(())
    }
}
