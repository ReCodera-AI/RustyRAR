import Cocoa
import FinderSync

final class FinderSync: FIFinderSync {
    private static let archiveExtensions: Set<String> = [
        "zip", "rar", "7z", "tar", "gz", "tgz", "zst", "zstd", "tzst"
    ]

    private static let compoundArchiveSuffixes: [String] = [
        ".tar.gz", ".tar.bz2", ".tar.xz", ".tar.zst"
    ]

    private lazy var menuIcon: NSImage? = {
        guard let url = Bundle(for: FinderSync.self).url(forResource: "MenuIcon", withExtension: "png"),
              let img = NSImage(contentsOf: url) else {
            return nil
        }
        img.size = NSSize(width: 16, height: 16)
        img.isTemplate = false
        return img
    }()

    override init() {
        super.init()

        var roots: Set<URL> = [
            FileManager.default.homeDirectoryForCurrentUser,
            URL(fileURLWithPath: "/Volumes", isDirectory: true),
        ]

        if let mounted = FileManager.default.mountedVolumeURLs(
            includingResourceValuesForKeys: nil,
            options: [.skipHiddenVolumes]
        ) {
            for url in mounted {
                roots.insert(url)
            }
        }

        FIFinderSyncController.default().directoryURLs = roots
    }

    // MARK: - Context Menu

    override func menu(for menuKind: FIMenuKind) -> NSMenu? {
        guard menuKind == .contextualMenuForItems else {
            return nil
        }

        let selectedURLs = FIFinderSyncController.default().selectedItemURLs() ?? []
        guard !selectedURLs.isEmpty else {
            return nil
        }

        let menu = NSMenu(title: "RustyRAR")
        let rootItem = NSMenuItem(title: "RustyRAR", action: nil, keyEquivalent: "")
        rootItem.image = menuIcon

        let submenu = NSMenu(title: "RustyRAR")
        let archives = selectedURLs.filter { Self.isArchive($0) }
        let allArchives = archives.count == selectedURLs.count

        if allArchives {
            if selectedURLs.count == 1 {
                submenu.addItem(makeItem(
                    title: "Open with RustyRAR",
                    action: #selector(openWithRustyRAR(_:))
                ))
                submenu.addItem(.separator())
            }

            submenu.addItem(makeItem(
                title: "Extract Here",
                action: #selector(extractHere(_:))
            ))
            submenu.addItem(makeItem(
                title: "Extract to Folder",
                action: #selector(extractToFolder(_:))
            ))
            submenu.addItem(makeItem(
                title: "Smart Extract",
                action: #selector(smartExtract(_:))
            ))
            submenu.addItem(.separator())
            submenu.addItem(makeItem(
                title: "Add to Archive…",
                action: #selector(addToArchive(_:))
            ))
        } else {
            submenu.addItem(makeItem(
                title: "Add to Archive…",
                action: #selector(addToArchive(_:))
            ))
            submenu.addItem(makeItem(
                title: "Compress to ZIP",
                action: #selector(compressToZip(_:))
            ))
        }

        rootItem.submenu = submenu
        menu.addItem(rootItem)
        return menu
    }

    // MARK: - Actions

    @objc private func openWithRustyRAR(_ sender: AnyObject?) {
        guard let url = FIFinderSyncController.default().selectedItemURLs()?.first else { return }
        launchHostApp(arguments: [url.path])
    }

    @objc private func extractHere(_ sender: AnyObject?) {
        let urls = FIFinderSyncController.default().selectedItemURLs() ?? []
        for url in urls where Self.isArchive(url) {
            launchHostApp(arguments: ["extract", "--here", url.path])
        }
    }

    @objc private func extractToFolder(_ sender: AnyObject?) {
        let urls = FIFinderSyncController.default().selectedItemURLs() ?? []
        for url in urls where Self.isArchive(url) {
            launchHostApp(arguments: ["extract", "--to-folder", url.path])
        }
    }

    @objc private func smartExtract(_ sender: AnyObject?) {
        let urls = FIFinderSyncController.default().selectedItemURLs() ?? []
        for url in urls where Self.isArchive(url) {
            launchHostApp(arguments: ["extract", "--smart", url.path])
        }
    }

    @objc private func addToArchive(_ sender: AnyObject?) {
        let urls = FIFinderSyncController.default().selectedItemURLs() ?? []
        guard !urls.isEmpty else { return }
        var args = ["add"]
        args.append(contentsOf: urls.map(\.path))
        launchHostApp(arguments: args)
    }

    @objc private func compressToZip(_ sender: AnyObject?) {
        let urls = FIFinderSyncController.default().selectedItemURLs() ?? []
        guard !urls.isEmpty else { return }
        var args = ["create", "--auto-out", "zip"]
        args.append(contentsOf: urls.map(\.path))
        launchHostApp(arguments: args)
    }

    // MARK: - Helpers

    private func makeItem(title: String, action: Selector) -> NSMenuItem {
        let item = NSMenuItem(title: title, action: action, keyEquivalent: "")
        item.target = self
        item.image = menuIcon
        return item
    }

    private func launchHostApp(arguments: [String]) {
        guard let appURL = hostAppURL() else {
            NSLog("RustyRARFinderSync: could not locate host RustyRAR.app bundle")
            return
        }
        let config = NSWorkspace.OpenConfiguration()
        config.arguments = arguments
        config.createsNewApplicationInstance = true
        config.activates = true

        NSWorkspace.shared.openApplication(at: appURL, configuration: config) { _, error in
            if let error {
                NSLog("RustyRARFinderSync: failed to launch host app: \(error.localizedDescription)")
            }
        }
    }

    private func hostAppURL() -> URL? {
        let extensionURL = Bundle(for: FinderSync.self).bundleURL
        let appURL = extensionURL
            .deletingLastPathComponent() // PlugIns
            .deletingLastPathComponent() // Contents
            .deletingLastPathComponent() // RustyRAR.app
        guard appURL.pathExtension == "app" else { return nil }
        return appURL
    }

    private static func isArchive(_ url: URL) -> Bool {
        let lower = url.lastPathComponent.lowercased()
        if compoundArchiveSuffixes.contains(where: { lower.hasSuffix($0) }) {
            return true
        }
        let ext = url.pathExtension.lowercased()
        return archiveExtensions.contains(ext)
    }
}
