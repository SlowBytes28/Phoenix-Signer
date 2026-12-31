# Phoenix Signer

<img src="assets/icon.png" width="128" alt="Phoenix Signer icon">

An independent macOS utility to check and, when necessary, locally re-sign an authorized Phoenix application installation. It is not affiliated with Discord.

## Installation

Download [Phoenix Signer.zip](releases/Phoenix_Signer.zip) from the repository, or visit [Releases](https://github.com/SlowBytes28/Phoenix-Signer/releases), extract it, and move `Phoenix Signer.app` to Applications. Requires macOS Ventura (13) or later. Tested on Intel macOS Ventura; Apple Silicon compatibility is intended but has not been physically verified.

### Animated installation guide (Spanish)

An illustrated walkthrough; Intel tested, Apple Silicon not verified.

![Illustrated guide in Spanish: extract Phoenix Signer, move to Applications, select an authorized installation, sign locally if needed, test and confirm or restore. Intel verified; Apple Silicon unverified.](assets/phoenix-signer-instalacion.gif)

## Usage

1. Open Phoenix Signer and choose the installation to check.
2. If the signature is already valid, no changes are made.
3. If local signing is required, Phoenix Signer closes only the selected installation, makes a temporary backup, and checks the new local signature.
4. Choose **Open to test**; confirm that the application works or restore the previous state.
5. A successful confirmation removes the temporary backup; postponing keeps it available.

Automatic macOS language detection and manual language switching without restarting: Spanish, English, Portuguese, Italian, French, Simplified Chinese, Russian, German, Japanese and Korean.

Local ad hoc signing is not a publisher signature or notarization. Use only with software you are authorized to modify. Phoenix Signer does not download or modify application access controls, disable Gatekeeper, reset expiration, or grant account access.

## Source

The app is a self-contained native macOS app bundle. The JavaScript for Automation interface, localization JSON, and shell scripts are in `Phoenix Signer.app/Contents/Resources`. The script entry point is in `Contents/MacOS`. The release ZIP contains only the app bundle.

![Interface concept](assets/preview.png)

The illustration is a design mockup; native macOS controls may differ. Discord is a trademark of its respective owner.

## License

The original project source code and documentation are available under the [MIT License](LICENSE). Third-party names, logos, and trademarks, including the Discord mark in the artwork, are not licensed by this project. Phoenix Signer is independent and is not endorsed by Discord.
