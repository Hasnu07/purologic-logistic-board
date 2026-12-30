// Pure calculation engine for multi-leg, multi-currency, multi-client watch shipments.
// Handles proportional value allocation, per-line FX conversion, invoice validation, and rounding.

// The limit between a cheaper and a dearer watch for the broker's pay, where a shipment has none of its own. A watch of exactly this is a dearer one.
const BROKER_LINE = 40000;

function round2(n) {
  const num = Number(n || 0);
  if (!Number.isFinite(num)) return 0;
  const sign = num < 0 ? -1 : 1;
  return (sign * Math.round((Math.abs(num) + 1e-12) * 100)) / 100;
}

function convertAmount(amountOrig, fxRate = 1) {
  return round2(Number(amountOrig || 0) * Number(fxRate ?? 1));
}

function resolveFxRate(itemCurrency, explicitFx, parentCurrency, parentFx, settings = {}) {
  if (explicitFx !== null && explicitFx !== undefined && explicitFx !== '') return Number(explicitFx);
  if (parentFx !== null && parentFx !== undefined && parentFx !== '') return Number(parentFx);
  const cur = String(itemCurrency || parentCurrency || 'USD').toUpperCase();
  if (cur === 'USD') return 1;
  if (cur === 'EUR') return Number(settings.fx_eur_to_usd ?? 1.07);
  return 1;
}

/**
 * Validates that an invoice's lines sum to its declared total in the invoice's currency.
 */
function validateInvoiceLines(declaredTotal, lines = []) {
  const declared = round2(declaredTotal);
  const sum = round2(lines.reduce((acc, l) => acc + Number(l.amount_orig ?? l.amount_eur ?? 0), 0));
  const diff = round2(declared - sum);
  return { ok: Math.abs(diff) < 0.005, declared, sum, diff };
}

/**
 * Allocates `total` across `weights` proportionally, rounding each share to 2 decimals.
 * The last item absorbs any +/-0.01 rounding difference so shares sum exactly to `round2(total)`.
 * Falls back to equal split if total weight is 0.
 */
function allocateByWeight(total, weights) {
  const n = weights.length;
  if (!n) return [];
  const target = round2(total);
  if (target === 0) return weights.map(() => 0);
  const sumW = weights.reduce((a, w) => a + Math.max(0, Number(w || 0)), 0);
  const effective = sumW > 0 ? weights.map((w) => Math.max(0, Number(w || 0))) : weights.map(() => 1);
  const effSum = effective.reduce((a, w) => a + w, 0);

  const out = new Array(n).fill(0);
  let running = 0;
  for (let i = 0; i < n - 1; i++) {
    out[i] = round2(target * (effective[i] / effSum));
    running = round2(running + out[i]);
  }
  out[n - 1] = round2(target - running);
  return out;
}

/**
 * Computes full per-watch, per-client, and shipment-level cost breakdown.
 */
