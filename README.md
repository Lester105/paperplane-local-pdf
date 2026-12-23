<h1 align="center">✈️ Paperplane — Local PDF Studio</h1>

<p align="center">
  <a href="https://vitejs.dev/"><img src="https://img.shields.io/badge/Vite-Build%20Tool-646CFF?logo=vite&logoColor=white" alt="Vite"></a>
  <a href="https://www.typescriptlang.org/"><img src="https://img.shields.io/badge/TypeScript-5.x-3178C6?logo=typescript&logoColor=white" alt="TypeScript"></a>
  <a href="https://mozilla.github.io/pdf.js/"><img src="https://img.shields.io/badge/PDF.js-Rendering-FF6B6B" alt="PDF.js"></a>
  <a href="https://pdf-lib.js.org/"><img src="https://img.shields.io/badge/pdf--lib-Manipulation-red" alt="pdf-lib"></a>
  <a href="https://pages.github.com/"><img src="https://img.shields.io/badge/GitHub%20Pages-Deployed-222222?logo=github&logoColor=white" alt="GitHub Pages"></a>
  <img src="https://img.shields.io/badge/status-active-brightgreen" alt="Status">
</p>

<p align="center">
  A fast, privacy-focused, <b>100% local-only</b> PDF editor running entirely in the browser. Zero server uploads, zero telemetry, and zero third-party cloud dependencies. Your documents never leave your device.
</p>

---

## 📌 Key Features

- 🔒 **100% Client-Side Privacy** – No accounts, tracking, or cloud storage. Files are processed entirely in browser memory.
- 📑 **Multi-Document Tabs (Up to 5 Open Files)** – Open, edit, and seamlessly switch between up to 5 concurrent PDF documents directly from the document tab bar.
- 🔍 **Native Document Text Selection & Copying** – Click and drag directly across document content to select, highlight, and copy (`Ctrl+C`) original PDF text with full font geometry precision.
- 💾 **IndexedDB Session Draft Persistence** – Edits, page modifications, and annotations across all open tabs are automatically cached in local IndexedDB so work is safely preserved across page refreshes.
- 🛡️ **Safe Native Save & Dialog Handling** – Uses the File System Access API (`showSaveFilePicker`) with graceful `AbortError` cancellation detection, ensuring documents are never discarded if the OS Save dialog is cancelled.
- 📄 **Page Management & Merging** – Reorder, rotate in 90° increments, duplicate, and delete pages. Seamlessly merge additional PDF files into the working document.
- ✏️ **Text Overlays & Inline Typography** – Add, edit, and move text overlays with standard PDF fonts (Helvetica, Times New Roman, Courier), custom font sizes, bold/italic styles, and a full color palette.
- 🖍️ **Highlights & Freehand Pen** – Draw smooth vector ink with Ramer-Douglas-Peucker (RDP) curve simplification, adjustable stroke thickness/opacity, and highlight boxes with 8-handle resizing.
- 🖼️ **Picture / Stamp Annotations** – Place image overlays with front and back (watermark) layering, aspect ratio constraints, crop handles, and automatic memory downscaling.
- 🔒 **Fix Frame (Locking)** – Lock text, highlight, and image frames to protect them against accidental movement while keeping them easily selectable.
- ⚡ **Precision Navigation & Virtualization** – Smooth Ctrl+scroll zoom, thumbnail navigation, and `IntersectionObserver` viewport virtualization for fast rendering of large documents.
- ↩️ **Canvas-Focused Undo / Redo & Shortcuts** – Clean state snapshot history (`Ctrl+Z` / `Ctrl+Y`) tracking canvas markup, placements, drawings, and page edits without inspector slider pollution, plus arrow-key nudging (1px fine / 10px Shift), `Delete`, and `Escape` support.
- 🌓 **Dark Mode Support** – Built-in dark and light theme toggle with persistent styling and dedicated high-contrast brand assets.
- 💾 **Native Vector PDF Export** – Exports crisp vector strokes, typography, and embedded images directly into compliant PDF files.

---

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| **Frontend Framework** | React 18 & TypeScript |
| **PDF Rendering** | PDF.js (bundled offline worker) |
| **PDF Manipulation & Export** | pdf-lib |
| **Local Storage** | IndexedDB (`draft-storage.ts`) |
| **Icons** | Lucide React |
| **Build & Bundling** | Vite (with custom manual chunk splitting) |
| **Testing** | Vitest (`npm test`) |
| **Deployment** | GitHub Actions → GitHub Pages |

---

## 🚀 Getting Started

### Prerequisites

Node.js (v18+ recommended).

```bash
# 1. Clone repository
git clone https://github.com/Lester105/paperplane-local-pdf.git
cd paperplane-local-pdf

# 2. Install dependencies
npm install

# 3. Start development server
npm run dev
```

Open the printed localhost URL (e.g. `http://127.0.0.1:5173` or `http://127.0.0.1:5174`).

### Production Build & Test

```bash
# Run unit and integration test suites
npm run test

# Build static production bundle
npm run build

# Preview production build locally
npm run preview
```

---

## 📁 Project Structure

```text
├── .github/workflows/       # GitHub Actions CI/CD for Pages deployment
├── public/                  # Static assets & brand icons (light & dark headers)
├── src/
│   ├── lib/
│   │   ├── annotations.ts   # Geometry, bounds, drag, crop & RDP curve simplification
│   │   ├── annotations.test.ts
│   │   ├── draft-storage.ts # Multi-document IndexedDB caching and session restoration
│   │   ├── draft-storage.test.ts
│   │   ├── pdf.ts           # PDF loading, viewport transformation & export
│   │   ├── pdf.test.ts
│   │   ├── page-visibility.test.ts
│   │   └── workflow-sequence.test.ts
│   ├── App.tsx              # Main UI, tabs, dialogs, state & canvas renderer
│   ├── types.ts             # Core TypeScript interfaces
│   ├── styles.css           # UI styling & dark/light theme variables
│   └── main.tsx             # React DOM entry point
├── vite.config.ts           # Vite build & chunk configuration
└── package.json             # Scripts & dependencies
```

---

## 🔒 Privacy & Operational Model

- **No Remote Calls:** All rendering, annotation blending, and PDF generation happen in-memory via WebAssembly and JavaScript.
- **Local-Only Draft Cache:** Unsaved drafts are stored in your browser's private IndexedDB database and never transmitted over any network.
- **Non-Destructive Overlays:** Original PDF text and vector streams remain intact; annotations are layered on top upon export.
- **Exporting:** Changes are saved directly to your local file system via standard file picker dialogs.
