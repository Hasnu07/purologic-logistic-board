// Exports for shipments: XLSX workbook (with formulas), merged PDF summary + invoices, and organized ZIP archives.
const fs = require('fs');
const path = require('path');
const ExcelJS = require('exceljs');
const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');
const { ZipArchive } = require('archiver');
const D = require('./db');
const C = require('./calc');

// The PDF's built-in fonts only know Western letters. Anything else is shown as "?" rather than failing the whole file.
const pdfText = (font, text) => {
  const t = String(text || '').replace(/\s+/g, ' ');
  try { font.widthOfTextAtSize(t, 10); return t; } catch { /* checked letter by letter below */ }
  return [...t].map((ch) => { try { font.widthOfTextAtSize(ch, 10); return ch; } catch { return '?'; } }).join('');
};
const safeName = (str) => String(str || '').replace(/[^\w .-]+/g, '_').trim() || 'item';

function loadShipmentsData(shipmentIds) {
  return shipmentIds.map((id) => D.shipmentDetail(Number(id))).filter(Boolean);
}

// The same money figures as on the pages (D.shipFigures, D.businessFigures), never added up in another way here.
const shipFigs = (f) => [f.costPct === null ? null : Number(f.costPct.toFixed(2)), f.gross, f.discount, f.writeoff, f.billed, f.paid, f.left, f.credit, f.profit, f.unpricedCost, f.supplierPaid, f.supplierLeft];
const clientFigs = (list) => {
  const add = (k, of = list) => C.round2(of.reduce((a, x) => a + (x[k] || 0), 0)), priced = list.filter((x) => x.billed !== null), or = (k) => (priced.length ? add(k, priced) : null), value = add('value');
  return [value > 0 ? Number(((add('cost') / value) * 100).toFixed(2)) : null, or('gross'), add('discount'), add('writeoff'), or('billed'), add('paid'), add('left'), add('credit'), or('profit'), add('cost', list.filter((x) => x.billed === null))];
};
const colSum = (sheet, col, last) => { let n = 0; for (let i = 2; i < last; i++) n += Number(sheet.getCell(col + i).value) || 0; return C.round2(n); };
const summary = () => { const b = D.businessFigures(); return [['Value', b.value], ['Total cost', b.cost], ['Full price', b.gross], ['Discount', b.discount], ...(b.writeoff ? [['Written off', b.writeoff]] : []), ['Billed', b.billed], ['Received from clients', b.paid], ['Clients owe', b.left], ['Client credit', b.credit], ['Profit on priced shipments', b.profit], ['Cost with no price yet', b.unpricedCost], ['Paid to suppliers', b.supplierPaid], ['Not paid to suppliers yet', b.supplierLeft], ['Cash now', b.cashNow], ['Position if all costs paid', b.position]]; };

