#!/bin/sh
# Install RustyRAR context-menu integration for Dolphin (KDE) and Nautilus (GNOME).
# Run as the normal user (no sudo). Requires rustyrar-desktop on PATH.
set -eu

PREFIX="${HOME}/.local"
KIO_DIR="${PREFIX}/share/kio/servicemenus"
NAUTILUS_DIR="${PREFIX}/share/nautilus-python/extensions"
BIN_DIR="${PREFIX}/bin"

mkdir -p "$KIO_DIR" "$NAUTILUS_DIR" "$BIN_DIR"

# Install helper.
cp "$(dirname "$0")/rustyrar-context.sh" "$BIN_DIR/rustyrar-context"
chmod +x "$BIN_DIR/rustyrar-context"

# --- Dolphin servicemenus ---
# One .desktop per action group. Files must be executable or Dolphin refuses them.
cat > "$KIO_DIR/rustyrar-archive.desktop" <<'DESKTOP'
[Desktop Entry]
Type=Service
ServiceTypes=KonqPopupMenu/Plugin
MimeType=application/zip;application/vnd.rar;application/x-7z-compressed;application/x-tar;application/gzip;application/x-compressed-tar;application/zstd;application/x-zstd-compressed-tar;
Actions=open;extractHere;extractToFolder;test;
X-KDE-Submenu=RustyRAR
X-KDE-Priority=TopLevel

[Desktop Action open]
Name=Open with RustyRAR
Icon=rustyrar
Exec=rustyrar-desktop %f

[Desktop Action extractHere]
Name=Extract Here
Icon=extract-archive
Exec=rustyrar-context extract-here %F

[Desktop Action extractToFolder]
Name=Extract to folder
Icon=folder-extract
Exec=rustyrar-context extract-to-folder %F

[Desktop Action test]
Name=Test Archive
Icon=dialog-ok
Exec=rustyrar-context test %F
DESKTOP
chmod +x "$KIO_DIR/rustyrar-archive.desktop"

cat > "$KIO_DIR/rustyrar-items.desktop" <<'DESKTOP'
[Desktop Entry]
Type=Service
ServiceTypes=KonqPopupMenu/Plugin
MimeType=all/all;
Actions=compressZip;compress7z;compressRar;add;
X-KDE-Submenu=RustyRAR
X-KDE-Priority=TopLevel

[Desktop Action compressZip]
Name=Compress to ZIP
Icon=archive-insert
Exec=rustyrar-context compress-zip %F

[Desktop Action compress7z]
Name=Compress to 7Z
Icon=archive-insert
Exec=rustyrar-context compress-7z %F

[Desktop Action compressRar]
Name=Compress to RAR
Icon=archive-insert
Exec=rustyrar-context compress-rar %F
X-KDE-Conditions=Exec=rustyrar

[Desktop Action add]
Name=Add to archive...
Icon=archive-insert
Exec=rustyrar-context add %F
DESKTOP
chmod +x "$KIO_DIR/rustyrar-items.desktop"

# --- Nautilus (GNOME Files) extension ---
cat > "$NAUTILUS_DIR/rustyrar.py" <<'PY'
import os
import subprocess
from gi.repository import Nautilus, GObject

HELPER = os.path.expanduser("~/.local/bin/rustyrar-context")


def _paths(files):
    return [f.get_location().get_path() for f in files if f.get_location() is not None]


class RustyRarExtension(GObject.GObject, Nautilus.MenuProvider):
    def get_file_items(self, *args):
        files = args[-1]
        paths = _paths(files)
        if not paths:
            return []
        # Only offer archive actions when every selected item is an archive.
        archive_exts = (".zip", ".rar", ".7z", ".tar", ".gz", ".tgz", ".zst", ".001", ".r00")
        all_archives = all(p.lower().endswith(archive_exts) for p in paths)
        items = []
        if all_archives:
            item = Nautilus.MenuItem(
                name="RustyRAR::extract_here",
                label="Extract Here",
                tip="Extract the selected archives here",
            )
            item.connect("activate", lambda _m, ps=paths: subprocess.Popen([HELPER, "extract-here"] + ps))
            items.append(item)

            item = Nautilus.MenuItem(
                name="RustyRAR::extract_to_folder",
                label="Extract to folder",
                tip="Extract each archive into its own folder",
            )
            item.connect("activate", lambda _m, ps=paths: subprocess.Popen([HELPER, "extract-to-folder"] + ps))
            items.append(item)

            item = Nautilus.MenuItem(
                name="RustyRAR::test",
                label="Test Archive",
                tip="Verify archive integrity",
            )
            item.connect("activate", lambda _m, ps=paths: subprocess.Popen([HELPER, "test"] + ps))
            items.append(item)
        else:
            for label, action in (("Compress to ZIP", "compress-zip"),
                                 ("Compress to 7Z", "compress-7z"),
                                 ("Add to archive...", "add")):
                item = Nautilus.MenuItem(
                    name="RustyRAR::" + action,
                    label=label,
                    tip=label,
                )
                item.connect("activate", lambda _m, a=action, ps=paths: subprocess.Popen([HELPER, a] + ps))
                items.append(item)
        return items
PY

echo "Installed. Restart Dolphin/Nautilus to pick up the new menus."
