const encoder = new TextEncoder();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function write16(view: DataView, offset: number, value: number): void {
  view.setUint16(offset, value, true);
}

function write32(view: DataView, offset: number, value: number): void {
  view.setUint32(offset, value >>> 0, true);
}

function dosDateTime(date: Date): { date: number; time: number } {
  const year = Math.max(1980, date.getFullYear());
  return {
    date: ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
    time: (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2),
  };
}

type ZipEntry = { name: string; data: Uint8Array };

/** A tiny ZIP writer using the STORE method. This keeps XLSX export dependency-free. */
function createZip(entries: ZipEntry[]): Blob {
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let localOffset = 0;
  const stamp = dosDateTime(new Date());

  for (const entry of entries) {
    const name = encoder.encode(entry.name);
    const crc = crc32(entry.data);
    const localHeader = new Uint8Array(30);
    const localView = new DataView(localHeader.buffer);
    write32(localView, 0, 0x04034b50);
    write16(localView, 4, 20);
    write16(localView, 6, 0x0800);
    write16(localView, 8, 0);
    write16(localView, 10, stamp.time);
    write16(localView, 12, stamp.date);
    write32(localView, 14, crc);
    write32(localView, 18, entry.data.length);
    write32(localView, 22, entry.data.length);
    write16(localView, 26, name.length);
    write16(localView, 28, 0);
    localParts.push(localHeader, name, entry.data);

    const centralHeader = new Uint8Array(46);
    const centralView = new DataView(centralHeader.buffer);
    write32(centralView, 0, 0x02014b50);
    write16(centralView, 4, 20);
    write16(centralView, 6, 20);
    write16(centralView, 8, 0x0800);
    write16(centralView, 10, 0);
    write16(centralView, 12, stamp.time);
    write16(centralView, 14, stamp.date);
    write32(centralView, 16, crc);
    write32(centralView, 20, entry.data.length);
    write32(centralView, 24, entry.data.length);
    write16(centralView, 28, name.length);
    write16(centralView, 30, 0);
    write16(centralView, 32, 0);
    write16(centralView, 34, 0);
    write16(centralView, 36, 0);
    write32(centralView, 38, 0);
    write32(centralView, 42, localOffset);
    centralParts.push(centralHeader, name);
    localOffset += localHeader.length + name.length + entry.data.length;
  }

  const centralSize = centralParts.reduce((total, part) => total + part.length, 0);
  const end = new Uint8Array(22);
  const endView = new DataView(end.buffer);
  write32(endView, 0, 0x06054b50);
  write16(endView, 4, 0);
  write16(endView, 6, 0);
  write16(endView, 8, entries.length);
  write16(endView, 10, entries.length);
  write32(endView, 12, centralSize);
  write32(endView, 16, localOffset);
  write16(endView, 20, 0);

  return new Blob([...localParts, ...centralParts, end], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

function xmlEscape(value: unknown): string {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function columnName(index: number): string {
  let value = index + 1;
  let name = '';
  while (value > 0) {
    const remainder = (value - 1) % 26;
    name = String.fromCharCode(65 + remainder) + name;
    value = Math.floor((value - 1) / 26);
  }
  return name;
}

export type XlsxOptions = {
  sheetName?: string;
  rows: unknown[][];
  columnWidths?: number[];
  headerRow?: number;
  freezeRows?: number;
  /** Brand colour for title/header cells, as 6 hex digits without "#". */
  accent?: string;
  /** Page orientation of the printed sheet. Defaults to landscape when there are more than 7 columns. */
  orientation?: 'portrait' | 'landscape';
  /** Short signature text (e.g. "مسئول شهرستان: نام") printed at the bottom of every page. */
  footerNote?: string;
  /** ردیف عنوان گروه (هدر دوطبقه) درست بالای `headerRow`؛ مثل هدر استایل می‌گیرد و در هر صفحهٔ چاپ تکرار می‌شود. */
  groupRow?: number;
  /** ادغام‌های اضافه؛ شمارهٔ ردیف از ۱ و شمارهٔ ستون از ۰ شروع می‌شود. */
  extraMerges?: { fromRow: number; fromColumn: number; toRow: number; toColumn: number }[];
};

function safeHex(value: string | undefined, fallback: string): string {
  return value && /^[0-9a-fA-F]{6}$/.test(value) ? value.toUpperCase() : fallback;
}

/** Lightens a colour towards white (amount 0..1). */
function tint(hex: string, amount: number): string {
  const channel = (offset: number) => {
    const base = parseInt(hex.slice(offset, offset + 2), 16);
    return Math.round(base + (255 - base) * amount).toString(16).padStart(2, '0');
  };
  return `${channel(0)}${channel(2)}${channel(4)}`.toUpperCase();
}

/**
 * Creates a formatted, right-to-left XLSX workbook without runtime dependencies.
 * Rows before `headerRow` are report meta rows (row 1 is the title); rows after it are data.
 * Numbers are written as real numeric cells so teachers can sort, filter and calculate in Excel.
 */
export function createXlsx({
  sheetName = 'فهرست',
  rows,
  columnWidths = [],
  headerRow = 1,
  freezeRows = headerRow,
  accent,
  orientation,
  footerNote,
  groupRow,
  extraMerges = [],
}: XlsxOptions): Blob {
  const safeSheetName = sheetName.replace(/[\\/?*:[\]]/g, ' ').trim().slice(0, 31) || 'Sheet1';
  const maxColumns = Math.max(1, ...rows.map((row) => row.length));
  const maxRows = Math.max(1, rows.length);
  const lastColumn = columnName(maxColumns - 1);
  const main = safeHex(accent, '17365D');
  const soft = tint(main, 0.88);
  const zebra = tint(main, 0.96);
  // Style ids: 0 text, 1 title, 2 meta, 3 header, 4 data, 5 data (zebra), 6 number, 7 number (zebra)
  const sheetRows = rows.map((row, rowIndex) => {
    const isTitle = rowIndex === 0;
    const isHeader = rowIndex + 1 === headerRow || rowIndex + 1 === groupRow;
    const isMeta = !isTitle && !isHeader && rowIndex + 1 < headerRow;
    const zebraRow = rowIndex % 2 === 0;
    const cells = row.map((value, columnIndex) => {
      const address = `${columnName(columnIndex)}${rowIndex + 1}`;
      const isNumber = typeof value === 'number' && Number.isFinite(value);
      const isData = !isTitle && !isHeader && !isMeta;
      const style = isTitle ? 1 : isHeader ? 3 : isMeta ? 2 : isNumber ? (zebraRow ? 7 : 6) : (zebraRow ? 5 : 4);
      if (isNumber && isData) return `<c r="${address}" s="${style}"><v>${value}</v></c>`;
      const text = xmlEscape(value);
      return `<c r="${address}" s="${style}" t="inlineStr"><is><t xml:space="preserve">${text}</t></is></c>`;
    }).join('');
    // سلول‌های چندخطی (مثل «مقدار» درس) ارتفاع ردیف را متناسب با تعداد خط بالا می‌برند.
    const lines = isTitle || isHeader || isMeta ? 1 : Math.max(1, ...row.map((value) => (typeof value === 'string' ? value.split('\n').length : 1)));
    const height = isTitle ? 34 : isHeader ? (groupRow === undefined ? 36 : 28) : isMeta ? 24 : Math.min(300, Math.max(26, lines * 14 + 8));
    return `<row r="${rowIndex + 1}" ht="${height}" customHeight="1">${cells}</row>`;
  }).join('');
  const widths = Array.from({ length: maxColumns }, (_, index) => {
    const fallback = index === 0 ? 8 : 18;
    const width = Math.max(7, Math.min(40, columnWidths[index] ?? fallback));
    return `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`;
  }).join('');
  const hasData = rows.length > headerRow;
  const autoFilter = hasData ? `<autoFilter ref="A${headerRow}:${lastColumn}${maxRows}"/>` : '';
  const pane = freezeRows > 0
    ? `<pane ySplit="${freezeRows}" topLeftCell="A${freezeRows + 1}" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A${freezeRows + 1}" sqref="A${freezeRows + 1}"/>`
    : '';
  const merges: string[] = [];
  if (maxColumns > 1) {
    rows.forEach((row, rowIndex) => {
      if (rowIndex + 1 < headerRow && row.length === 1) merges.push(`<mergeCell ref="A${rowIndex + 1}:${lastColumn}${rowIndex + 1}"/>`);
    });
  }
  for (const range of extraMerges) {
    merges.push(`<mergeCell ref="${columnName(range.fromColumn)}${range.fromRow}:${columnName(range.toColumn)}${range.toRow}"/>`);
  }
  const mergeXml = merges.length ? `<mergeCells count="${merges.length}">${merges.join('')}</mergeCells>` : '';
  const pageOrientation = orientation ?? (maxColumns > 7 ? 'landscape' : 'portrait');
  const quotedSheet = `'${safeSheetName.replaceAll("'", "''")}'`;
  const definedNames = [
    hasData ? `<definedName name="_xlnm._FilterDatabase" localSheetId="0" hidden="1">${xmlEscape(quotedSheet)}!$A$${headerRow}:$${lastColumn}$${maxRows}</definedName>` : '',
    `<definedName name="_xlnm.Print_Titles" localSheetId="0">${xmlEscape(quotedSheet)}!$${groupRow ?? headerRow}:$${headerRow}</definedName>`,
  ].join('');
  const font = (extra: string) => `<font>${extra}<name val="Tahoma"/><family val="2"/><charset val="178"/></font>`;
  const align = (horizontal: string, wrap = true) => `<alignment horizontal="${horizontal}" vertical="center"${wrap ? ' wrapText="1"' : ''} readingOrder="2"/>`;
  const xf = (fontId: number, fillId: number, horizontal: string) => `<xf numFmtId="0" fontId="${fontId}" fillId="${fillId}" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1">${align(horizontal)}</xf>`;
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="4">${font('<sz val="10"/>')}${font(`<b/><sz val="16"/><color rgb="FFFFFFFF"/>`)}${font(`<b/><sz val="10"/><color rgb="FF${main}"/>`)}${font('<b/><sz val="10"/><color rgb="FFFFFFFF"/>')}</fonts><fills count="5"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF${main}"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FF${soft}"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FF${zebra}"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFD5DDE7"/></left><right style="thin"><color rgb="FFD5DDE7"/></right><top style="thin"><color rgb="FFD5DDE7"/></top><bottom style="thin"><color rgb="FFD5DDE7"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="8">${xf(0, 0, 'right')}${xf(1, 2, 'center')}${xf(2, 3, 'right')}${xf(3, 2, 'center')}${xf(0, 0, 'right')}${xf(0, 4, 'right')}${xf(0, 0, 'center')}${xf(0, 4, 'center')}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

  const xmlHead = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const files: ZipEntry[] = [
    { name: '[Content_Types].xml', data: encoder.encode(`${xmlHead}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/><Override PartName="/docProps/app.xml" ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/></Types>`) },
    { name: '_rels/.rels', data: encoder.encode(`${xmlHead}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties" Target="docProps/app.xml"/></Relationships>`) },
    { name: 'docProps/core.xml', data: encoder.encode(`${xmlHead}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${xmlEscape(String(rows[0]?.[0] ?? safeSheetName))}</dc:title><dc:creator>مدیریت مکاتب</dc:creator><dcterms:created xsi:type="dcterms:W3CDTF">${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}</dcterms:created></cp:coreProperties>`) },
    { name: 'docProps/app.xml', data: encoder.encode(`${xmlHead}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>Maktab Management</Application></Properties>`) },
    { name: 'xl/workbook.xml', data: encoder.encode(`${xmlHead}<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets><sheet name="${xmlEscape(safeSheetName)}" sheetId="1" r:id="rId1"/></sheets><definedNames>${definedNames}</definedNames><calcPr calcId="191029"/></workbook>`) },
    { name: 'xl/_rels/workbook.xml.rels', data: encoder.encode(`${xmlHead}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`) },
    { name: 'xl/styles.xml', data: encoder.encode(styles) },
    { name: 'xl/worksheets/sheet1.xml', data: encoder.encode(`${xmlHead}<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0" rightToLeft="1" showGridLines="0" zoomScale="100" tabSelected="1">${pane}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="26"/><cols>${widths}</cols><sheetData>${sheetRows}</sheetData>${autoFilter}${mergeXml}<printOptions horizontalCentered="1"/><pageMargins left="0.3" right="0.3" top="0.5" bottom="0.6" header="0.2" footer="0.25"/><pageSetup paperSize="9" orientation="${pageOrientation}" fitToWidth="1" fitToHeight="0"/><headerFooter><oddFooter>${footerNote?.trim() ? `&amp;R ${xmlEscape(footerNote.trim().slice(0, 120).replaceAll('&', '&&'))}` : ''}&amp;Cصفحه &amp;P از &amp;N</oddFooter></headerFooter></worksheet>`) },
  ];
  return createZip(files);
}