async function buildXlsx(shipmentIds, whole = false) {
  const details = loadShipmentsData(shipmentIds);
  const wb = new ExcelJS.Workbook();
  wb.creator = 'PuroLogic Logistic Board';
  wb.created = new Date();

  const shSheet = wb.addWorksheet('Shipments');
  shSheet.columns = [
    { header: 'Shipment', key: 'shipment_no', width: 14 },
    { header: 'Date', key: 'date', width: 14 },
    { header: 'Route', key: 'route', width: 22 },
    { header: 'Status', key: 'status', width: 20 },
    { header: 'Watches', key: 'watches', width: 10 },
    { header: 'Watch Value (USD)', key: 'watch_value', width: 18 },
    { header: 'Leg 1 (USD)', key: 'leg1', width: 14 },
    { header: 'Import (USD)', key: 'imp', width: 14 },
    { header: 'Export (USD)', key: 'exp', width: 14 },
    { header: 'Other (USD)', key: 'other', width: 14 },
    { header: 'Actual Cost (USD)', key: 'actual', width: 18 },
    { header: 'Commission (USD)', key: 'comm', width: 16 },
    { header: 'Total Cost (USD)', key: 'total', width: 16 },
    { header: 'Cost % of value', key: 'pct', width: 16 },
    { header: 'Full price', key: 'gross', width: 14 },
    { header: 'Discount', key: 'discount', width: 14 },
    { header: 'Written off', key: 'writeoff', width: 12 },
    { header: 'Billed', key: 'billed', width: 14 },
    { header: 'Paid', key: 'paid', width: 14 },
    { header: 'Still to pay', key: 'left', width: 14 },
    { header: 'Client credit', key: 'credit', width: 14 },
    { header: 'Profit', key: 'profit', width: 14 },
    { header: 'Cost with no price yet', key: 'unpriced', width: 20 },
    { header: 'Paid to suppliers', key: 'sup', width: 16 },
    { header: 'Not paid to suppliers', key: 'supleft', width: 20 },
    { header: 'Price', key: 'state', width: 14 },
    { header: 'Discounts by client', key: 'offs', width: 34 },
    { header: 'Warnings', key: 'warnings', width: 20 }
  ];
  shSheet.getRow(1).font = { bold: true };

  const wSheet = wb.addWorksheet('Watches');
  wSheet.columns = [
    { header: 'Shipment', key: 'shipment_no', width: 14 },
    { header: 'Watch No.', key: 'watch_no', width: 14 },
    { header: 'Client', key: 'client', width: 22 },
    { header: 'Destination', key: 'dest', width: 16 },
    { header: 'Stock No.', key: 'stock_no', width: 14 },
    { header: 'Brand', key: 'brand', width: 16 },
    { header: 'Model', key: 'model', width: 22 },
    { header: 'Reference', key: 'ref', width: 16 },
    { header: 'Value (USD)', key: 'price', width: 15 },
    { header: 'Commission (USD)', key: 'comm', width: 16 },
    { header: 'Our cost', key: 'cost', width: 14 },
    { header: 'Full price', key: 'gross', width: 14 },
    { header: 'Discount', key: 'discount', width: 14 },
    { header: 'Written off', key: 'writeoff', width: 12 },
    { header: 'Billed', key: 'billed', width: 14 }
  ];
  wSheet.getRow(1).font = { bold: true };

  const iSheet = wb.addWorksheet('Invoices');
  iSheet.columns = [
    { header: 'Shipment', key: 'shipment_no', width: 14 },
    { header: 'Invoice No.', key: 'inv_no', width: 16 },
    { header: 'Issuer', key: 'issuer', width: 18 },
    { header: 'Date', key: 'date', width: 14 },
    { header: 'Description', key: 'desc', width: 28 },
    { header: 'Category', key: 'cat', width: 12 },
    { header: 'Destination', key: 'dest', width: 16 },
    { header: 'Orig Amount', key: 'orig', width: 14 },
    { header: 'Currency', key: 'cur', width: 10 },
    { header: 'FX Rate', key: 'fx', width: 10 },
    { header: 'USD Amount', key: 'usd', width: 14 }
  ];
  iSheet.getRow(1).font = { bold: true };

  const cSheet = wb.addWorksheet('Client summary');
  cSheet.columns = [
    { header: 'Client', key: 'client', width: 24 },
    { header: 'Watch Value (USD)', key: 'val', width: 18 },
    { header: 'Leg 1 (USD)', key: 'leg1', width: 14 },
    { header: 'Import (USD)', key: 'imp', width: 14 },
    { header: 'Export (USD)', key: 'exp', width: 14 },
    { header: 'Other (USD)', key: 'other', width: 14 },
    { header: 'Commission (USD)', key: 'comm', width: 16 },
    { header: 'Total Cost (USD)', key: 'total', width: 16 },
    ...['Cost % of value', 'Full price', 'Discount', 'Written off', 'Billed', 'Paid', 'Still to pay', 'Client credit', 'Profit', 'Cost with no price yet'].map((header) => ({ header, width: 15 }))
  ];
  cSheet.getRow(1).font = { bold: true };

  const clientTotals = new Map();
  let shRow = 2;
  let invRow = 2;

  for (const d of details) {
    const { sh, calc, invoices } = d, f = D.shipFigures(sh.id), billed = new Map(D.billedWatches(sh.id).map((w) => [w.id, w]));
    const row = shSheet.getRow(shRow);
    row.values = [
      sh.shipment_no,
      (sh.collected_at || '').slice(0, 10),
      [sh.origin, sh.destination].filter(Boolean).join(' -> '),
      sh.status,
      d.watches.length,
      calc.total_watch_value,
      calc.leg1_usd,
      calc.import_usd,
      calc.export_usd,
      calc.other_usd,
      { formula: `ROUND(SUM(G${shRow}:J${shRow}),2)`, result: calc.actual_shipment_cost },
      calc.total_commission,
      { formula: `ROUND(K${shRow}+L${shRow},2)`, result: calc.total_cost },
      ...shipFigs(f), f.billed === null ? 'No price yet' : f.draft ? 'Draft' : 'Finalized', f.offs.map((o) => `${o.name} -${o.amount.toFixed(2)}`).join('; '), calc.warnings.join('; ')
    ];
    shRow++;

    for (const c of calc.clients) {
      if (!clientTotals.has(c.client_name)) {
        clientTotals.set(c.client_name, { figs: [], client: c.client_name, val: 0, leg1: 0, imp: 0, exp: 0, other: 0, comm: 0, total: 0 });
      }
      const agg = clientTotals.get(c.client_name);
      agg.figs.push(...f.clients.filter((x) => x.id === c.client_id));
      agg.val = C.round2(agg.val + c.watch_value);
      agg.leg1 = C.round2(agg.leg1 + c.leg1_usd);
      agg.imp = C.round2(agg.imp + c.import_usd);
      agg.exp = C.round2(agg.exp + c.export_usd);
      agg.other = C.round2(agg.other + c.other_usd);
      agg.comm = C.round2(agg.comm + c.commission_usd);
      agg.total = C.round2(agg.total + c.total_usd);

      for (const w of c.watches) {
        wSheet.addRow({
          shipment_no: sh.shipment_no,
          watch_no: w.watch_no,
          client: c.client_name,
          dest: w.dest || w.destination || '',
          stock_no: w.stock_no || '',
          brand: w.brand || '',
          model: w.watch || '',
          ref: w.reference || '',
          price: w.price_usd,
          comm: w.commission_usd, cost: d.costs.watchCost.get(w.id) || 0, gross: billed.get(w.id).price, discount: billed.get(w.id).off, writeoff: billed.get(w.id).let, billed: billed.get(w.id).billed
        });
      }
    }

    for (const inv of invoices) {
      for (const l of inv.lines) {
        const cur = l.currency || inv.currency || 'EUR';
        const fx = l.fx_rate ?? inv.fx_used;
        const usd = l.category === 'ignored' ? 0 : C.convertAmount(l.amount_orig, fx);
        const r = iSheet.getRow(invRow);
        r.values = [
          sh.shipment_no,
          inv.invoice_no,
          inv.issuer,
          inv.inv_date,
          l.description,
          l.category,
          l.destination,
          l.amount_orig,
          cur,
          fx,
          l.category === 'ignored' ? 0 : { formula: `ROUND(H${invRow}*J${invRow},2)`, result: usd }
        ];
        invRow++;
      }
    }
  }

  if (shRow > 2) {
    const tot = shSheet.getRow(shRow);
    tot.font = { bold: true };
    tot.values = [
      'TOTAL', '', '', '',
      { formula: `SUM(E2:E${shRow - 1})` },
      { formula: `SUM(F2:F${shRow - 1})` },
      { formula: `SUM(G2:G${shRow - 1})` },
      { formula: `SUM(H2:H${shRow - 1})` },
      { formula: `SUM(I2:I${shRow - 1})` },
      { formula: `SUM(J2:J${shRow - 1})` },
      { formula: `SUM(K2:K${shRow - 1})` },
      { formula: `SUM(L2:L${shRow - 1})` },
      { formula: `SUM(M2:M${shRow - 1})` }, '',
      ...'OPQRSTUVWXY'.split('').map((c) => ({ formula: `SUM(${c}2:${c}${shRow - 1})`, result: colSum(shSheet, c, shRow) }))
    ];
  }

  let cRow = 2;
  for (const agg of clientTotals.values()) {
    const r = cSheet.getRow(cRow);
    r.values = [
      agg.client, agg.val, agg.leg1, agg.imp, agg.exp, agg.other, agg.comm,
      { formula: `ROUND(SUM(C${cRow}:G${cRow}),2)`, result: agg.total },
      ...clientFigs(agg.figs)
    ];
    cRow++;
  }
  if (cRow > 2) {
    const tot = cSheet.getRow(cRow);
    tot.font = { bold: true };
    tot.values = [
      'GRAND TOTAL',
      { formula: `SUM(B2:B${cRow - 1})` },
      { formula: `SUM(C2:C${cRow - 1})` },
      { formula: `SUM(D2:D${cRow - 1})` },
      { formula: `SUM(E2:E${cRow - 1})` },
      { formula: `SUM(F2:F${cRow - 1})` },
      { formula: `SUM(G2:G${cRow - 1})` },
      { formula: `SUM(H2:H${cRow - 1})` }, '',
      ...'JKLMNOPQR'.split('').map((c) => ({ formula: `SUM(${c}2:${c}${cRow - 1})`, result: colSum(cSheet, c, cRow) }))
    ];
  }

  // One sheet with the figures of Home. Only for the whole board: on a part of it they would say something else.
  if (whole) {
    const bSheet = wb.addWorksheet('Summary');
    bSheet.columns = [{ width: 34 }, { width: 18 }];
    for (const [k, v] of summary()) bSheet.addRow([k, v]);
    bSheet.getColumn(1).font = { bold: true };
  }
  return wb.xlsx.writeBuffer();
}

