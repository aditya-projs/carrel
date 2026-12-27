/// Called by the page once at start; see glass.swift.
#[tauri::command]
pub fn glass_bar(window: tauri::WebviewWindow) {
    #[cfg(target_os = "macos")]
    {
        extern "C" {
            fn carrel_window(window: *mut std::ffi::c_void);
        }
        // (a sync command runs on the main thread)
        if let Ok(ns) = window.ns_window() {
            unsafe { carrel_window(ns) }
        }
    }
}
