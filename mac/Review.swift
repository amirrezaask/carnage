#if REVIEW
import Cocoa
import WebKit

// A local QA build can capture its own window, including the native WebKit
// composition of the HUD over the WebGL canvas. This bridge is never shipped.
@MainActor
final class Review: NSObject, WKScriptMessageHandlerWithReply {
    let mode = CommandLine.arguments.dropFirst().first ?? "stills"
    private let output = URL(fileURLWithPath: CommandLine.arguments.dropFirst(2).first ?? "dist/checks",
                             isDirectory: true)
    private var lastFrame: Data?

    override init() {
        super.init()
        do { try FileManager.default.createDirectory(at: output, withIntermediateDirectories: true) }
        catch { print(error); exit(1) }
        DispatchQueue.main.asyncAfter(deadline: .now() + 180) {
            print("Review timed out")
            exit(2)
        }
    }

    func userContentController(_ userContentController: WKUserContentController,
        didReceive message: WKScriptMessage, replyHandler: @escaping @MainActor @Sendable (Any?, String?) -> Void) {
        guard message.frameInfo.isMainFrame, let item = message.body as? [String: String],
              let view = message.webView else { replyHandler(nil, "Invalid request"); return }
        if let log = item["log"] {
            print(log, view.window?.occlusionState.contains(.visible) == true ? "visible" : "covered")
            fflush(stdout)
            replyHandler(true, nil)
            return
        }
        if let end = item["end"] {
            print(end)
            exit(end == "ok" ? 0 : 1)
        }
        if let encoded = item["track"], encoded.count < 8_000_000,
           let wave = Data(base64Encoded: encoded), wave.starts(with: "RIFF".utf8) {
            do {
                try wave.write(to: output.appendingPathComponent("mix.wav"))
                replyHandler(true, nil)
            } catch { replyHandler(nil, error.localizedDescription) }
            return
        }
        guard let name = item["shot"], name.range(of: #"^[a-zA-Z0-9_-]+$"#, options: .regularExpression) != nil
        else { replyHandler(nil, "Unknown request"); return }
        let jpeg = item["format"] == "jpg"
        let file = output.appendingPathComponent(name).appendingPathExtension(jpeg ? "jpg" : "png")
        let config = WKSnapshotConfiguration()
        config.afterScreenUpdates = true
        view.takeSnapshot(with: config) { image, error in
            guard let image, let cg = image.cgImage(forProposedRect: nil, context: nil, hints: nil),
                  let data = NSBitmapImageRep(cgImage: cg).representation(using: jpeg ? .jpeg : .png,
                          properties: [.compressionFactor: 0.95]) else {
                replyHandler(nil, error?.localizedDescription ?? "Snapshot failed")
                return
            }
            if jpeg {
                if data == self.lastFrame { replyHandler(nil, "Repeated video frame at \(name)"); return }
                self.lastFrame = data
            }
            do { try data.write(to: file); replyHandler(true, nil) }
            catch { replyHandler(nil, error.localizedDescription) }
        }
    }
}
#endif