async function buildPdf(shipmentIds, whole = false) {
  const details = loadShipmentsData(shipmentIds);
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  const fmt = (n) => Number(n || 0).toFixed(2);
  const money = (f) => `Full price: ${fmt(f.gross)}   Discount: ${fmt(f.discount)}${f.writeoff ? '   Written off: ' + fmt(f.writeoff) : ''}   Billed: ${fmt(f.billed)}   Paid: ${fmt(f.paid)}   Still to pay: ${fmt(f.left)}   Client credit: ${fmt(f.credit)}   Profit: ${fmt(f.profit)}${f.draft ? '   (draft)' : ''}`;
  if (whole) {
    const page = pdf.addPage([841.89, 595.28]);
    page.drawText('All shipments, the money in short', { x: 36, y: 555, size: 16, font: bold });
    summary().forEach(([k, v], i) => { page.drawText(k, { x: 36, y: 520 - i * 20, size: 11, font }); const t = fmt(v); page.drawText(t, { x: 380 - bold.widthOfTextAtSize(t, 11), y: 520 - i * 20, size: 11, font: bold }); });
  }

  for (const d of details) {
    const { sh, calc, invoices } = d, figs = D.shipFigures(sh.id), billed = new Map(D.billedWatches(sh.id).map((w) => [w.id, w]));
    let page = pdf.addPage([841.89, 595.28]); // Landscape A4
    let y = 555;
    const draw = (text, x, size = 10, f = font, color = rgb(0.1, 0.1, 0.1)) => {
      page.drawText(pdfText(f, text), { x, y, size, font: f, color });
    };
    const nextPageIfNeeded = (need = 40) => {
      if (y < need) {
        page = pdf.addPage([841.89, 595.28]);
        y = 555;
      }
    };

    draw(`${sh.shipment_no} — Shipment Cost & Watch Summary`, 36, 16, bold);
    y -= 18;
    draw(`Date: ${(sh.collected_at || '').slice(0, 10)}   Route: ${sh.origin || 'Dubai'} -> ${sh.destination || '-'}   FX EUR->USD: ${calc.fx_eur_to_usd}   Commission: ${calc.watch_commissions || calc.commission_small !== null || calc.commission_small_rate !== null || calc.commission_big !== null ? 'per watch' : (calc.commission_rate * 100).toFixed(2).replace(/\.?0+$/, '') + '%'}`, 36, 10, font, rgb(0.35, 0.35, 0.35));
    if (calc.leg1_pending) {
      y -= 14;
      draw('WARNING: Leg 1 pending (excluded from totals)', 36, 10, bold, rgb(0.75, 0.35, 0.05));
    }
    y -= 24;

    for (const c of calc.clients) {
      nextPageIfNeeded(90);
      draw(`Client: ${c.client_name}${c.destination ? ' (' + c.destination + ')' : ''}`, 36, 12, bold);
      y -= 16;
      const cols = [['Watch No.', 36], ['Watch', 110], ['Reference', 290], ['Value', 380], ['Commission', 450], ['Our cost', 520], ['Full price', 590], ['Discount', 660], ['Billed', 730]];
      for (const [t, x] of cols) draw(t, x, 9, bold);
      y -= 12;
      for (const w of c.watches) {
        nextPageIfNeeded(50);
        const b = billed.get(w.id);
        [w.watch_no, [w.brand, w.watch].filter(Boolean).join(' ').slice(0, 32), (w.reference || '').slice(0, 16), fmt(w.price_usd), fmt(w.commission_usd), fmt(d.costs.watchCost.get(w.id)), b.price === null ? 'No price yet' : fmt(b.price), b.price === null ? '' : fmt(b.off), b.billed === null ? '' : fmt(b.billed)].forEach((t, i) => draw(t, cols[i][1], 9));
        y -= 12;
      }
      draw(`Value: ${fmt(c.watch_value)}   |   Trip: ${calc.leg1_pending ? 'Pending' : fmt(c.leg1_usd)}   Import: ${fmt(c.import_usd)}   Export: ${fmt(c.export_usd)}   Other: ${fmt(c.other_usd)}   Commission: ${fmt(c.commission_usd)}   Total cost: ${fmt(c.total_usd)}`, 36, 9, bold);
      y -= 12;
      const f = figs.clients.find((x) => x.id === c.client_id);
      if (f) draw(f.billed === null ? 'No price yet' : money(f), 36, 9, bold);
      y -= 22;
    }

    nextPageIfNeeded(50);
    draw(`SHIPMENT TOTALS — Actual Cost: ${fmt(calc.actual_shipment_cost)} USD   |   Commission: ${fmt(calc.total_commission)} USD   |   GRAND TOTAL: ${fmt(calc.total_cost)} USD`, 36, 11, bold);
    y -= 16;
    draw(figs.billed === null ? 'No price yet' : money(figs), 36, 10, bold);

    // Append attached invoice PDFs or images
    for (const inv of invoices) {
      if (!inv.filename) continue;
      const fullPath = path.join(D.UPLOADS, inv.filename);
      if (!fs.existsSync(fullPath)) continue;
      try {
        const bytes = fs.readFileSync(fullPath);
        if (inv.mime === 'application/pdf') {
          const srcPdf = await PDFDocument.load(bytes);
          const copied = await pdf.copyPages(srcPdf, srcPdf.getPageIndices());
          copied.forEach((p) => pdf.addPage(p));
        } else if (inv.mime === 'image/png' || inv.mime === 'image/jpeg') {
          const img = inv.mime === 'image/png' ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes);
          const p = pdf.addPage([595.28, 841.89]);
          const scale = Math.min(520 / img.width, 760 / img.height, 1);
          p.drawImage(img, { x: 36, y: 800 - img.height * scale, width: img.width * scale, height: img.height * scale });
        }
      } catch { /* skip unreadable attachment */ }
    }
  }

  return pdf.save();
}

