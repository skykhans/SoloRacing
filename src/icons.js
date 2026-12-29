const icons = {
  car:'<path d="M3 11 5.7 5h12.6l2.7 6v7H3zM3 11h18m-15 4h2m8 0h2M5 18v2m14-2v2M2 9h2m16 0h2"/>',
  moon:'<path d="M19 15A9 9 0 0 1 9 4a9 9 0 1 0 10 11Z"/>',
  dusk:'<path d="M2 16h20M5 20h14M6 16a6 6 0 0 1 12 0M12 3v3m-9 2 2 2m16-2-2 2"/>',
  rain:'<path d="M6 14a4 4 0 0 1-.6-8A6 6 0 0 1 17 7a4 4 0 1 1 1 7H6Zm1 3-1 3m6-3-1 3m6-3-1 3"/>',
  volume: '<path d="M3 9h4l5-4v14l-5-4H3zM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  mute: '<path d="M3 9h4l5-4v14l-5-4H3zM16 10l5 5m0-5-5 5"/>',
  expand: '<path d="M4 9V4h5m6 0h5v5m0 6v5h-5M9 20H4v-5"/>',
  shrink: '<path d="M9 4v5H4m16 0h-5V4m0 16v-5h5M4 15h5v5"/>',
  settings: '<circle cx="12" cy="12" r="3.2"/><path d="M10 2h4l.7 2.4 2.1 1.2 2.4-.5 2 3.5-1.7 1.9v3l1.7 1.9-2 3.5-2.4-.5-2.1 1.2L14 22h-4l-.7-2.4-2.1-1.2-2.4.5-2-3.5 1.7-1.9v-3L2.8 8.6l2-3.5 2.4.5 2.1-1.2z"/>',
  pin: '<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.7"/>',
  road: '<path d="M7 4 3 20m14-16 4 16M12 4v2m0 4v3m0 4v3"/>',
  sun: '<circle cx="12" cy="12" r="4.5"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  flag: '<path d="M4 22V3h16v12H4"/><path fill="currentColor" stroke="none" d="M4 3h4v4H4zm8 0h4v4h-4zM8 7h4v4H8zm8 0h4v4h-4zM4 11h4v4H4zm8 0h4v4h-4z"/>',
  fast: '<path stroke-width="2.6" d="m5 6 6 6-6 6m8-12 6 6-6 6"/>',
  gamepad: '<path d="M7 6h10c3 0 4 3 5 10 .4 3-2 4-4 2l-2.5-2.5h-7L6 18c-2 2-4.4 1-4-2C3 9 4 6 7 6ZM6 11h4m-2-2v4m7-1h.1m2.4-2h.1"/>',
  cup: '<path d="M6 3h12v5c0 5-3 8-6 8s-6-3-6-8zM6 5H2q0 7 5 7m11-7h4q0 7-5 7m-5 4v5m-4 0h8"/>',
  repeat: '<path d="M3 11V9a4 4 0 0 1 4-4h13m-3-3 3 3-3 3m4 5v2a4 4 0 0 1-4 4H4m3-3-3 3 3 3"/>',
  levels: '<path stroke-width="3.2" stroke-linecap="butt" d="M4 20v-5m5 5v-9m5 9V7m5 13V3"/>',
  down: '<path d="m6 9 6 6 6-6"/>', timer: '<circle cx="12" cy="14" r="8"/><path d="M10 2h4m-2 4V2m0 12 3-4m3-2 2-2"/>',
  camera: '<path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="4"/>',
  pause: '<path stroke-width="4" d="M8 5v14m8-14v14"/>', close: '<path d="M5 5l14 14M5 19 19 5"/>',
  left: '<path d="m15 5-7 7 7 7"/>', right: '<path d="m9 5 7 7-7 7"/>'
}
export function icon(name) {
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]}</svg>`
}
