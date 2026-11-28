
const PROMPT = (pages) => `
You are a precise OCR engine for a handwritten factory table named
"Quality Defect and Process Sigma Report".

Table columns:
Shift, Job No, Buyer, Customer Name, Order Qty,
Checked Qty, QC Pass Qty, Defect Qty.

This document has ${pages} page(s).
Extract EVERY data row, top to bottom, page by page.

RULES:
- Ignore Shift, titles, logos and headers.
- jobNo: copy exactly as written. Keep leading zeros.
- buyerName/customerName: copy text exactly. Do not translate.
- DITTO MARKS: If Buyer or Customer contains a ditto mark
  (〃, ", //, ‖, repeated ticks), return empty string
  and set the corresponding Ditto boolean to true.
- Never copy previous values yourself.
- All quantity fields must be integers.
- If unreadable, use null and list the field in uncertain.
- A dash or horizontal stroke in Defect Qty means 0.
- Never invent missing values.
- confidence must be between 0 and 1.
- page must be a 1-based page number.
- Extract every visible data row.

Return JSON only.
`;

const STR = {
  type: 'STRING',
  nullable: true
};

const INT = {
  type: 'INTEGER',
  nullable: true
};

const SCHEMA = {
  type: 'OBJECT',
  properties: {
    rows: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          page: { type: 'INTEGER' },
          jobNo: STR,
          buyerName: STR,
          customerName: STR,
          buyerDitto: { type: 'BOOLEAN' },
          customerDitto: { type: 'BOOLEAN' },
          orderQty: INT,
          checkedQty: INT,
          qcPassQty: INT,
          defectQty: INT,
          uncertain: {
            type: 'ARRAY',
            items: { type: 'STRING' }
          },
          confidence: { type: 'NUMBER' }
        },
        required: [
          'page',
          'jobNo',
          'buyerName',
          'customerName',
          'buyerDitto',
          'customerDitto',
          'orderQty',
          'checkedQty',
          'qcPassQty',
          'defectQty',
          'uncertain',
          'confidence'
        ]
      }
    }
  },
  required: ['rows']
};

const sleep = (ms) =>
  new Promise(resolve => setTimeout(resolve, ms));

/**
 * Gemini OCR
 * Updated model: gemini-3.5-flash-lite
 * Compatible with the existing OCR route.
 * Uses bounded retries to avoid Vercel timeout.
 */

export async function ocr(bytes, mime, pages = 1) {

  const key = process.env.GEMINI_API_KEY;

  if (!key) {
    throw new Error('GEMINI_API_KEY is not configured in Vercel.');
  }

  // IMPORTANT: Update GEMINI_MODEL in Vercel if it is already set.
  const model =
    process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';

  const url =
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;

  const base64 = Buffer.from(bytes).toString('base64');

  const body = {
    contents: [
      {
        role: 'user',
        parts: [
          {
            text: PROMPT(pages)
          },
          {
            inlineData: {
              mimeType: mime,
              data: base64
            }
          }
        ]
      }
    ],
    generationConfig: {
      temperature: 0,
      responseMimeType: 'application/json',
      responseSchema: SCHEMA,
      maxOutputTokens: 8192
    }
  };

  // Keep enough time for Vercel to return a proper response.
  const deadline = Date.now() + 42000;

  let lastError = '';

  for (let attempt = 0; attempt < 2; attempt++) {

    const remaining = deadline - Date.now();

    if (remaining < 2500) {
      break;
    }

    const controller = new AbortController();

    const timeout = Math.min(35000, remaining);

    const timer = setTimeout(
      () => controller.abort(),
      timeout
    );

    let response;

    try {

      response = await fetch(url, {
        method: 'POST',

        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': key
        },

        body: JSON.stringify(body),

        signal: controller.signal
      });

    } catch (err) {

      if (err?.name === 'AbortError') {
        throw new Error(
          `Gemini OCR timed out after ${timeout / 1000} seconds. Try a smaller or clearer image.`
        );
      }

      throw new Error(
        `Gemini connection failed: ${err?.message || 'Network error'}`
      );

    } finally {

      clearTimeout(timer);

    }

    if (response.ok) {

      let data;

      try {
        data = await response.json();
      } catch {
        throw new Error('Gemini returned invalid response JSON.');
      }

      const output = (
        data.candidates?.[0]?.content?.parts || []
      )
        .map(part => part.text || '')
        .join('');

      if (!output) {

        const reason =
          data.candidates?.[0]?.finishReason ||
          data.promptFeedback?.blockReason ||
          'Unknown reason';

        throw new Error(
          `Gemini returned no OCR content: ${reason}`
        );
      }

      let parsed;

      try {

        parsed = JSON.parse(output);

      } catch {

        throw new Error(
          'Gemini returned invalid OCR JSON. Please retry the image.'
        );

      }

      if (!parsed || !Array.isArray(parsed.rows)) {

        throw new Error(
          'Gemini OCR response does not contain a valid rows array.'
        );

      }

      return parsed.rows;
    }

    const details = (
      await response.text()
    ).slice(0, 500);

    lastError =
      `Gemini API error ${response.status}: ${details}`;

    // Retry only temporary errors.
    if (![429, 500, 502, 503, 504].includes(response.status)) {
      break;
    }

    if (attempt === 1) {
      break;
    }

    if (Date.now() + 1000 >= deadline) {
      break;
    }

    await sleep(1000);
  }

  throw new Error(
    lastError ||
    `Gemini OCR could not complete using ${model}.`
  );
}
