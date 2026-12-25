const svg = (body: string) => `<svg viewBox="0 0 24 24" class="icon" aria-hidden="true">${body}</svg>`;

/** Hand-drawn inline icon set. Colours are baked in so resources are recognisable at a glance. */
export const icons = {
  coins: svg('<ellipse cx="12" cy="13.4" rx="9" ry="8.6" fill="#a86a12"/><circle cx="12" cy="11.4" r="9" fill="#f4b73b"/><circle cx="12" cy="11.4" r="6.4" fill="#ffd66b" stroke="#c98519" stroke-width="1.2"/><path d="M12 7.4l1.2 2.6 2.8.4-2 2 .5 2.8-2.5-1.4-2.5 1.4.5-2.8-2-2 2.8-.4z" fill="#c98519"/>'),
  supplies: svg('<path d="M3 8l9-4 9 4v9l-9 4-9-4z" fill="#9c6231"/><path d="M3 8l9 4 9-4-9-4z" fill="#e2a868"/><path d="M12 12v9l9-4V8z" fill="#7d4a22"/><path d="M7 6.2l9 4v3l2-.9v-3l-9-4z" fill="#f4dcae"/>'),
  diamonds: svg('<path d="M7 4h10l5 6-10 11L2 10z" fill="#3ba7d8"/><path d="M7 4l-5 6h6zM17 4l5 6h-6z" fill="#8fe0f5"/><path d="M8 10h8l-4 11z" fill="#62c9ec"/><path d="M7 4h10l-1 6H8z" fill="#c9f3fd"/>'),
  population: svg('<circle cx="8.4" cy="8" r="3.4" fill="#f0c9a0"/><path d="M2 20c0-5 2.6-7.4 6.4-7.4S14.8 15 14.8 20z" fill="#e0785a"/><circle cx="16.6" cy="9.4" r="2.8" fill="#e2ab7c"/><path d="M12.6 20c.2-4.4 1.6-6.4 4.4-6.4 3 0 4.8 2 5 6.4z" fill="#7fb24a"/>'),
  happy: svg('<circle cx="12" cy="12" r="9.4" fill="#ffd05a"/><circle cx="8.6" cy="10" r="1.4" fill="#5a3b10"/><circle cx="15.4" cy="10" r="1.4" fill="#5a3b10"/><path d="M7 13.6c1 5 9 5 10 0z" fill="#5a3b10"/>'),
  rp: svg('<path d="M9 3h6v2h-1v5l5.4 8.4A1.8 1.8 0 0 1 17.9 21H6.1a1.8 1.8 0 0 1-1.5-2.6L10 10V5H9z" fill="#d7eef0"/><path d="M8.3 14.4h7.4l2.7 4.2c.3.6 0 1.2-.7 1.2H6.3c-.7 0-1-.6-.7-1.2z" fill="#9a6fd0"/><circle cx="11" cy="17" r="1" fill="#e6d6fb"/><circle cx="14" cy="16" r=".8" fill="#e6d6fb"/>'),
  build: svg('<path d="M13.4 9.2l2.4 2.4-9.6 9.6a1.7 1.7 0 0 1-2.4-2.4z" fill="#a4672f"/><path d="M9 6.4C11.4 3 15.6 2.2 18 3.4L16.4 5l3.8 3.8 1.2-1.2 1.2 1.2-4.2 4.2-1.2-1.2 1-1L14.6 7l-2 2z" fill="#d9e2e6"/>'),
  research: svg('<path d="M4 4.6C7 3.4 10 3.8 12 5.6c2-1.8 5-2.2 8-1v14c-3-1.2-6-.8-8 1-2-1.8-5-2.2-8-1z" fill="#f7ead0"/><path d="M12 5.6v14" stroke="#b08a52" stroke-width="1.3"/><path d="M6 8.4c1.400-.4 2.800-.3 4 .4M6 11.400c1.400-.4 2.800-.3 4 .4M14 8.800c1.200-.7 2.600-.8 4-.4M14 11.800c1.200-.7 2.600-.8 4-.4" stroke="#b08a52" stroke-width="1.2" fill="none"/>'),
  map: svg('<path d="M3 6l6-2.4 6 2.4 6-2.400v14.800L15 20.800l-6-2.400-6 2.400z" fill="#f3dfb0"/><path d="M9 3.600v14.800l6 2.400V6z" fill="#dcc07e"/><path d="M5.500 14c2-3 4 1 6-2s3-3 6-3" stroke="#c8402f" stroke-width="1.500" stroke-dasharray="2 1.600" fill="none"/><circle cx="17.800" cy="8.800" r="1.800" fill="#c8402f"/>'),
  shop: svg('<path d="M4 9h16l-1.400 11.400H5.400z" fill="#c8402f"/><path d="M3 9l2-5h14l2 5c0 3-4.500 3-4.500 0 0 3-4.500 3-4.500 0 0 3-4.500 3-4.500 0C7.500 12 3 12 3 9z" fill="#f7ead0"/><path d="M8 14h8v6.400H8z" fill="#f4b73b"/>'),
  harvest: svg('<path d="M4 11h16l-2 9H6z" fill="#b9793b"/><path d="M4 11h16l-.5 2.300h-15z" fill="#e2a868"/><circle cx="8" cy="9" r="3" fill="#f4b73b"/><circle cx="15.600" cy="9" r="3" fill="#f4b73b"/><circle cx="12" cy="6.400" r="3.200" fill="#ffd66b"/>'),
  sword: svg('<path d="M20.500 3.500l-.8 4.700L10 18l-4-4 9.800-9.700z" fill="#dfe7ec"/><path d="M20.500 3.500L8 16l-2-2 9.800-9.700z" fill="#aebbc3"/><path d="M4 13.500l6.500 6.500-1.800 1.500-2.200-2.300-2.300 2.300-1.800-1.800L4.700 17.500 2.500 15z" fill="#c98519"/>'),
  treaty: svg('<path d="M6 3h11a2 2 0 0 1 2 2v12H8V5a2 2 0 0 0-2-2z" fill="#f7ead0"/><path d="M5 17h11v2a2 2 0 0 0 2 2H7a2 2 0 0 1-2-2z" fill="#dcc07e"/><path d="M10 8h6M10 11h6" stroke="#a88250" stroke-width="1.300"/><circle cx="15.500" cy="15.200" r="2.400" fill="#c8402f"/>'),
  land: svg('<path d="M2 14l10-5 10 5-10 6z" fill="#7fb24a"/><path d="M2 14v2.500l10 6v-2.500zM22 14v2.500l-10 6v-2.500z" fill="#8b5c36"/><path d="M12 2v9M8 6h8" stroke="#fff" stroke-width="2.600" stroke-linecap="round"/>'),
  warn: svg('<path d="M12 2.500L23 21H1z" fill="#d2503f"/><path d="M12 9v6" stroke="#fff" stroke-width="2.600" stroke-linecap="round"/><circle cx="12" cy="18.200" r="1.500" fill="#fff"/>'),
  noroad: svg('<path d="M9 2h6l4 20H5z" fill="#6f747b"/><path d="M12 4v3M12 17v3" stroke="#fff" stroke-width="1.800"/><path d="M6.500 7.500l11 9M17.500 7.500l-11 9" stroke="#ff5a45" stroke-width="3.200" stroke-linecap="round"/>'),
  clock: svg('<circle cx="12" cy="12" r="9" fill="#eef3ea"/><path d="M12 6.500V12l4 2.400" stroke="#17363f" stroke-width="2.200" stroke-linecap="round" fill="none"/>'),
  share: svg('<rect x="2.500" y="5" width="19" height="14.500" rx="1.600" fill="#f7ead0"/><path d="M4.500 7h15v8h-15z" fill="#8fc7dc"/><path d="M4.500 15l4.500-4.500 3 3 2.500-2 5 3.500z" fill="#7fb24a"/><path d="M9.500 12.500V10l2-1.500 2 1.500v2.500z" fill="#c8402f"/><circle cx="16.500" cy="9.200" r="1.200" fill="#ffd66b"/>'),
  gift: svg('<path d="M4 11h16v9.500H4z" fill="#c8402f"/><path d="M2.800 7.500h18.400v4H2.800z" fill="#df5a45"/><path d="M10.300 7.500h3.400v13h-3.400z" fill="#ffd66b"/><path d="M12 7.200C9.500 2 5 3.500 6.500 7.200zM12 7.200c2.500-5.200 7-3.700 5.500 0z" fill="none" stroke="#ffd66b" stroke-width="2"/>'),
  user: svg('<circle cx="12" cy="8" r="4.300" fill="#eef3ea"/><path d="M3.500 21c.4-5.600 3.600-8 8.500-8s8.100 2.400 8.500 8z" fill="#eef3ea"/>'),
  sound: svg('<path d="M3 9v6h4l5.500 4.500v-15L7 9z" fill="#eef3ea"/><path d="M15.500 8.500c2 2 2 5 0 7M18 6c3.500 3.500 3.500 8.500 0 12" stroke="#eef3ea" stroke-width="2" stroke-linecap="round" fill="none"/>'),
  muted: svg('<path d="M3 9v6h4l5.500 4.500v-15L7 9z" fill="#a5c0b8"/><path d="M16 9l5 6M21 9l-5 6" stroke="#ff7a66" stroke-width="2.200" stroke-linecap="round"/>'),
  close: svg('<path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.600" stroke-linecap="round"/>'),
  check: svg('<path d="M4.500 12.500l5 5L19.500 7" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" fill="none"/>'),
  lock: svg('<path d="M7.500 11V8a4.500 4.500 0 0 1 9 0v3" stroke="#a5c0b8" stroke-width="2.200" fill="none"/><rect x="5" y="10.500" width="14" height="10" rx="2" fill="#a5c0b8"/>'),
  move: svg('<path d="M12 2l3.500 4h-2.200v4.700H18V8.500l4 3.500-4 3.500v-2.200h-4.700V18h2.200L12 22l-3.500-4h2.200v-4.700H6v2.200L2 12l4-3.500v2.200h4.700V6H8.500z" fill="currentColor"/>'),
  turn: svg('<path d="M19 12a7 7 0 1 1-2.300-5.200" fill="none" stroke="currentColor" stroke-width="2.600" stroke-linecap="round"/><path d="M20.500 2.500v6.500H14z" fill="currentColor"/>'),
  flag: svg('<path d="M5 2v20" stroke="#8b5c36" stroke-width="2.200" stroke-linecap="round"/><path d="M6 3h13l-3 4.500 3 4.500H6z" fill="#f4b73b"/>'),
};
export type IconName = keyof typeof icons;
