
### Windows 11 app extension (local testing only)

After installing the x64 desktop build, run `./scripts/build-local-shell-package.ps1`
with the Windows SDK installed. Add `-Register` in elevated PowerShell to register
the unsigned test MSIX against the installed binaries. This adds the two-level RustyRAR menu for supported archives. Its visibility is controlled
in Windows Settings under Personalization > Context menu > App extensions.
The regular NSIS installer does not deploy the unsigned package. For distribution,
replace the test publisher including its unsigned OID and sign the package.
Before moving or removing the installed binaries, unregister the local extension
with `Get-AppxPackage RustyRAR.ShellExtension | Remove-AppxPackage`.

For an opt-in local installer, stage the release binaries, build the MSIX as
above, then run `makensis /DLOCAL_SHELL scripts\installer.nsi`. Selecting
Windows Explorer Context Menu requests UAC for the unsigned extension on
Windows 11. The classic menu remains available if registration is declined.
The submenu contains Open, Extract To, Extract to the named folder and Extract Here.
