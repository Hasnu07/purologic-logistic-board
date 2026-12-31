// A message to a client, for WhatsApp and for email.
// Written from what that client may see themselves (D.clientShipments), so it can never carry another client's watch or what we pay. Nor the route: no place, no courier, no tracking number.
// With `cur` it also says the four figures the client sees on their own page, once the work is finalized. Emails never carry them.
const F = require('./format');

const watchName = (w) => [w.brand === 'Other' ? '' : w.brand, w.watch].filter(Boolean).join(' ');
const canFollow = (u) => u.status === 'active' && !!u.last_login;
const seen = (x, cur) => cur && x.four && !F.priceHeld(x);
const four = (m, cur) => [['Total cost', m.total], ['Discount', m.discount, m.discount ? '\u2212' : ''], ...(m.writeoff ? [['Rounded off', m.writeoff, '\u2212']] : []), ['Paid', m.paid], ['Remaining', m.left]].map(([k, v, s]) => `${k}: ${s || ''}${F.money(v, cur)}`);
function tellText(u, x, base, cur = '') {
  const one = x.part.mine.length === 1;
  const out = [`Hello ${u.name},`, '', F.clientLine(x) + '.'];
  if (x.part.whole && x.status === F.AWAIT_CONF) out.push(canFollow(u) ? 'Please look at the pictures and tell us if everything is right.' : 'Is everything right for you? Then we pack ' + (one ? 'it.' : 'them.'));
  if (x.part.mine.length) out.push('', ...x.part.mine.slice(0, 12).map((w) => '- ' + watchName(w)), ...(x.part.mine.length > 12 ? ['- and ' + (x.part.mine.length - 12) + ' more'] : []));
  if (seen(x, cur)) out.push('', ...four(x.four, cur));
  if (canFollow(u)) out.push('', 'See it here: ' + base + '/client/shipments/' + x.id);
  return out.join('\n');
}
// All their open shipments in one message.
function tellAll(u, ships, base, cur = '') {
  const open = ships.filter((x) => !F.isClosed(x.status));
  if (!open.length) return '';
  return [`Hello ${u.name},`, '', 'Here is where your watches are now:', '', ...open.map((x) => `${x.shipment_no}: ${F.clientLine(x)}.${seen(x, cur) ? ' ' + four(x.four, cur).join(', ') + '.' : ''}`), ...(canFollow(u) ? ['', 'See them here: ' + base + '/client'] : [])].join('\n');
}

module.exports = { watchName, canFollow, tellText, tellAll };
