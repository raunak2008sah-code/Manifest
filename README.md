# The Fabric Board

[Open the live board](https://raunak2008sah-code.github.io/Manifest/). Press the small brass button in the upper right to switch on the light.

[Download The Fabric Board.html](https://github.com/raunak2008sah-code/Manifest/raw/refs/heads/main/The%20Fabric%20Board.html) and open the saved file in Chrome. The fonts, cloth, paper, metal textures and scripts are embedded. No installer, network access or account is needed. The light starts off every time.

The website and the downloaded file have separate boards. Return to the same address or file in the same browser profile to see your saved items.

## Working with the board

- Press the small brass power button in the upper right. Use the plus on the left to add a **Photo**, **Polaroid**, **Note**, or **Text**.
- Paste directly with **Ctrl+V** or **Cmd+V**. The first paste turns on the light. On touchscreens, hold an empty spot on the fabric and tap **Paste**. Your browser may ask for clipboard access. Inside an editor, paste inserts text at the cursor.
- Pasted text becomes a note. Line breaks, indentation and basic bold, italic and underline marks are preserved when the clipboard supplies them. Double-click to edit or scroll long notes in their editor.
- Select **Text** or a **Note** to choose a font, size, ink, bold, italic, alignment and line spacing. Tap the underlined **A** to choose a swatch, enter a hex code or open the multicolored picker. Each piece remembers its own settings.
- Text has a transparent background and keeps the exact ink you choose. Notes also have a paper color control and adjust low-contrast ink for readability. The original handwriting is Caveat. Georgia uses the system font with a local serif fallback.
- Pasted image data becomes a photograph. If a caption arrives with the image, it appears in the full-size preview. Double-click a photograph or select the eye icon to preview. Click an oversized image to view it at actual size. The board keeps the original image bytes provided by the browser and only uses temporary thumbnails for large photos.
- Select a piece to bring it forward. Drag it into place. Drag the circular handle to rotate, or the diagonal handle to resize. The level icon straightens it.
- Double-click or double-tap to edit writing. On an instant photo you can also select the caption area. Click away to finish, or press Escape to cancel.
- Select a picture and choose the crop icon. Adjust the zoom, then drag the image within its frame. The checkmark accepts the crop. The two opposing arrows replace the original without moving the piece.
- Select a piece and choose the bin, then confirm removal. The image file on your computer is untouched.

## Keyboard

Tab focuses the light, add menu, pieces, handles and contextual controls. Enter or Space activates a control. On a piece, Enter edits its writing or opens the photo preview. Arrow keys move a piece. With a handle focused, they resize or rotate it. Hold Shift for larger steps. Use Ctrl+Enter or Command+Enter to finish writing. Escape closes a palette or preview, or cancels an unfinished interaction. Delete opens a confirmation.

## Where your board lives

IndexedDB holds each item's normalized center, dimensions, stacking order, typography, presentation and crop settings. A separate object store contains original binary image data. Replacements and removals update images and records in the same transaction. Writing is debounced during typing and committed on blur. Completed gestures save the final coordinates once. A conflicting edit from another tab keeps the already committed version and displays a notice.

Reopen the same file in the same browser profile on the same machine. The local file and a hosted preview have separate storage. Other people using that profile can see the board. The HTML file contains the application only. Copying it does not copy your board. Clearing browser data, using a temporary profile, or browser storage eviction can remove the board. Keep original photographs separately. No cloud copy is made.

## Development

Use a recent Node.js release compatible with Vite 7 and npm. The static website uses TypeScript, CSS, Pointer Events, IndexedDB, a damped spring solver and the Web Audio API. The runtime has no third-party code dependencies. All fonts are distributed with their SIL Open Font License notices in both builds.

```sh
npm ci
npm run dev
```

Development runs at `http://127.0.0.1:4187/`. Stop it before running the production server on that port.

Edit `src/index.html` and the files under `src/` during development. The build generates both `index.html` and `The Fabric Board.html` at the repository root. Commit those two files with source changes. GitHub Pages publishes the root of `main` directly, with all scripts, styles and assets embedded.

```sh
npm run build
npm start
```

The regular static site is in `dist/`. The same build also writes `dist/The Fabric Board.html` for direct desktop use. The optional read-only static server binds to loopback. It receives no board data. Set `PORT` for a different local port. Use a consistent address to keep the same IndexedDB origin.

The texture files are included in `public/`. The optional `tools/materials.py` script regenerates the three seeded textures using NumPy and Pillow. Python is unnecessary for the site or its normal build.

## Verification

```sh
npm test
npm run test:browser
npm run test:checks
npm run test:paste
npm run test:notes
npm run test:text
```

The first command tests storage, motion, clipboard parsing, sizing and ink contrast. The remaining commands run Chrome in disposable profiles. By default they use the local site. Set `BOARD_URL` to test another address or the absolute file URL of a self-contained build. Tests cover editing, image operations, restart, deletion, keyboard and emulated touch, 125 items, cross-tab updates and reduced motion. Clipboard tests dispatch browser paste events with controlled image and text payloads and simulate mobile clipboard permissions. Note tests check the palettes, fonts, alignment, spacing, formatting and saved appearance.

The tests do not establish compatibility with every mobile browser or guarantee long-term retention by a particular browser.
