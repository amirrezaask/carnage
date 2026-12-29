import Cocoa
import WebKit

// Serve the packaged game without opening a listening port. Only the same
// small set of paths as the local development server may be requested.
@MainActor
final class LocalFiles: NSObject, WKURLSchemeHandler {
    private let folder = Bundle.main.resourceURL!.appendingPathComponent("site")
    private let types = [
        "css": "text/css", "js": "text/javascript", "html": "text/html",
        "wasm": "application/wasm", "png": "image/png", "wav": "audio/wav",
        "glb": "model/gltf-binary", "md": "text/plain", "mp3": "audio/mpeg"
    ]

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url, url.host == "yard",
              url.path.range(of: #"^/(?:art/|audio/)?[a-zA-Z0-9_-]+\.[a-z0-9]+$"#, options: .regularExpression) != nil,
              let type = types[url.pathExtension] else {
            task.didFailWithError(URLError(.badURL))
            return
        }
        let file = folder.appendingPathComponent(String(url.path.dropFirst()))
        do {
            let contents = try Data(contentsOf: file, options: .mappedIfSafe)
            let fields = ["Content-Type": type, "Content-Length": String(contents.count),
                          "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store"]
            guard let response = HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: fields)
            else { throw URLError(.badServerResponse) }
            task.didReceive(response)
            task.didReceive(contents)
            task.didFinish()
        } catch {
            task.didFailWithError(error)
        }
    }

    // Reads and replies are synchronous on the main actor.
    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}
}

@MainActor
final class Game: NSObject, NSApplicationDelegate, WKNavigationDelegate {
    private var window: NSWindow!
    private var view: WKWebView!
    private let root = URL(string: "carnage://yard/index.html")!

    func applicationDidFinishLaunching(_ notification: Notification) {
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(LocalFiles(), forURLScheme: "carnage")
        let screen = NSScreen.main?.visibleFrame ?? NSRect(x: 0, y: 0, width: 1400, height: 900)
        let width = min(screen.width * 0.9, (screen.height - 70) * 16 / 9, 1440)
        var rect = NSRect(x: 0, y: 0, width: width.rounded(), height: (width * 9 / 16).rounded())
        var url = root
        #if REVIEW
        let checker = Review()
        config.preferences.inactiveSchedulingPolicy = .none
        config.userContentController.addScriptMessageHandler(checker, contentWorld: .page, name: "check")
        url = root.appending(queryItems: [URLQueryItem(name: "trial", value: checker.mode)])
        let size: NSSize = switch checker.mode {
        case "phone": NSSize(width: 390, height: 844)
        case "compact": NSSize(width: 320, height: 568)
        case "landscape": NSSize(width: 844, height: 390)
        case "desktop": NSSize(width: 1280, height: 720)
        default: checker.mode.hasPrefix("tall") ? NSSize(width: 540, height: 960) : NSSize(width: 960, height: 540)
        }
        rect = NSRect(origin: .zero, size: size)
        #endif

        installMenu()
        window = NSWindow(contentRect: rect, styleMask: [.titled, .closable, .miniaturizable, .resizable],
                          backing: .buffered, defer: false)
        window.title = "Carnage"
        #if !REVIEW
        window.contentMinSize = NSSize(width: 800, height: 500)
        #endif
        window.isReleasedWhenClosed = false
        window.backgroundColor = NSColor(srgbRed: 0.033, green: 0.05, blue: 0.063, alpha: 1)
        window.center()
        view = WKWebView(frame: rect, configuration: config)
        view.underPageBackgroundColor = window.backgroundColor
        view.navigationDelegate = self
        window.contentView = view
        #if REVIEW
        window.ignoresMouseEvents = true
        window.alphaValue = 0.06
        window.orderFrontRegardless()
        #else
        window.makeKeyAndOrderFront(nil)
        window.makeFirstResponder(view)
        NSApp.activate()
        #endif
        view.load(URLRequest(url: url))
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping @MainActor (WKNavigationActionPolicy) -> Void) {
        let url = navigationAction.request.url
        decisionHandler(url?.scheme == root.scheme && url?.host == root.host ? .allow : .cancel)
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        webView.reload()
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    private func installMenu() {
        let menu = NSMenu()
        NSApp.mainMenu = menu
        let app = NSMenu(title: "Carnage")
        menu.addItem(withTitle: "Carnage", action: nil, keyEquivalent: "").submenu = app
        app.addItem(withTitle: "Hide Carnage", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        app.addItem(.separator())
        app.addItem(withTitle: "Quit Carnage", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let window = NSMenu(title: "Window")
        menu.addItem(withTitle: "Window", action: nil, keyEquivalent: "").submenu = window
        window.addItem(withTitle: "Close", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        window.addItem(withTitle: "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        window.addItem(withTitle: "Enter Full Screen", action: #selector(NSWindow.toggleFullScreen(_:)), keyEquivalent: "f")
            .keyEquivalentModifierMask = [.control, .command]
        NSApp.windowsMenu = window
    }
}

let app = NSApplication.shared
let game = Game()
#if REVIEW
app.setActivationPolicy(.accessory)
#else
app.setActivationPolicy(.regular)
#endif
app.delegate = game
app.run()
