// Minimal, dependency-free PDF writer.
// Builds a simple multi-page text report (title + wrapped "Label: Value" lines)
// using core Helvetica fonts. No external packages required.

const PAGE_WIDTH = 612;   // Letter, points
const PAGE_HEIGHT = 792;
const MARGIN = 50;
const LINE_HEIGHT = 15;
const FONT_SIZE_BODY = 10;
const FONT_SIZE_TITLE = 16;
const FONT_SIZE_LABEL = 10;
const CHARS_PER_LINE = 96; // rough wrap width for Helvetica 10pt on a 512pt line

function escapePdfText(str) {
  return String(str == null ? '' : str)
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)')
    .replace(/\r/g, '')
    .replace(/[^\x20-\x7E\n]/g, (ch) => {
      // Replace non-latin1-printable chars (emoji, devanagari, etc.) safely
      return '?';
    });
}

function wrapText(text, width) {
  const words = String(text == null ? '' : text).split(/\s+/);
  const lines = [];
  let current = '';
  words.forEach((word) => {
    if (word.length > width) {
      // hard-break very long tokens
      let w = word;
      while (w.length > width) {
        lines.push((current + ' ' + w.slice(0, width)).trim());
        current = '';
        w = w.slice(width);
      }
      current = w;
      return;
    }
    const candidate = current ? current + ' ' + word : word;
    if (candidate.length > width) {
      lines.push(current);
      current = word;
    } else {
      current = candidate;
    }
  });
  if (current) lines.push(current);
  return lines.length ? lines : [''];
}

/**
 * Build a PDF buffer.
 * @param {string} title - Report title shown at the top of every page.
 * @param {Array<{label:string, value:string}|{divider:true}>} fields
 * @returns {Buffer}
 */
function buildPdf(title, fields) {
  // 1. Lay out all lines across pages first.
  const pages = []; // array of arrays of {text, size, bold}
  let currentPageLines = [];
  let y = PAGE_HEIGHT - MARGIN;

  function newPage() {
    if (currentPageLines.length) pages.push(currentPageLines);
    currentPageLines = [];
    y = PAGE_HEIGHT - MARGIN;
  }

  function pushLine(text, size, bold) {
    if (y < MARGIN + LINE_HEIGHT) newPage();
    currentPageLines.push({ text, size: size || FONT_SIZE_BODY, bold: !!bold });
    y -= (size ? size + 5 : LINE_HEIGHT);
  }

  pushLine(title, FONT_SIZE_TITLE, true);
  pushLine(' ', 6, false);

  fields.forEach((f) => {
    if (f.divider) {
      pushLine('------------------------------------------------------------', 9, false);
      return;
    }
    const label = f.label + ':';
    const valueLines = wrapText(f.value, CHARS_PER_LINE - label.length - 1);
    pushLine(label + ' ' + (valueLines[0] || ''), FONT_SIZE_LABEL, true);
    for (let i = 1; i < valueLines.length; i++) {
      pushLine('    ' + valueLines[i], FONT_SIZE_BODY, false);
    }
  });
  newPage();

  // 2. Build PDF objects.
  const objects = [];
  function addObject(str) {
    objects.push(str);
    return objects.length; // 1-based object number
  }

  const fontRegularNum = addObject(
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'
  );
  const fontBoldNum = addObject(
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>'
  );

  const pageObjNums = [];
  const contentObjNums = [];

  pages.forEach((lines) => {
    let content = 'BT\n';
    let cy = PAGE_HEIGHT - MARGIN;
    lines.forEach((line) => {
      const font = line.bold ? '/F2' : '/F1';
      content += `${font} ${line.size} Tf\n`;
      content += `1 0 0 1 ${MARGIN} ${cy} Tm\n`;
      content += `(${escapePdfText(line.text)}) Tj\n`;
      cy -= (line.size + 5);
    });
    content += 'ET';

    const streamObjNum = addObject(
      `<< /Length ${Buffer.byteLength(content, 'latin1')} >>\nstream\n${content}\nendstream`
    );
    contentObjNums.push(streamObjNum);
  });

  const pagesObjIndexPlaceholder = objects.length + 1;
  contentObjNums.forEach((contentNum, idx) => {
    const pageObjNum = addObject(
      `<< /Type /Page /Parent ${pagesObjIndexPlaceholder + pages.length} 0 R ` +
      `/MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] ` +
      `/Resources << /Font << /F1 ${fontRegularNum} 0 R /F2 ${fontBoldNum} 0 R >> >> ` +
      `/Contents ${contentNum} 0 R >>`
    );
    pageObjNums.push(pageObjNum);
  });

  const pagesObjNum = addObject(
    `<< /Type /Pages /Kids [${pageObjNums.map((n) => n + ' 0 R').join(' ')}] /Count ${pageObjNums.length} >>`
  );

  const catalogObjNum = addObject(
    `<< /Type /Catalog /Pages ${pagesObjNum} 0 R >>`
  );

  // 3. Assemble the file with correct byte offsets.
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((objStr, idx) => {
    offsets.push(Buffer.byteLength(pdf, 'latin1'));
    pdf += `${idx + 1} 0 obj\n${objStr}\nendobj\n`;
  });

  const xrefStart = Buffer.byteLength(pdf, 'latin1');
  let xref = `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    xref += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
  }
  pdf += xref;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogObjNum} 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;

  return Buffer.from(pdf, 'latin1');
}

module.exports = { buildPdf };
