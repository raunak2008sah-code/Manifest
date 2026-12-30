# The Fabric Board

Open **The Fabric Board.html** in Chrome. The brass button at the upper right switches on the light. Press **+** on the left to open the tool menu. The app runs offline, including textures, fonts and interaction sounds.

## Boards and pages

Choose **Boards & pages** to change the current board's material. The nine surfaces include linen, enamel whiteboard, chalkboard, walnut or oak, paper, smoked glass, a bound notebook, cork and a drafting mat. The starting instrument follows the material. The paper and notebook have additional texture controls.

- Use **My boards** to create, rename, duplicate, import, switch or delete a board. Choose **Pages** to rename, reorder, duplicate or remove individual pages. The arrows turn pages. On a notebook at fit zoom, drag inward from an empty outer edge to turn the page.
- **Canvas settings** offers window fit, standard page sizes, custom dimensions from 200 to 8192 units per side, patterns, tint, margins and shadows. Enable snapping or collisions with pinned objects here. Zoom and pan live in the same section. Ctrl or Command with the mouse wheel zooms around the pointer. Drag empty space to pan a zoomed board.
- Drag a regular piece to move it. Use the handles to rotate and resize it. Press a brass tack or use **Layers & selection** to pin or unlock a piece. Hold Shift while clicking or use the layer list to select multiple items. Use the group handles to move, scale or rotate them, and the menu to align, distribute, group, reorder, match sizes or duplicate.
- The speaker control beside **Export board** opens mute and separate volume controls. Adjust **Drawing** to hear a short pencil stroke. Audio starts after user interaction and runs entirely offline.

## Creative tools

**Draw** starts with the surface's preferred tool. **Drawing** lets you choose another instrument. Use the strip to change colors, presets and stroke settings. The eraser rubs through part of a stroke, the stroke eraser removes whole marks and the lasso selects strokes for editing. Choose **Done** to store a movable drawing. Double-click to edit it again.

Drawing sounds follow hand speed, stylus pressure, tip width and changes in direction. Hold still or lift the tip to stop the friction. Felt tips can squeak on whiteboard or glass. Reduced motion keeps only the quiet contact sounds.

Choose **Widgets** to add a timer, clock, calendar, goals, checklist, tracker or other card. Set the countdown target with its date, time and time zone. Pause holds the remaining duration. Reset starts a new interval of the original length. Daily goals use local midnight. Reminders are on-board displays with no notifications outside the app.

Use **Stationery** for letters, envelopes and postcards. Press the seal to open a flap. Double-click to edit or read the whole letter. Long messages have a full reader even when only part of the paper is visible on the board. **Design elements** includes stamps, frames, tape and other decorative objects.

## Export and reopen

Open **Export board** and select PNG, JPEG, SVG, PDF or **Editable project**. The preview excludes the surrounding room and tools. Export the page, a selection, a rectangular region, or all pages in order as a PDF. Transparent backgrounds work with PNG and SVG. SVG embeds an HTML layout using foreignObject, intended for modern browsers. PDF contains high-resolution page images. Raster export is limited to 36 megapixels and 12,288 pixels per side.

A **.fabric** project includes editable content on every page of the active board, including images and the contents of sealed letters. Use **Boards & pages → My boards → Import project** to import a separate copy. Treat the file as private. Export a project before moving to another device, browser profile or file location.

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

Use Ctrl or Command with Z to undo, Shift+Z to redo, A to select all unlocked items, D to duplicate, G to group and Shift+G to ungroup. C and V copy and paste board objects in the same tab. Text fields retain their ordinary editing shortcuts. History keeps the latest 60 commands for the current session. Drawing edits have their own undo stack until you choose Done.

Tab focuses the light, add menu, pieces, handles and contextual controls. Enter or Space activates a control. On a piece, Enter edits its writing or opens the photo preview. Arrow keys move a piece. With a handle focused, they resize or rotate it. Hold Shift for larger steps. Use Ctrl+Enter or Command+Enter to finish writing. Escape closes a palette or preview, or cancels an unfinished interaction. Delete opens a confirmation.

## Where your board lives

Local storage holds the board and page list, surface options and audio preferences. IndexedDB holds each item's normalized center, dimensions, stacking order, typography, presentation and crop settings. A separate object store contains original binary image data. Replacements and removals update images and records in the same transaction. Writing is debounced during typing and committed on blur. Completed gestures save the final coordinates once. A conflicting edit from another tab keeps the already committed version and displays a notice.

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

The texture files are included in `public/`. The optional `tools/materials.py` and `tools/surfaces.py` scripts regenerate the seeded textures using NumPy and Pillow. Python is unnecessary for the site or its normal build.

`src/friction.flac` contains original drawing effects generated with OpenAI Sound. Six textures were cut, equalized and crossfaded into seamless strips, followed by six short marker slips. The file is embedded in both builds. The Web Audio engine in `drawing-audio.ts` varies their playback and mixes them with the contact sounds in `sound.ts`.

## Verification

```sh
npm test
npm run test:browser
npm run test:checks
npm run test:paste
npm run test:notes
npm run test:text
npm run test:studio
npm run test:drawing
npm run test:audio
npm run test:library
npm run test:commands
npm run test:mobile
```

The first command tests storage, motion, clipboard parsing, sizing and ink contrast. The remaining commands run Chrome in disposable profiles. By default they use the local site. Set `BOARD_URL` to test another address or the absolute file URL of a self-contained build. Tests cover editing, image operations, restart, deletion, keyboard and emulated touch, 125 items, cross-tab updates and reduced motion. Clipboard tests dispatch browser paste events with controlled image and text payloads and simulate mobile clipboard permissions. Note tests check the palettes, fonts, alignment, spacing, formatting and saved appearance.

The tests do not establish compatibility with every mobile browser or guarantee long-term retention by a particular browser.
