import type { Context } from 'hono';
import ExcelJS from 'exceljs';
import { AppError, BadRequestError } from '../db/errors.js';

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
export const MAX_EXCEL_ROWS = 5000;
export const XLSX_CONTENT_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export interface ParsedWorkbook {
  workbook: ExcelJS.Workbook;
  worksheet: ExcelJS.Worksheet;
  filename: string;
}

/**
 * Extracts text from an ExcelJS cell cleanly (equivalent to Apache POI DataFormatter).
 */
export function cellText(cell: ExcelJS.Cell | undefined | null): string {
  if (!cell) return '';
  const val = cell.value;
  if (val === null || val === undefined) return '';

  if (val instanceof Date) {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(val.getUTCDate())}/${pad(val.getUTCMonth() + 1)}/${val.getUTCFullYear()}`;
  }
  if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') {
    return String(val).trim();
  }
  if (typeof val === 'object') {
    if ('richText' in val && Array.isArray(val.richText)) {
      return val.richText.map((part) => part.text ?? '').join('').trim();
    }
    if ('result' in val && val.result !== undefined && val.result !== null) {
      if (val.result instanceof Date) {
        const d = val.result;
        const pad = (n: number) => String(n).padStart(2, '0');
        return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
      }
      return String(val.result).trim();
    }
    if ('text' in val && typeof val.text === 'string') {
      return val.text.trim();
    }
  }
  return String(cell.text ?? '').trim();
}

/**
 * Parses a multipart `file` upload into an ExcelJS Workbook with size and row-count caps.
 */
export async function parseMultipartWorkbook(c: Context): Promise<ParsedWorkbook> {
  const form = await c.req.parseBody();
  const fileEntry = form.file;

  if (!(fileEntry instanceof File)) {
    throw new BadRequestError('Debe subir un archivo Excel válido (.xlsx).');
  }
  if (fileEntry.size === 0) {
    throw new BadRequestError('El archivo Excel está vacío.');
  }
  if (fileEntry.size > MAX_UPLOAD_BYTES) {
    throw new AppError(413, 'El archivo excede el límite máximo de 4 MB.');
  }

  const arrayBuffer = await fileEntry.arrayBuffer();
  const buf = new Uint8Array(arrayBuffer);

  // Detect legacy OLE2 .xls header (D0 CF 11 E0)
  if (
    buf.length >= 4 &&
    buf[0] === 0xd0 &&
    buf[1] === 0xcf &&
    buf[2] === 0x11 &&
    buf[3] === 0xe0
  ) {
    throw new BadRequestError(
      'Formato .xls antiguo no soportado directamente. Conviértelo a .xlsx antes de subir.',
    );
  }

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(arrayBuffer);

  const worksheet = workbook.worksheets[0];
  if (!worksheet) {
    throw new BadRequestError('El archivo Excel no contiene hojas.');
  }
  if (worksheet.rowCount > MAX_EXCEL_ROWS + 1) {
    throw new BadRequestError(
      `El archivo supera el límite permitido de ${MAX_EXCEL_ROWS} filas.`,
    );
  }

  return {
    workbook,
    worksheet,
    filename: fileEntry.name || 'upload.xlsx',
  };
}

const THIN_BORDER: Partial<ExcelJS.Borders> = {
  top: { style: 'thin' },
  left: { style: 'thin' },
  bottom: { style: 'thin' },
  right: { style: 'thin' },
};

export function styleHeaderRow(
  row: ExcelJS.Row,
  colCount: number,
  options: { bgArgb?: string; fontArgb?: string; align?: 'center' | 'left' } = {},
): void {
  const bgArgb = options.bgArgb ?? 'FFD9E1F2';
  const fontArgb = options.fontArgb ?? 'FF000080';
  const align = options.align ?? 'center';

  for (let col = 1; col <= colCount; col++) {
    const cell = row.getCell(col);
    cell.font = { bold: true, color: { argb: fontArgb } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: bgArgb } };
    cell.border = THIN_BORDER;
    cell.alignment = { horizontal: align, vertical: 'middle' };
  }
}

export function styleDataRow(row: ExcelJS.Row, colCount: number): void {
  for (let col = 1; col <= colCount; col++) {
    row.getCell(col).border = THIN_BORDER;
  }
}

export function autoSizeWorksheet(sheet: ExcelJS.Worksheet, maxCol?: number): void {
  const cols = maxCol ?? sheet.columnCount;
  for (let c = 1; c <= cols; c++) {
    const column = sheet.getColumn(c);
    let maxLen = 10;
    column.eachCell({ includeEmpty: false }, (cell) => {
      const len = cellText(cell).length;
      if (len + 3 > maxLen) {
        maxLen = Math.min(55, len + 3);
      }
    });
    column.width = maxLen;
  }
}

export async function workbookToBuffer(workbook: ExcelJS.Workbook): Promise<Buffer> {
  const arrayBuf = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuf);
}

export function sendXlsxBuffer(c: Context, buffer: Buffer, filename: string): Response {
  return new Response(new Uint8Array(buffer), {
    status: 200,
    headers: {
      'Content-Type': XLSX_CONTENT_TYPE,
      'Content-Disposition': `attachment; filename=${filename}`,
    },
  });
}