async function streamZip(res, shipmentIds, zipFilename, whole = false) {
  const details = loadShipmentsData(shipmentIds);
  const xlsxBuf = await buildXlsx(shipmentIds, whole);
  const pdfBytes = await buildPdf(shipmentIds, whole);

  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename="${zipFilename}"`);

  const archive = new ZipArchive({ zlib: { level: 9 } });
  archive.on('error', (err) => { if (!res.headersSent) res.status(500).end(err.message); });
  archive.pipe(res);

  archive.append(Buffer.from(xlsxBuf), { name: 'summary.xlsx' });
  archive.append(Buffer.from(pdfBytes), { name: 'summary.pdf' });

  for (const d of details) {
    const base = safeName(d.sh.shipment_no);
    const byWatch = new Map(d.watches.map((w) => [w.id, w]));

    for (const doc of d.docs) {
      const fullPath = path.join(D.UPLOADS, doc.filename);
      if (!fs.existsSync(fullPath)) continue;
      const ext = path.extname(doc.filename);
      const fname = safeName(doc.name) + (doc.name.toLowerCase().endsWith(ext.toLowerCase()) ? '' : ext);
      if (doc.watch_id && byWatch.has(doc.watch_id)) {
        const w = byWatch.get(doc.watch_id);
        const wFolder = safeName(`${w.watch_no}_${w.brand}_${w.watch}`);
        archive.file(fullPath, { name: `${base}/${wFolder}/${fname}` });
      } else {
        archive.file(fullPath, { name: `${base}/00_Shipment_Documents/${fname}` });
      }
    }

    for (const p of d.photos) {
      const fullPath = path.join(D.UPLOADS, p.filename);
      if (!fs.existsSync(fullPath)) continue;
      const ext = path.extname(p.filename);
      const fname = safeName(p.label || `photo_${p.id}`) + ext;
      if (p.watch_id && byWatch.has(p.watch_id)) {
        const w = byWatch.get(p.watch_id);
        const wFolder = safeName(`${w.watch_no}_${w.brand}_${w.watch}`);
        archive.file(fullPath, { name: `${base}/${wFolder}/photos/${fname}` });
      } else {
        archive.file(fullPath, { name: `${base}/00_Shipment_Documents/photos/${fname}` });
      }
    }

    for (const inv of d.invoices) {
      if (!inv.filename) continue;
      const fullPath = path.join(D.UPLOADS, inv.filename);
      if (!fs.existsSync(fullPath)) continue;
      const ext = path.extname(inv.filename);
      const fname = safeName(inv.invoice_no || `invoice_${inv.id}`) + ext;
      archive.file(fullPath, { name: `${base}/01_Invoices/${fname}` });
    }
    // Everything else attached to a cost.
    for (const f of D.db.prepare('SELECT * FROM cost_files WHERE shipment_id = ?').all(d.sh.id)) {
      const fullPath = path.join(D.UPLOADS, f.filename);
      if (fs.existsSync(fullPath)) archive.file(fullPath, { name: `${base}/01_Invoices/${f.id}_${safeName(path.parse(f.name).name)}${path.extname(f.filename)}` });
    }
  }

  await archive.finalize();
}

module.exports = { buildXlsx, buildPdf, streamZip };
