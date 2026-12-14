const text = value => String(value ?? '');
const ascii = value => text(value).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[\u2013\u2014]/g, '-').replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[^\x20-\x7e]/g, '?');
const escapePdf = value => ascii(value).replace(/([\\()])/g, '\\$1');
const validHex = (value, fallback) => /^#[0-9a-f]{6}$/i.test(value || '') ? value : fallback;
const rgb = hex => [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16) / 255);
const color = hex => rgb(hex).map(value => value.toFixed(3)).join(' ');

function wrap(value, width) {
  const words = ascii(value).replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  if (!words.length) return [''];
  const lines = []; let line = '';
  for (const word of words) {
    if (!line) line = word;
    else if (`${line} ${word}`.length <= width) line += ` ${word}`;
    else { lines.push(line); line = word; }
  }
  if (line) lines.push(line);
  return lines;
}

function commandText(value, x, y, size, font, fill) {
  return `BT ${color(fill)} rg /${font} ${size} Tf ${x.toFixed(2)} ${y.toFixed(2)} Td (${escapePdf(value)}) Tj ET`;
}

function normalizeBranding(input = {}) {
  const source = input.colors || {};
  return {
    appName: ascii(input.appName || 'Asset Management').slice(0, 60),
    subtitle: ascii(input.subtitle || 'Complete NERIS popup report').slice(0, 100),
    colors: {
      navy: validHex(source.navy, '#003b5c'), background: validHex(source.background, '#071824'), panelAlt: validHex(source.panelAlt, '#123247'),
      accent: validHex(source.accent, '#f2a900'), text: validHex(source.text, '#f4f7f9'), muted: validHex(source.muted, '#afc3cf'), border: validHex(source.border, '#28495b')
    }
  };
}

function createPages(report, generatedAt, branding) {
  const pages = []; let commands = []; let y = 518; const colors = branding.colors;
  const startPage = () => { if (commands.length) pages.push(commands); commands = []; y = 518; };
  const ensure = (height, repeat) => { if (y - height < 42) { startPage(); if (repeat) repeat(); } };
  const sectionBar = title => {
    ensure(30);
    commands.push(`${color(colors.accent)} rg 32 ${(y - 5).toFixed(2)} 728 22 re f`, commandText(ascii(title).toUpperCase(), 40, y + 1, 11, 'F2', colors.background));
    y -= 31;
  };
  const tableHeader = (columns, widths, fontSize = 8.5) => {
    const height = 21; ensure(height);
    commands.push(`${color(colors.panelAlt)} rg 32 ${(y - 6).toFixed(2)} 728 ${height} re f`);
    let x = 32;
    columns.forEach((column, index) => { commands.push(commandText(column, x + 5, y, fontSize, 'F2', colors.text)); x += widths[index]; });
    y -= height;
  };
  const tableRows = (rows, widths, limits, { fontSize = 9.5, lineHeight = 12, repeat } = {}) => {
    rows.forEach((row, rowIndex) => {
      const cells = row.map((cell, index) => wrap(cell, limits[index]));
      const lines = Math.max(1, ...cells.map(parts => parts.length)); const height = Math.max(20, lines * lineHeight + 6);
      ensure(height, repeat);
      if (rowIndex % 2 === 0) commands.push('0.956 0.969 0.976 rg', `32 ${(y - height + 5).toFixed(2)} 728 ${height} re f`);
      commands.push(`${color(colors.border)} RG .45 w 32 ${(y - height + 5).toFixed(2)} 728 ${height} re S`);
      let x = 32;
      cells.forEach((parts, cellIndex) => {
        if (cellIndex) commands.push(`${x.toFixed(2)} ${(y - height + 5).toFixed(2)} m ${x.toFixed(2)} ${(y + 5).toFixed(2)} l S`);
        parts.forEach((part, lineIndex) => commands.push(commandText(part, x + 5, y - lineIndex * lineHeight, fontSize, cellIndex === 0 ? 'F2' : 'F1', colors.background)));
        x += widths[cellIndex];
      });
      y -= height;
    });
  };
  const regularTable = section => {
    sectionBar(section.title);
    const columns = section.columns || []; const widths = columns.length === 4 ? [250, 159, 159, 160] : [190, 538];
    const limits = columns.length === 4 ? [34, 21, 21, 21] : [27, 82];
    const repeat = () => { sectionBar(`${section.title} (continued)`); tableHeader(columns, widths, 9); };
    tableHeader(columns, widths, 9);
    if ((section.rows || []).length) tableRows(section.rows, widths, limits, { repeat });
    else { commands.push(commandText('No published values are available for this section.', 40, y, 9.5, 'F1', colors.muted)); y -= 22; }
    y -= 10;
  };

  commands.push(commandText(report.title || 'Complete NERIS Popup Report', 32, y, 18, 'F2', colors.background)); y -= 25;
  commands.push(commandText(`Scope: ${report.scopeLabel || 'Live public NERIS reference data'}`, 32, y, 10, 'F1', colors.background)); y -= 16;
  commands.push(commandText(`Generated: ${generatedAt.toLocaleString()}`, 32, y, 9, 'F1', colors.muted)); y -= 24;

  const equipment = (report.sections || []).find(section => section.title === 'Department equipment');
  const operational = (report.sections || []).find(section => section.title === 'Operational notice');
  for (const section of report.sections || []) if (section !== equipment && section !== operational) regularTable(section);
  if (operational) regularTable(operational);

  if (equipment) {
    startPage();
    const equipmentHeader = continuation => {
      sectionBar(`Department equipment appendix${continuation ? ' (continued)' : ''}`);
      commands.push(commandText(`${(equipment.rows || []).length.toLocaleString()} reported units grouped by station. The selected station is listed first.`, 40, y, 9.5, 'F1', colors.background)); y -= 22;
    };
    const stationHeader = (station, count, continuation = false) => {
      commands.push(`${color(colors.panelAlt)} rg 32 ${(y - 5).toFixed(2)} 728 21 re f`, commandText(`${station}${continuation ? ' - continued' : ''} | ${count} reported unit${count === 1 ? '' : 's'}`, 40, y + 1, 10, 'F2', colors.text));
      y -= 27;
      tableHeader(['Unit', 'Type', 'Staffing'], [360, 270, 98], 9);
    };
    equipmentHeader(false);
    const groups = [];
    for (const row of equipment.rows || []) {
      const station = text(row[0]).trim() || 'Station name not published';
      let group = groups.at(-1);
      if (!group || group.station !== station) { group = { station, rows: [] }; groups.push(group); }
      group.rows.push(row.slice(1));
    }
    for (const group of groups) {
      if (y < 100) { startPage(); equipmentHeader(true); }
      stationHeader(group.station, group.rows.length);
      tableRows(group.rows, [360, 270, 98], [56, 40, 12], { fontSize: 9, lineHeight: 11, repeat: () => { equipmentHeader(true); stationHeader(group.station, group.rows.length, true); } });
      y -= 9;
    }
  }
  if (commands.length) pages.push(commands);
  return pages;
}