function calculateShipment({
  shipment = {},
  watches = [],
  invoices = [],
  expenses = [],
  legs = [],
  settings = {}
} = {}) {
  const fxDefault = Number(settings.fx_eur_to_usd ?? 1.07);
  const rateDefault = Number(settings.commission_rate_default ?? 0.009);
  const commRate = shipment.commission_rate !== null && shipment.commission_rate !== undefined && shipment.commission_rate !== ''
    ? Number(shipment.commission_rate)
    : rateDefault;

  const commSmall = shipment.commission_small_usd ?? null, commBig = shipment.commission_big_usd ?? null, smallRate = shipment.commission_small_rate ?? null, line = shipment.broker_line ?? BROKER_LINE;
  let ownCommissions = 0;

  const warnings = [];
  const leg1Pending = shipment.leg1_usd === null || shipment.leg1_usd === undefined || shipment.leg1_usd === '';
  const leg1Usd = leg1Pending ? 0 : round2(shipment.leg1_usd);
  if (leg1Pending) warnings.push('Leg 1 pending');

  // Build ordered client list preserving insertion order (last client absorbs rounding remainder).
  const clientMap = new Map();
  const clients = [];
  for (const w of watches) {
    const cid = w.client_id ?? `anon-${w.client_name || 'client'}`;
    if (!clientMap.has(cid)) {
      const c = {
        client_id: cid,
        client_name: w.client_name || '',
        destination: String(w.destination || shipment.destination || '').trim(),
        watches: [],
        watch_value: 0,
        leg1_usd: 0,
        import_usd: 0,
        export_usd: 0,
        other_usd: 0,
        commission_usd: 0,
        total_usd: 0
      };
      clientMap.set(cid, c);
      clients.push(c);
    }
    const c = clientMap.get(cid);
    const price = round2(w.price_usd ?? w.value ?? 0);
    // What the broker gets: what is typed for this watch, otherwise what the shipment says for a watch under or from the limit, each an
    // amount or a percentage of the value. Nothing typed for the cheaper ones: they are estimated with the percentage of the others.
    const big = price >= line, fixedOwn = w.commission_fixed_usd ?? null, rateOwn = w.commission_rate ?? null;
    const fixed = fixedOwn ?? (rateOwn === null ? (big ? commBig : commSmall) : null);
    const wComm = round2(fixed ?? price * (rateOwn ?? (big ? commRate : smallRate ?? commRate)));
    if (fixedOwn !== null || rateOwn !== null) ownCommissions++;
    c.watches.push({ ...w, price_usd: price, commission_usd: wComm });
    c.watch_value = round2(c.watch_value + price);
    c.commission_usd = round2(c.commission_usd + wComm);
  }

  const totalWatchValue = round2(clients.reduce((a, c) => a + c.watch_value, 0));
  const clientWeights = clients.map((c) => c.watch_value);

  // 1. Leg 1 allocation
  const leg1Shares = allocateByWeight(leg1Usd, clientWeights);
  clients.forEach((c, i) => { c.leg1_usd = leg1Shares[i]; });

  // 2. Normalize invoice lines and expenses into unified cost items
  const normalizedLines = [];
  for (const inv of invoices) {
    const invCur = inv.currency || 'EUR';
    const invFx = inv.fx_rate;
    for (const line of (inv.lines || [])) {
      const cat = String(line.category || 'import').toLowerCase();
      if (cat === 'ignored') continue;
      const cur = line.currency || invCur;
      const fx = resolveFxRate(cur, line.fx_rate, invCur, invFx, { fx_eur_to_usd: fxDefault });
      const orig = Number(line.amount_orig ?? line.amount_eur ?? 0);
      const usd = convertAmount(orig, fx);
      normalizedLines.push({
        source: 'invoice',
        invoice_no: inv.invoice_no || '',
        description: line.description || '',
        category: cat,
        destination: String(line.destination || '').trim(),
        watch_id: line.watch_id || null,
        leg_id: line.leg_id || null,
        amount_orig: round2(orig),
        currency: cur,
        fx_rate: fx,
        amount_usd: usd,
        payee: inv.issuer || ''
      });
    }
  }

  for (const exp of expenses) {
    const cat = String(exp.category || 'other').toLowerCase();
    if (cat === 'ignored') continue;
    const cur = exp.currency || 'USD';
    const fx = resolveFxRate(cur, exp.fx_rate, cur, null, { fx_eur_to_usd: fxDefault });
    let usd = 0;
    if (exp.calc_type === 'percent') {
      const scopeWatches = exp.watch_id
        ? watches.filter((w) => w.id === exp.watch_id)
        : exp.leg_id && legs.find((l) => l.id === exp.leg_id && Array.isArray(l.watch_ids) && l.watch_ids.length)
          ? watches.filter((w) => legs.find((l) => l.id === exp.leg_id).watch_ids.includes(w.id))
          : watches;
      const scopeVal = scopeWatches.reduce((a, w) => a + Number(w.price_usd ?? w.value ?? 0), 0);
      usd = round2(scopeVal * (Number(exp.rate_value || 0) / 100));
    } else {
      usd = convertAmount(exp.amount_orig ?? exp.amount ?? 0, fx);
    }
    normalizedLines.push({
      source: 'expense',
      description: exp.description || exp.label || '',
      category: cat,
      destination: String(exp.destination || '').trim(),
      watch_id: exp.watch_id || null,
      leg_id: exp.leg_id || null,
      amount_orig: round2(exp.amount_orig ?? exp.amount ?? 0),
      currency: cur,
      fx_rate: fx,
      amount_usd: usd,
      payee: exp.payee || ''
    });
  }

  // Extra legs (beyond Leg 1) with direct leg amount
  for (const leg of legs) {
    const amt = Number(leg.amount_orig ?? leg.amount_usd ?? 0);
    if (!amt) continue;
    const cur = leg.currency || 'USD';
    const fx = resolveFxRate(cur, leg.fx_rate, cur, null, { fx_eur_to_usd: fxDefault });
    normalizedLines.push({
      source: 'leg',
      description: `${leg.from_loc || ''} -> ${leg.to_loc || ''}`.trim(),
      category: 'other',
      destination: '',
      watch_id: null,
      leg_id: leg.id,
      watch_ids: leg.watch_ids || null,
      amount_orig: round2(amt),
      currency: cur,
      fx_rate: fx,
      amount_usd: convertAmount(amt, fx),
      payee: leg.carrier_or_person || ''
    });
  }

  // 3. Aggregate shipment-level Import, Export by destination, and Other/Watch-specific
  let importTotal = 0;
  const exportByDest = new Map();
  const directToClient = new Map(); // watch-specific or leg-specific

  for (const line of normalizedLines) {
    if (line.watch_id) {
      const w = watches.find((x) => x.id === line.watch_id);
      if (w) {
        const cid = w.client_id ?? `anon-${w.client_name || 'client'}`;
        directToClient.set(cid, round2((directToClient.get(cid) || 0) + line.amount_usd));
        continue;
      }
    }
    if (line.leg_id) {
      const leg = legs.find((l) => l.id === line.leg_id);
      const ids = line.watch_ids || (leg && leg.watch_ids);
      if (Array.isArray(ids) && ids.length) {
        const subWeights = clients.map((c) => c.watches
          .filter((w) => ids.includes(w.id))
          .reduce((a, w) => a + w.price_usd, 0));
        const activeIdxs = subWeights.map((w, i) => (w > 0 ? i : -1)).filter((i) => i >= 0);
        if (activeIdxs.length) {
          const shares = allocateByWeight(line.amount_usd, activeIdxs.map((i) => subWeights[i]));
          activeIdxs.forEach((ci, k) => {
            const cid = clients[ci].client_id;
            directToClient.set(cid, round2((directToClient.get(cid) || 0) + shares[k]));
          });
          continue;
        }
      }
    }

    if (line.category === 'import') {
      importTotal = round2(importTotal + line.amount_usd);
    } else if (line.category === 'export') {
      const d = line.destination || '_default';
      exportByDest.set(d, round2((exportByDest.get(d) || 0) + line.amount_usd));
    } else {
      // Shipment-wide other expense
      const shares = allocateByWeight(line.amount_usd, clientWeights);
      clients.forEach((c, i) => { c.other_usd = round2(c.other_usd + shares[i]); });
    }
  }

  // Allocate Import across all clients in shipment
  const importShares = allocateByWeight(importTotal, clientWeights);
  clients.forEach((c, i) => { c.import_usd = importShares[i]; });

  // Allocate Export per destination d across clients in destination d
  let exportTotal = 0;
  for (const [d, amt] of exportByDest.entries()) {
    exportTotal = round2(exportTotal + amt);
    let idxs = d === '_default'
      ? clients.map((_, i) => i)
      : clients.map((c, i) => (c.destination.toLowerCase() === d.toLowerCase() ? i : -1)).filter((i) => i >= 0);
    if (!idxs.length) idxs = clients.map((_, i) => i);
    const shares = allocateByWeight(amt, idxs.map((i) => clients[i].watch_value));
    idxs.forEach((ci, k) => {
      clients[ci].export_usd = round2(clients[ci].export_usd + shares[k]);
    });
  }

  // Apply direct watch/leg amounts
  for (const c of clients) {
    c.other_usd = round2(c.other_usd + (directToClient.get(c.client_id) || 0));
    c.total_usd = round2(c.leg1_usd + c.import_usd + c.export_usd + c.other_usd + c.commission_usd);
  }

  const otherTotal = round2(clients.reduce((a, c) => a + c.other_usd, 0));
  const actualShipmentCost = round2(leg1Usd + importTotal + exportTotal + otherTotal);
  const totalCommission = round2(clients.reduce((a, c) => a + c.commission_usd, 0));
  const totalCost = round2(actualShipmentCost + totalCommission);

  return {
    commission_rate: commRate,
    commission_small: shipment.commission_small ?? null, commission_small_rate: smallRate, commission_big: shipment.commission_big ?? null, broker_line: line,
    watch_commissions: ownCommissions,
    fx_eur_to_usd: fxDefault,
    leg1_pending: leg1Pending,
    leg1_usd: leg1Usd,
    import_usd: importTotal,
    export_usd: exportTotal,
    export_by_dest: Object.fromEntries(exportByDest),
    other_usd: otherTotal,
    actual_shipment_cost: actualShipmentCost,
    total_commission: totalCommission,
    total_cost: totalCost,
    total_watch_value: totalWatchValue,
    warnings,
    clients,
    lines: normalizedLines
  };
}

module.exports = {
  BROKER_LINE,
  round2,
  convertAmount,
  resolveFxRate,
  validateInvoiceLines,
  allocateByWeight,
  calculateShipment
};
