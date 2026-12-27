// Line icons for the screens (24 × 24, drawn in the text colour).
const I = {
  purchase: 'M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8M7.5 5.5l9 5',
  ops: 'M4 3v18M20 3v18M4 9h16M4 17h16M7 9V5h4v4M13 17v-4h4v4M7 17v-3h3v3',
  dispatch: 'M2 6h12v11H2zM14 10h4l4 4v3h-8M6.5 19.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17.5 19.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  billing: 'M5 3v18l2.5-1.5L10 21l2-1.5 2 1.5 2.5-1.5L19 21V3zM8.5 8h7M8.5 12h7M8.5 16h4',
  brand: 'M12 3l2.7 5.7 6.3.8-4.6 4.3 1.2 6.2L12 17l-5.6 3 1.2-6.2L3 9.5l6.3-.8z',
  sales: 'M5 8h14l1 13H4zM8.5 11V7a3.5 3.5 0 0 1 7 0v4',
  marketing: 'M3 10v4h4l9 5V5l-9 5zM19.5 9a4 4 0 0 1 0 6M7 14l1.5 6h3L10 15.5',
  cr: 'M5 3h4l2 5-2.5 2a12 12 0 0 0 5.5 5.5l2-2.5 5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 5a2 2 0 0 1 2-2z',
  claims: 'M8 4H5v17h14V4h-3M8 2.5h8v4H8zM8.5 13.5l2.5 2.5 4.5-5',
  accounts: 'M7 4h10M7 8.5h10M7 4h3a4.5 4.5 0 0 1 0 9H7l7.5 8',
  tax: 'M3 9l9-6 9 6zM3 21h18M5.5 9v9M10 9v9M14 9v9M18.5 9v9M4 18h16',
  hr: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-4 3-6.5 7-6.5s7 2.5 7 6.5M16 3.5a4 4 0 0 1 0 7M18.5 15c2.2 1 3.5 3 3.5 6',
  analytics: 'M4 3v18h17M8.5 17v-5M13 17V7M17.5 17v-7',
  advisor: 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9V15.5h7v-1.6A6 6 0 0 0 12 3z',
  close: 'M6 6l12 12M18 6L6 18', pause: 'M8 5v14M16 5v14', play: 'M7 4l12 8-12 8z', next: 'M5 5l9 7-9 7zM18 5v14',
  grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z', gift: 'M3 8h18v4H3zM5 12v9h14v-9M12 8v13M12 8S7 8 7 5.5 11 3 12 8c1-5 5-5 5-2.5S12 8 12 8z',
  cold: 'M12 2v20M3.3 7l17.4 10M20.7 7L3.3 17M9.5 3.5L12 6l2.5-2.5M9.5 20.5L12 18l2.5 2.5', reset: 'M4 4v6h6M4.5 10A8 8 0 1 1 4 14',
  up: 'M6 15l6-6 6 6', down: 'M6 9l6 6 6-6',
};
export const icon = (n) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${I[n] || ''}"/></svg>`;
