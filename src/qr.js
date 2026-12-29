// A square code a phone camera can read, drawn here so no address is ever sent to another service.
const lib = require('qrcode-generator');
const make = lib.default || lib;

module.exports = function qr(text) {
  const code = make(0, 'M');
  code.addData(text);
  code.make();
  const n = code.getModuleCount();
  let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (code.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`;
  // Always dark on white with a white edge of four squares, also in the dark theme: cameras need that.
  return `<svg class="qr" viewBox="0 0 ${n + 8} ${n + 8}" role="img" aria-label="Code to scan with your phone" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="${d}" fill="#111"/></svg>`;
};