function pageCommands(content, pageNumber, pageCount, report, branding) {
  const colors = branding.colors; const shortTitle = ascii(report.title || 'Complete NERIS Popup Report').slice(0, 62);
  return [
    `${color(colors.navy)} rg 0 548 792 64 re f`, `${color(colors.accent)} rg 0 543 792 5 re f`, `${color(colors.panelAlt)} rg 0 0 792 27 re f`,
    commandText(branding.appName, 32, 582, 15, 'F2', colors.text), commandText(branding.subtitle, 32, 563, 8.5, 'F1', colors.muted),
    commandText(shortTitle.toUpperCase(), 350, 572, 10, 'F2', colors.accent),
    ...content,
    commandText(`Generated by ${branding.appName}`, 32, 10, 7.5, 'F1', colors.muted), commandText(`Page ${pageNumber} of ${pageCount}`, 710, 10, 7.5, 'F1', colors.muted)
  ].join('\n');
}

export function buildNerisPopupReportPdf(report = {}, generatedAt = new Date(), brandingInput = {}) {
  const branding = normalizeBranding(brandingInput); const pages = createPages(report, generatedAt, branding);
  const objects = [null, '<< /Type /Catalog /Pages 2 0 R >>', null, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>'];
  const kids = []; let nextId = 5;
  pages.forEach((page, index) => {
    const pageId = nextId++, contentId = nextId++; kids.push(`${pageId} 0 R`);
    const stream = pageCommands(page, index + 1, pages.length, report, branding);
    objects[pageId] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 792 612] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`;
    objects[contentId] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
  });
  objects[2] = `<< /Type /Pages /Kids [${kids.join(' ')}] /Count ${pages.length} >>`;
  let pdf = '%PDF-1.4\n'; const offsets = [0];
  for (let id = 1; id < objects.length; id += 1) { offsets[id] = pdf.length; pdf += `${id} 0 obj\n${objects[id]}\nendobj\n`; }
  const xref = pdf.length; pdf += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objects.length; id += 1) pdf += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new Blob([pdf], { type: 'application/pdf' });
}
