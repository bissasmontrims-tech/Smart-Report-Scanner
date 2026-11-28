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

/**
 * Keep the OCR request below Vercel Hobby's 60-second function ceiling.
 * A single bounded request is more reliable than several long retries.
 */
export async function ocr(bytes, mime, pages = 1) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error('GEMINI_API_KEY is not set');

  // Flash-Lite is the default because this endpoint runs inside a 60s serverless
  // function. Set GEMINI_MODEL in Vercel only if a different model is required.
  const model = process.env.GEMINI_MODEL || 'gemini-2.5-flash-lite';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  const body = JSON.stringify({
    contents: [{ role: 'user', parts: [{ text: PROMPT(pages) }, { inlineData: { mimeType: mime, data: Buffer.from(bytes).toString('base64') } }] }],
    generationConfig: { temperature: 0, responseMimeType: 'application/json', responseSchema: SCHEMA },
  });

  const deadline = Date.now() + 45000;
  let lastErr = '';
  for (let attempt = 0; attempt < 2; attempt++) {
    const remaining = deadline - Date.now();
    if (remaining < 2500) break;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), remaining);
    let response;
    try {
      response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body,
        signal: controller.signal,
      });
    } catch (err) {
      if (err?.name === 'AbortError') {
        throw new Error(`Gemini OCR timed out after 45 seconds using ${model}. Try a smaller/clearer image or retry.`);
      }
      throw new Error(`Could not reach Gemini: ${err?.message || 'network error'}`);
    } finally {
      clearTimeout(timer);
    }

    if (response.ok) {
      const data = await response.json();
      const output = (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
      if (!output) throw new Error('Gemini returned no content (possibly blocked by safety filters)');
      try {
        const parsed = JSON.parse(output);
        if (!Array.isArray(parsed.rows)) throw new Error('Missing rows array');
        return parsed.rows;
      } catch {
        throw new Error('Gemini returned invalid OCR JSON. Please retry the image.');
      }
    }

    const details = (await response.text()).slice(0, 240);
    lastErr = `Gemini error ${response.status}: ${details}`;
    // Retry only transient capacity/rate-limit responses, and only if enough
    // of the 45-second budget remains. Do not retry bad keys or invalid input.
    if (![429, 500, 503].includes(response.status) || attempt === 1) break;
    if (Date.now() + 900 >= deadline) break;
    await sleep(900);
  }

  throw new Error(lastErr || `Gemini OCR could not finish within 45 seconds using ${model}.`);
}
