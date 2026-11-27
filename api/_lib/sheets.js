import { google } from 'googleapis';
import { SECTIONS, HEADERS, nowStamp } from './config.js';

const TABS = {};
for (const s of SECTIONS) TABS[s] = { headers: HEADERS, dateCols: [0], textCols: [1, 2, 3, 4, 9, 10, 12, 13] };
TABS._History = {
  headers: ['Submission ID', 'Report Date', 'Import Timestamp', 'Section', 'Source Files', 'Images/Pages', 'Rows', 'Imported By', 'Processing Status', 'Save Status'],
  dateCols: [1], textCols: [0, 2, 3, 4, 7, 8, 9],
};
TABS._Audit = { headers: ['Timestamp', 'User', 'Action', 'Details'], dateCols: [], textCols: [0, 1, 2, 3] };
TABS._Users = { headers: ['Username', 'Password Hash', 'Role', 'Active', 'Created At'], dateCols: [], textCols: [0, 1, 2, 3, 4] };

let sheets = null;
let sheetIds = null;
let ensuring = null;

const sid = () => {
  if (!process.env.GOOGLE_SHEET_ID) throw new Error('GOOGLE_SHEET_ID is not set');
  return process.env.GOOGLE_SHEET_ID;
};
const q = (tab) => `'${tab.replace(/'/g, "''")}'`;

function client() {
  if (!sheets) {
    if (!process.env.GOOGLE_SERVICE_ACCOUNT_JSON) throw new Error('GOOGLE_SERVICE_ACCOUNT_JSON is not set');
    const c = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON);
    const auth = new google.auth.JWT({
      email: c.client_email,
      key: String(c.private_key).replace(/\\n/g, '\n'),
      scopes: ['https://www.googleapis.com/auth/spreadsheets'],
    });
    sheets = google.sheets({ version: 'v4', auth });
  }
  return sheets;
}

export async function ensure() {
  if (sheetIds) return;
  if (!ensuring) ensuring = doEnsure().finally(() => { ensuring = null; });
  await ensuring;
}

async function doEnsure() {
  const s = client();
  const spreadsheetId = sid();
  const meta = await s.spreadsheets.get({ spreadsheetId, fields: 'sheets.properties(sheetId,title)' });
  const ids = {};
  for (const sh of meta.data.sheets) ids[sh.properties.title] = sh.properties.sheetId;

  const missing = Object.keys(TABS).filter((t) => !(t in ids));
  if (missing.length) {
    const r = await s.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: { requests: missing.map((title) => ({ addSheet: { properties: { title, gridProperties: { frozenRowCount: 1 } } } })) },
    });
    r.data.replies.forEach((rep, i) => { ids[missing[i]] = rep.addSheet.properties.sheetId; });

    const requests = [];
    for (const n of missing) {
      const t = TABS[n];
      const sheetId = ids[n];
      requests.push({
        repeatCell: {
          range: { sheetId, startRowIndex: 0, endRowIndex: 1 },
          cell: { userEnteredFormat: { textFormat: { bold: true, foregroundColor: { red: 1, green: 1, blue: 1 } }, backgroundColor: { red: 0.12, green: 0.23, blue: 0.54 } } },
          fields: 'userEnteredFormat(textFormat,backgroundColor)',
        },
      });
      for (const c of t.dateCols) {
        requests.push({ repeatCell: { range: { sheetId, startRowIndex: 1, startColumnIndex: c, endColumnIndex: c + 1 }, cell: { userEnteredFormat: { numberFormat: { type: 'DATE', pattern: 'dd/mm/yy' } } }, fields: 'userEnteredFormat.numberFormat' } });
      }
      for (const c of t.textCols) {
        requests.push({ repeatCell: { range: { sheetId, startRowIndex: 1, startColumnIndex: c, endColumnIndex: c + 1 }, cell: { userEnteredFormat: { numberFormat: { type: 'TEXT', pattern: '@' } } }, fields: 'userEnteredFormat.numberFormat' } });
      }
    }
    await s.spreadsheets.batchUpdate({ spreadsheetId, requestBody: { requests } });
  }

  // write header row where A1 is empty (new tabs or existing empty tabs)
  const names = Object.keys(TABS);
  const got = await s.spreadsheets.values.batchGet({ spreadsheetId, ranges: names.map((n) => `${q(n)}!A1:A1`) });
  const need = names.filter((n, i) => !got.data.valueRanges[i].values?.[0]?.[0]);
  if (need.length) {
    await s.spreadsheets.values.batchUpdate({
      spreadsheetId,
      requestBody: { valueInputOption: 'RAW', data: need.map((n) => ({ range: `${q(n)}!A1`, values: [TABS[n].headers] })) },
    });
  }
  sheetIds = ids;
}

export async function getValues(tab, range = 'A2:Z') {
  await ensure();
  const r = await client().spreadsheets.values.get({
    spreadsheetId: sid(), range: `${q(tab)}!${range}`, valueRenderOption: 'UNFORMATTED_VALUE',
  });
  return r.data.values || [];
}

// RAW => strings stay strings (Job No remains text), numbers stay numbers (date serials).
export async function appendValues(tab, rows) {
  await ensure();
  const r = await client().spreadsheets.values.append({
    spreadsheetId: sid(), range: `${q(tab)}!A1`, valueInputOption: 'RAW', insertDataOption: 'INSERT_ROWS',
    requestBody: { values: rows },
  });
  const m = String(r.data.updates?.updatedRange || '').match(/!A(\d+):/);
  return m ? Number(m[1]) : null; // first row number written
}

export async function updateValues(tab, a1, rows) {
  await ensure();
  await client().spreadsheets.values.update({
    spreadsheetId: sid(), range: `${q(tab)}!${a1}`, valueInputOption: 'RAW', requestBody: { values: rows },
  });
}

export async function deleteRow(tab, rowNumber) {
  await ensure();
  await client().spreadsheets.batchUpdate({
    spreadsheetId: sid(),
    requestBody: { requests: [{ deleteDimension: { range: { sheetId: sheetIds[tab], dimension: 'ROWS', startIndex: rowNumber - 1, endIndex: rowNumber } } }] },
  });
}

export async function clearTabs(tabs) {
  await ensure();
  await client().spreadsheets.values.batchClear({
    spreadsheetId: sid(), requestBody: { ranges: tabs.map((t) => `${q(t)}!A2:Z`) },
  });
}

export async function audit(user, action, details) {
  try {
    await appendValues('_Audit', [[nowStamp(), user, action, typeof details === 'string' ? details : JSON.stringify(details)]]);
  } catch (e) { console.error('audit failed', e.message); }
}
