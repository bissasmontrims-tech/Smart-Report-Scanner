import { wrap, bad, HttpError } from './_lib/http.js';
import { SECTIONS } from './_lib/config.js';
import { clearTabs, audit } from './_lib/sheets.js';

export default wrap(async (req, res) => {
  if (req.method !== 'POST') throw new HttpError(405, 'Method not allowed');
  if (req.body?.confirm !== 'CLEAR ALL') throw bad('Type CLEAR ALL to confirm');
  await clearTabs(SECTIONS); // rows 2+ of the 15 section tabs only; headers and other tabs untouched
  await audit(req.user.username, 'clear-all', { tabs: SECTIONS.length });
  res.json({ ok: true, cleared: SECTIONS.length });
}, { admin: true });
