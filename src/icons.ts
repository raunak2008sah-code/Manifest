const symbols = {
  more: '<path d="M3 7h7m4 0h7M3 17h2m4 0h12"/><circle cx="12" cy="7" r="2"/><circle cx="7" cy="17" r="2"/>',
  undo: '<path d="M4 10h10a6 6 0 0 1 0 12H9M4 10l6-6M4 10l6 6"/>',
  redo: '<path d="M20 10H10a6 6 0 0 0 0 12h5m5-12-6-6m6 6-6 6"/>',
  copy: '<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M15 5V3H3v12h2"/>',
  pin: '<path d="M6 3h12l-2 3v5l3 3H5l3-3V6zM12 14v8"/>',
  group:
    '<rect x="3" y="3" width="12" height="12" rx="1"/><rect x="9" y="9" width="12" height="12" rx="1"/>',
  layers: '<path d="M8 4h13M8 12h13M8 20h13M3 4h.2M3 12h.2M3 20h.2"/>',
  letter:
    '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="m3 6 9 7 9-7M3 18l6-7m12 7-6-7"/>',
  draw: '<path d="m12 13 7-10q3-2 2 2l-7 10M3 21c4-2 1-7 6-8 4-1 7 4 3 7-2 2-6 1-9 1Z"/>',
  widget: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 10h18M11 10v11M7 6h.01"/>',
  decor: '<path d="M10 3q1 8 8 9-7 1-8 9-1-8-8-9 7-1 8-9ZM19 2v6m-3-3h6M19 16v5m-2.5-2.5h5"/>',
  boards: '<path d="m3 17 9 4 9-4M3 12l9 4 9-4M2 7l10-4 10 4-10 4z"/>',
  back: '<path d="M20 12H4l7-7M4 12l7 7"/>',
  next: '<path d="m9 6 6 6-6 6"/>',
  plus: '<path d="M4 12h16M12 4v16"/>',
  speaker: '<path d="M3 9h4l5-5v16l-5-5H3zM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  mute: '<path d="M3 9h4l5-5v16l-5-5H3zM16 9l6 6m0-6-6 6"/>',
  export: '<path d="M12 3v12m-5-5 5 5 5-5M3 15v5h18v-5"/>',
  size: '<path d="M4 10V4h6m4 16h6v-6M4 4l6 6m4 4 6 6M4 14v6h6m4-16h6v6"/>',
  lock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  unlock: '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0"/>',
  flip: '<path d="M12 3v18M9 5l-7 13h7zm6 0 7 13h-7z"/>',
  center: '<circle cx="12" cy="12" r="7"/><path d="M12 2v6m0 8v6M2 12h6m8 0h6"/>',
  preview:
    '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  alignCenter: '<path d="M3 5h18M6 10h12M3 15h18M7 20h10"/>',
  alignRight: '<path d="M3 5h18M9 10h12M3 15h18M11 20h10"/>',
  spacing: '<path d="M5 4v16M2 7l3-3 3 3m-6 10 3 3 3-3M11 5h10M11 12h10M11 19h10"/>',
  paste:
    '<path d="M8 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M8 3h8v4H8zm0 9h8m-8 4h5"/>',
  photo:
    '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8" cy="9" r="1.4"/><path d="m4 17 4-4 3 3 5-6 5 6"/>',
  polaroid:
    '<g transform="rotate(-9 12 12)"><rect x="4" y="2.5" width="16" height="19" rx="1.4"/><path d="M7 5.5h10v10H7z"/></g>',
  note: '<path d="M19.8 14.4V5a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h7.5zm-6.3 6.4V16a1.6 1.6 0 0 1 1.6-1.6h4.7M8 8h8M8 12h4"/>',
  text: '<path d="M4 8V4h16v4M12 4v16M8.5 20h7"/>',
  rotate: '<path d="M4 10a8 8 0 1 1 2 8M4 4v6h6"/>',
  resize: '<path d="M6 17 17 6M11 18l7-7"/>',
  edit: '<path d="m4 16 12-12a2.8 2.8 0 1 1 4 4L8 20l-5 1zM14 6l4 4"/>',
  replace: '<path d="M4 9V6h12l-3-3m7 12v3H8l3 3M4 6h13l-3 3M20 18H7l3-3"/>',
  crop: '<path d="M6 2v14a2 2 0 0 0 2 2h14M2 6h14a2 2 0 0 1 2 2v14"/>',
  delete:
    '<path d="M3 6h18M9 6V3h6v3m-10 0 1.3 14a1 1 0 0 0 1 1h9.4a1 1 0 0 0 1-1L19 6M10 10v7m4-7v7"/>',
  level: '<rect x="4" y="6" width="16" height="12" rx="1.4"/><path d="M2 21h20"/>',
  done: '<path d="m4 12 5 5L20 6"/>',
  cancel: '<path d="m6 6 12 12M6 18 18 6"/>',
  align: '<path d="M3 5h18M3 10h12M3 15h18M3 20h10"/>',
}
export type Icon = keyof typeof symbols
export const icon = (name: Icon) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true">${symbols[name]}</svg>`
