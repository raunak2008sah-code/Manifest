# The Fabric Board

[Open the live board](https://raunak2008sah-code.github.io/Manifest/). Press the small brass button in the upper right to switch on the light.

[Download The Fabric Board.html](https://github.com/raunak2008sah-code/Manifest/raw/refs/heads/main/The%20Fabric%20Board.html) and open the saved file in Chrome. The fonts, cloth, paper, metal textures and scripts are embedded. No installer, network access or account is needed. The light starts off every time.

The website and the downloaded file have separate boards. Return to the same address or file in the same browser profile to see your saved items.

## Working with the board

- Press the small brass power button in the upper right. Use the plus on the left to add a **Photo**, **Polaroid**, **Note**, or **Text**.
- Select a piece to bring it forward. Drag it into place. Drag the circular handle to rotate, or the diagonal handle to resize. The level icon straightens it.
- Double-click or double-tap to edit writing. On an instant photo you can also select the caption area. Click away to finish, or press Escape to cancel.
- Select a picture and choose the crop icon. Adjust the zoom, then drag the image within its frame. The checkmark accepts the crop. The two opposing arrows replace the original without moving the piece.
- Select a piece and choose the bin, then confirm removal. The image file on your computer is untouched.

## Keyboard

Tab focuses the light, add menu, pieces, handles and contextual controls. Enter or Space activates a control. On a piece, Enter edits its writing or opens photo cropping. Arrow keys move a piece. With a handle focused, they resize or rotate it. Hold Shift for larger steps. Use Ctrl+Enter or Command+Enter to finish writing. Escape cancels an unfinished interaction. Delete opens a confirmation.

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
```

The first command runs migration, transaction, conflict, media cleanup and motion tests. The latter two require Chrome and a running local site. They use disposable browser profiles. Set `BOARD_URL` to test a different address or an absolute file URL for the self-contained build. The browser journey covers upload, crop, replacement, captions, writing, transformations, persistence after a full restart, deletion and emulated phone touch. The additional checks exercise the press and release, audio, 125 items, keyboard cancellation, cross-tab updates, reduced motion, edge recovery and unsupported image cleanup.

The tests do not establish compatibility with every mobile browser or guarantee long-term retention by a particular browser.
