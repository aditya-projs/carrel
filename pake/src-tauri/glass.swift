// The Mac side of Carrel: switches on WebKit's Liquid Glass for the page, keeps the menu bar and title bar
// away in full screen, and supplies the three window buttons there.
import AppKit
import WebKit
import ObjectiveC

private let fullOptions: NSApplication.PresentationOptions = [.fullScreen, .hideDock, .hideMenuBar]
@MainActor private var done = false

private func webView(in view: NSView) -> WKWebView? {
    if let web = view as? WKWebView { return web }
    return view.subviews.lazy.compactMap { webView(in: $0) }.first
}

@MainActor private func setUp(_ window: NSWindow) {
    guard !done, let content = window.contentView, let web = webView(in: content) else { return }
    done = true
    // private WebKit switch: without it the page's -apple-visual-effect is ignored
    let prefs = web.configuration.preferences
    if prefs.responds(to: NSSelectorFromString("_setUseSystemAppearance:")) { prefs.setValue(true, forKey: "useSystemAppearance") }

    // AppKit asks the window's delegate what full screen should hide; this answer survives switching apps
    if let delegate = window.delegate {
        let answer: @convention(block) (AnyObject, NSWindow, UInt) -> UInt = { _, _, _ in fullOptions.rawValue }
        class_replaceMethod(type(of: delegate), NSSelectorFromString("window:willUseFullScreenPresentationOptions:"),
                            imp_implementationWithBlock(answer), "Q@:@Q")
        window.delegate = nil
        window.delegate = delegate
    }

    let lights = NSView(frame: NSRect(x: 22, y: content.isFlipped ? 22 : content.bounds.height - 38, width: 60, height: 16))
    lights.autoresizingMask = content.isFlipped ? [] : [.minYMargin]
    lights.isHidden = true
    let mask: NSWindow.StyleMask = [.titled, .closable, .miniaturizable, .resizable]
    let kinds: [(NSWindow.ButtonType, Selector?)] = [(.closeButton, #selector(NSWindow.performClose(_:))), (.miniaturizeButton, nil),
                                                     (.zoomButton, #selector(NSWindow.toggleFullScreen(_:)))]
    for (i, (kind, action)) in kinds.enumerated() {
        guard let b = NSWindow.standardWindowButton(kind, for: mask) else { continue }
        b.setFrameOrigin(NSPoint(x: Double(i) * 20, y: 0))
        b.target = window
        b.action = action
        b.isEnabled = action != nil // (macOS can't minimise a full screen window either)
        lights.addSubview(b)
    }
    content.addSubview(lights, positioned: .above, relativeTo: nil)

    // also catches a window that opened already in full screen
    Timer.scheduledTimer(withTimeInterval: 0.25, repeats: true) { _ in
        MainActor.assumeIsolated {
            let full = window.styleMask.contains(.fullScreen)
            lights.isHidden = !full
            if full, NSApp.presentationOptions.contains(.fullScreen), NSApp.presentationOptions != fullOptions {
                NSApp.presentationOptions = fullOptions
            }
        }
    }
}

@_cdecl("carrel_window")
public func carrelWindow(_ window: UnsafeMutableRawPointer) {
    let ns = Unmanaged<NSWindow>.fromOpaque(window).takeUnretainedValue()
    MainActor.assumeIsolated { setUp(ns) }
}
