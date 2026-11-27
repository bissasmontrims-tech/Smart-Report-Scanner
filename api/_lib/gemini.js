const PROMPT = (pages) => `You are a precise OCR engine for a handwritten factory table named "Quality Defect and Process Sigma Report".
Table columns: Shift, Job No, Buyer, Customer Name, Order Qty, Checked Qty, QC Pass Qty, Defect Qty.
This document has ${pages} page(s). Extract EVERY data row, top to bottom, page by page.

Rules:
- Ignore the Shift column, titles, logos, headers and anything that is not a data row.
- jobNo: copy exactly as written, as TEXT (keep leading zeros, never reformat or add characters).
- buyerName / customerName: text as written (uppercase is fine, do not translate or correct spelling).
- DITTO MARKS: if the Buyer or Customer cell contains a ditto mark (〃, ", //, ‖, repeated tick marks or any clear "same as above" notation), set that name to "" and set buyerDitto / customerDitto to true. NEVER copy the previous value yourself.
- orderQty, checkedQty, qcPassQty, defectQty: integers without separators. If a value is unreadable use null and list the field in "uncertain".
- defectQty: a dash, a long horizontal stroke or a vertical bar-like mark in the Defect column means 0.
- Never invent or guess missing values. If unsure about a field, still give your best reading but list it in "uncertain".
- uncertain: any of "jobNo","buyerName","customerName","orderQty","checkedQty","qcPassQty","defectQty".
- confidence: 0..1 for the whole row.
- page: 1-based page number inside THIS document where the row appears.
Return JSON only.`;

const STR = { type: 'STRING', nullable: true };
const INT = { type: 'INTEGER', nullable: true };
const SCHEMA = {
  type: 'OBJECT',
  properties: {
    rows: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          page: { type: 'INTEGER' },
          jobNo: STR, buyerName: STR, customerName: STR,
          buyerDitto: { type: 'BOOLEAN' }, customerDitto: { type: 'BOOLEAN' },
          orderQty: INT, checkedQty: INT, qcPassQty: INT, defectQty: INT,
          uncertain: { type: 'ARRAY', items: { type: 'STRING' } },
          confidence: { type: 'NUMBER' },
        },
        required: ['jobNo', 'buyerName', 'customerName', 'buyerDitto', 'customerDitto', 'orderQty', 'checkedQty', 'qcPassQty', 'defectQty', 'uncertain', 'confidence', 'page'],
      },
    },
  },
  required: ['rows'],
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function ocr(bytes, mime, pages = 1) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('GEMINI_API_KEY is not set');
  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const body = JSON.stringify({
    contents: [{ role: 'user', parts: [{ text: PROMPT(pages) }, { inlineData: { mimeType: mime, data: Buffer.from(bytes).toString('base64') } }] }],
    generationConfig: { temperature: 0, responseMimeType: 'application/json', responseSchema: SCHEMA },
  });
  let lastErr;
  for (let attempt = 0; attempt < 3; attempt++) {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body });
    if (r.ok) {
      const j = await r.json();
      const text = (j.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
      if (!text) throw new Error('Gemini returned no content (possibly blocked)');
      try { return JSON.parse(text).rows || []; } catch { throw new Error('Gemini returned invalid JSON'); }
    }
    lastErr = `Gemini error ${r.status}: ${(await r.text()).slice(0, 160)}`;
    if ([429, 500, 503].includes(r.status) && attempt < 2) { await sleep(1500 * (attempt + 1)); continue; }
    break;
  }
  throw new Error(lastErr);
}
