const symbols = {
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
  smaller: '<path d="M2 18 7 6l5 12M4 14h6M15 12h6"/>',
  larger: '<path d="M2 19 8 5l6 14M4 15h8M16 12h6m-3-3v6"/>',
  align: '<path d="M3 5h18M3 10h12M3 15h18M3 20h10"/>',
  color: '<circle cx="12" cy="12" r="7" fill="currentColor"/>',
}
export type Icon = keyof typeof symbols
export const icon = (name: Icon) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true">${symbols[name]}</svg>`
