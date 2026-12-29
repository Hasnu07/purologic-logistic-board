// A message to a client, for WhatsApp and for email.
// Written from what that client may see themselves (D.clientShipments), so it can never carry another client's watch, a price or a cost.
const F = require('./format');

const watchName = (w) => [w.brand === 'Other' ? '' : w.brand, w.watch].filter(Boolean).join(' ');
const canFollow = (u) => u.status === 'active' && !!u.last_login;
function tellText(u, x, base) {
  const one = x.part.mine.length === 1, on = F.isMoving(x.status) ? [x.courier, x.awb ? 'tracking number ' + x.awb : ''].filter(Boolean).join(', ') : '';
  const out = [`Hello ${u.name},`, '', F.clientLine(x) + '.'];
  if (on) out.push('Sent with ' + on + '.');
  if (x.part.whole && x.status === F.AWAIT_CONF) out.push(canFollow(u) ? 'Please look at the pictures and tell us if everything is right.' : 'Is everything right for you? Then we pack ' + (one ? 'it.' : 'them.'));
  if (x.part.mine.length) out.push('', ...x.part.mine.slice(0, 12).map((w) => '- ' + watchName(w)), ...(x.part.mine.length > 12 ? ['- and ' + (x.part.mine.length - 12) + ' more'] : []));
  if (canFollow(u)) out.push('', 'See it here: ' + base + '/client/shipments/' + x.id);
  return out.join('\n');
}
// All their open shipments in one message.
function tellAll(u, ships, base) {
  const open = ships.filter((x) => !F.isClosed(x.status));
  if (!open.length) return '';
  return [`Hello ${u.name},`, '', 'Here is where your watches are now:', '', ...open.map((x) => `${x.shipment_no}: ${F.clientLine(x)}.`), ...(canFollow(u) ? ['', 'See them here: ' + base + '/client'] : [])].join('\n');
}

module.exports = { watchName, canFollow, tellText, tellAll };
