import { describe, expect, it } from 'vitest';
import { Hono } from 'hono';
import ExcelJS from 'exceljs';
import { renderBarChartPng, renderPieChartPng } from '../../lib/charts.js';
import {
  cellText,
  MAX_UPLOAD_BYTES,
  parseMultipartWorkbook,
  styleHeaderRow,
  workbookToBuffer,
} from '../../lib/excel.js';
import { globalErrorHandler } from '../../middleware/errorHandler.js';

describe('Programmatic SVG -> PNG chart rendering', () => {
  it('renders valid PNG buffers for bar charts with XML special characters', () => {
    const buf = renderBarChartPng('Scanners & <Areas>', [
      { label: 'FIIS', value: 120 },
      { label: 'FC', value: 45 },
      { label: 'FIEE', value: 80 },
    ]);

    const bytes = new Uint8Array(buf);
    expect(bytes.length).toBeGreaterThan(200);
    expect(Array.from(bytes.slice(0, 4))).toEqual([0x89, 0x50, 0x4e, 0x47]);
  });

  it('renders valid PNG buffers for pie charts including empty and single-slice states', () => {
    const emptyPie = renderPieChartPng('Estados Empty', []);
    const singlePie = renderPieChartPng('Estados Single', [{ label: 'Consumido', value: 50 }]);
    const multiPie = renderPieChartPng('Estados Multi', [
      { label: 'Consumido', value: 50 },
      { label: 'Sin consumir', value: 25 },
      { label: 'Dobleteado', value: 10 },
    ]);

    for (const buf of [emptyPie, singlePie, multiPie]) {
      const bytes = new Uint8Array(buf);
      expect(bytes.length).toBeGreaterThan(200);
      expect(Array.from(bytes.slice(0, 4))).toEqual([0x89, 0x50, 0x4e, 0x47]);
    }
  });
});

describe('ExcelJS workbook roundtrip and upload guardrails', () => {
  it('roundtrips styled workbooks and reads formulas, dates, and strings cleanly via cellText', async () => {
    const wb = new ExcelJS.Workbook();
    const sheet = wb.addWorksheet('TestSheet');
    const hRow = sheet.addRow(['CODIGO', 'FECHA', 'TOTAL']);
    styleHeaderRow(hRow, 3);
    sheet.addRow(['20201234A', new Date(Date.UTC(2026, 5, 15)), 42]);

    const buf = await workbookToBuffer(wb);
    const loaded = new ExcelJS.Workbook();
    await loaded.xlsx.load(buf as unknown as ArrayBuffer);

    const ws = loaded.getWorksheet('TestSheet')!;
    expect(cellText(ws.getRow(1).getCell(1))).toBe('CODIGO');
    expect(cellText(ws.getRow(2).getCell(1))).toBe('20201234A');
    expect(cellText(ws.getRow(2).getCell(2))).toBe('15/06/2026');
    expect(cellText(ws.getRow(2).getCell(3))).toBe('42');
  });

  it('rejects legacy OLE2 .xls binaries and files over 4 MB', async () => {
    const app = new Hono();
    app.onError(globalErrorHandler);
    app.post('/upload', async (c) => {
      const parsed = await parseMultipartWorkbook(c);
      return c.json({ rows: parsed.worksheet.rowCount });
    });

    const xlsForm = new FormData();
    xlsForm.append(
      'file',
      new File([new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1])], 'legacy.xls', {
        type: 'application/vnd.ms-excel',
      }),
    );
    const xlsRes = await app.request('/upload', { method: 'POST', body: xlsForm });
    expect(xlsRes.status).toBe(400);

    const bigForm = new FormData();
    bigForm.append(
      'file',
      new File([new Uint8Array(MAX_UPLOAD_BYTES + 1)], 'huge.xlsx', {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
    );
    const bigRes = await app.request('/upload', { method: 'POST', body: bigForm });
    expect(bigRes.status).toBe(413);
  });
});
