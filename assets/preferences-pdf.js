(() => {
  'use strict';

  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const scale = 2.5;
  const left = 36;
  const right = pageWidth - left;
  const colours = { ink: '#17231e', muted: '#52625a', accent: '#144b3c', line: '#dce5df', pale: '#e4eee7' };
  const fontFamily = 'Arial, "Microsoft JhengHei", "PingFang TC", "Noto Sans HK", "Noto Sans TC", sans-serif';

  function font(context, size, weight = 400) {
    context.font = `${weight} ${size}px ${fontFamily}`;
  }

  function wrap(context, text, maxWidth) {
    const units = text.match(/[\x21-\x7e]+|[^\x21-\x7e]/gu) ?? [];
    const lines = [];
    let line = '';
    for (const unit of units) {
      if (line && context.measureText(line + unit).width > maxWidth) {
        lines.push(line.trimEnd());
        line = unit.trimStart();
      } else {
        line += unit;
      }
    }
    if (line) lines.push(line);
    return lines;
  }

  function createPages(courses) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.ceil(pageWidth * scale);
    canvas.height = Math.ceil(pageHeight * scale);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('PDF canvas is unavailable.');
    context.scale(scale, scale);
    context.textBaseline = 'top';

    const codesAt = left + 66;
    const titleAt = left + 137;
    const titleWidth = 315;
    font(context, 10.25, 700);
    const rows = courses.map((course, position) => {
      const lines = wrap(context, course.title, titleWidth);
      return { course, rank: position + 1, lines, height: 25 + Math.max(0, lines.length - 1) * 12 };
    });
    const tableTop = 125;
    const tableBottom = pageHeight - 54;
    const sheets = [[]];
    let rowTop = tableTop;
    for (const row of rows) {
      if (rowTop + row.height > tableBottom) {
        sheets.push([]);
        rowTop = tableTop;
      }
      sheets.at(-1).push(row);
      rowTop += row.height;
    }

    const line = (y) => {
      context.strokeStyle = colours.line;
      context.lineWidth = 0.5;
      context.beginPath();
      context.moveTo(left, y);
      context.lineTo(right, y);
      context.stroke();
    };

    return sheets.map((sheet, pageIndex) => {
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, pageWidth, pageHeight);
      context.fillStyle = colours.accent;
      font(context, 11, 700);
      context.fillText('2027/28 聯招', left, 32);
      context.fillStyle = colours.ink;
      font(context, 23, 700);
      context.fillText('JUPAS 志願排序', left, 46);
      context.fillStyle = colours.muted;
      font(context, 10);
      context.fillText(`ICT 及生物相關課程  ·  共 ${courses.length} 個志願`, left, 73);

      context.fillStyle = colours.pale;
      context.fillRect(left, tableTop - 23, right - left, 23);
      context.fillStyle = colours.accent;
      font(context, 9, 700);
      context.fillText('志願', left + 8, tableTop - 16);
      context.fillText('聯招編號', codesAt, tableTop - 16);
      context.fillText('課程及院校', titleAt, tableTop - 16);
      context.textAlign = 'right';
      context.fillText('2026 LQ', right - 8, tableTop - 16);
      context.textAlign = 'left';

      let y = tableTop;
      for (const { course, rank, lines, height } of sheet) {
        context.fillStyle = colours.ink;
        font(context, 10.25, 700);
        context.fillText(String(rank), left + 8, y + 3);
        if (course.band) {
          context.fillStyle = colours.accent;
          font(context, 8);
          context.fillText(`Band ${course.band}`, left + 8, y + 15);
          context.fillStyle = colours.ink;
          font(context, 10.25, 700);
        }
        context.fillText(course.code, codesAt, y + 3);
        context.textAlign = 'right';
        context.fillText(String(course.lq ?? '—'), right - 8, y + 3);
        context.textAlign = 'left';
        lines.forEach((titleLine, index) => context.fillText(titleLine, titleAt, y + 3 + index * 12));
        context.fillStyle = colours.muted;
        font(context, 8.5);
        context.fillText(course.institution, titleAt, y + 3 + lines.length * 12);
        y += height;
        line(y);
      }

      const footerTop = pageHeight - 40;
      line(footerTop);
      context.fillStyle = colours.muted;
      font(context, 9);
      context.fillText('LQ 為 2026 年最佳五科總分的下四分位數', left, footerTop + 8);
      context.textAlign = 'right';
      context.fillText(`第 ${pageIndex + 1}／${sheets.length} 頁`, right, footerTop + 8);
      context.textAlign = 'left';

      const image = canvas.toDataURL('image/jpeg', 0.93).split(',')[1];
      return { jpeg: Uint8Array.from(atob(image), (byte) => byte.charCodeAt(0)), width: canvas.width, height: canvas.height };
    });
  }

  function pdfFromPages(pages) {
    const encoder = new TextEncoder();
    const chunks = [];
    const offsets = [0];
    let length = 0;

    function append(part) {
      const bytes = typeof part === 'string' ? encoder.encode(part) : part;
      chunks.push(bytes);
      length += bytes.byteLength;
    }

    function object(...parts) {
      offsets.push(length);
      append(`${offsets.length - 1} 0 obj\n`);
      parts.forEach(append);
      append('\nendobj\n');
    }

    // Each page uses one JPEG XObject and a content stream that scales it to A4.
    append('%PDF-1.4\n');
    append(new Uint8Array([37, 226, 227, 207, 211, 10]));
    object('<< /Type /Catalog /Pages 2 0 R >>');
    const references = pages.map((_, index) => `${3 + index * 3} 0 R`).join(' ');
    object(`<< /Type /Pages /Kids [${references}] /Count ${pages.length} >>`);
    pages.forEach(({ jpeg, width, height }, index) => {
      const page = 3 + index * 3;
      object(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth} ${pageHeight}] /Resources << /XObject << /Guide ${page + 1} 0 R >> >> /Contents ${page + 2} 0 R >>`);
      object(`<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.byteLength} >>\nstream\n`, jpeg, '\nendstream');
      const command = `q ${pageWidth} 0 0 ${pageHeight} 0 0 cm /Guide Do Q\n`;
      object(`<< /Length ${command.length} >>\nstream\n${command}endstream`);
    });
    const xref = length;
    append(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
    for (const offset of offsets.slice(1)) append(`${String(offset).padStart(10, '0')} 00000 n \n`);
    append(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    return new Blob(chunks, { type: 'application/pdf' });
  }

  window.downloadRankingPdf = function (courses) {
    if (!courses.length) return;
    const url = URL.createObjectURL(pdfFromPages(createPages(courses)));
    const download = document.createElement('a');
    download.href = url;
    download.download = 'JUPAS 2027 志願排序.pdf';
    document.body.append(download);
    download.click();
    download.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };
})();
