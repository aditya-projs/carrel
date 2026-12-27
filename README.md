<p align="center"><img src="docs/icon.png" width="128" alt="Carrel icon"></p>

<h1 align="center">Carrel</h1>

<p align="center"><em>A quiet desk for your books.</em><br>Your PDFs stand on a shelf and open like real books, on macOS, Windows and Linux.</p>

<p align="center">
  <a href="https://github.com/aditya-projs/carrel/releases/latest/download/Carrel.dmg"><img src="https://img.shields.io/badge/Download_for-Mac-7a2e24?style=for-the-badge" alt="Download for Mac" height="36"></a>
  <a href="https://github.com/aditya-projs/carrel/releases/latest/download/Carrel.msi"><img src="https://img.shields.io/badge/Download_for-Windows-2b5797?style=for-the-badge" alt="Download for Windows" height="36"></a>
  <a href="https://github.com/aditya-projs/carrel/releases/latest/download/carrel.AppImage"><img src="https://img.shields.io/badge/Download_for-Linux-b4571f?style=for-the-badge" alt="Download for Linux" height="36"></a>
</p>

<p align="center"><sub><a href="https://github.com/aditya-projs/carrel/releases/latest/download/carrel.deb">.deb for Debian and Ubuntu</a> · <a href="../../releases/latest">all files</a> · <a href="#-install">how to install</a></sub></p>

<p align="center">
  <a href="#-whats-on-the-desk">Features</a> ·
  <a href="#-a-closer-look">Screenshots</a> ·
  <a href="#-privacy">Privacy</a> ·
  <a href="#-install">Install</a> ·
  <a href="#-keyboard">Keyboard</a>
</p>

<p align="center"><img src="docs/hero.webp" alt="A desk with an open book, a pen and a row of cloth-bound classics"></p>

## 📖 Turn a page

<p align="center"><img src="docs/turn.webp" alt="Sticky notes, highlighting, underlining and turning pages under a banker's lamp, then by fireplace and candle"></p>

## 🖼 A closer look

<p align="center"><img src="docs/gallery.png" alt="Reading, candlelight, choosing a lamp, the welcome screen, finding details and a custom cover"></p>

```text
                        .---.       .---.
             )          |~~~|   _   |   |  __
            (_)     .---|   |--|=|__|   |_|--|
            | |     |===|   |  | |==|   | |  |\
            | |     |   |   |  | |  |   | |  | \
          __|_|__   |===|~~~|__|=|__|~~~|_|__|  \
         (_______)  '---^---'--^-^--^---^-^--'---'
        ══════════════════════════════════════════════
```

## ✦ What's on the desk

**📚 Your library**
- A 3D shelf of bound books, made from your PDFs, EPUBs and text files
- Add single books or whole folders, grouped onto shelves
- A built-in catalogue of free books (needs the internet)
- Give any book your own cover (JPG, PNG or WebP), and slide it or show all of it
- **Find details**: pick a match from Open Library and take its title, author, year or cover, with undo

**📖 Reading**
- Pages that turn like paper, with a choice of paper type and weight
- Candle, oil lamp, desk lamp, fireplace, sunny window or rain
- Light, dark and coloured walls
- Search, bookmarks, zoom and a reading glass

**✏️ Studying**
- Pen, pencil, highlighter and eraser, right on the page
- Sticky notes you can place, drag and throw away
- Reading statistics

**🕯️ Small touches**
- Your last book waits pulled out of the shelf, ready to continue
- Finished books get a gold mark on the spine
- Neglected books gather a little dust

## 🔒 Privacy

Your books, notes and marks stay on your computer. There is no account.

Carrel goes online only for two things: the **catalogue** of free books, and **Find details**, which runs when you press it and sends just the book's ISBN, or its title and author, to [Open Library](https://openlibrary.org).

## ⬇ Download

| System | File | Needs |
|---|---|---|
| macOS | [`Carrel.dmg`](https://github.com/aditya-projs/carrel/releases/latest/download/Carrel.dmg) | Apple Silicon (M1 or newer). Liquid Glass needs macOS 26 or later |
| Windows | [`Carrel.msi`](https://github.com/aditya-projs/carrel/releases/latest/download/Carrel.msi) | 64-bit Windows 10 or 11 |
| Linux | [`carrel.AppImage`](https://github.com/aditya-projs/carrel/releases/latest/download/carrel.AppImage) or [`carrel.deb`](https://github.com/aditya-projs/carrel/releases/latest/download/carrel.deb) | x86-64, Ubuntu 24.04 or newer, or similar. 22.04 installs, but opening a book was very slow in testing |

The Mac version uses Apple's Liquid Glass. Windows and Linux use a frosted glass look instead.

<p align="center"><img src="docs/platforms.png" alt="Carrel on Windows and Linux"></p>

## 🔧 Install

The app is not signed with a paid developer certificate, so your system may warn you the first time.

**macOS**
1. Open `Carrel.dmg` and drag Carrel into Applications.
2. Open Carrel. When macOS blocks it, go to **System Settings → Privacy & Security** and click **Open Anyway**.

**Windows**
1. Run `Carrel.msi`.
2. If SmartScreen appears, click **More info → Run anyway**.

**Linux**

```sh
# Debian or Ubuntu
sudo apt install ./carrel.deb

# Or, on any recent distribution
chmod +x carrel.AppImage
./carrel.AppImage
```

## ⌨ Keyboard

<details>
<summary><b>Show all shortcuts</b></summary>

On Windows and Linux, use `Ctrl` where the table says `⌘`.

| Key | Action |
|---|---|
| `←` `→` | Turn the page, or move along the shelf |
| `Enter` / `Esc` | Open / close |
| `H` `P` `G` `E` | Highlighter, pen, pencil, eraser |
| `⌘ F` | Search |
| `⌘ Z` | Undo (add `Shift` to redo) |
| `⌘ ,` | Settings (macOS only) |
| `B` | Bookmark |
| `R` | Back to where you were |
| `+` `−` `0` | Zoom |
| `M` | Reading glass |
| `L` | Light and room |
| `D` | About the book |
| `⌘ O` | Add books |

</details>

## 🛠 Building

The app lives in `web/`. With Node 22 and Rust installed, run `./build.sh` to build it for the system you are on.

---

<p align="center"><sub>Built from the <a href="https://proclus381.github.io/folio/">Folio</a> website (<a href="https://github.com/proclus381/folio">source</a>) © 2026 proclus381, and modified.<br><a href="LICENSE">GNU GPL v3</a> · <a href="web/COPYRIGHT">third-party notices</a></sub></p>
