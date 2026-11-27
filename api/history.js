import { wrap } from './_lib/http.js';
import { normalizeDate, isoToDisplay } from './_lib/config.js';
import { getValues } from './_lib/sheets.js';

export default wrap(async (req, res) => {
  const rows = await getValues('_History', 'A2:J');
  let list = rows.map((r) => {
    const d = normalizeDate(r[1]);
    return {
      submissionId: String(r[0] || ''), reportDate: d, reportDateDisplay: isoToDisplay(d), importTimestamp: String(r[2] || ''),
      section: String(r[3] || ''), sourceFiles: String(r[4] || ''), pages: Number(r[5]) || 0, rows: Number(r[6]) || 0,
      importedBy: String(r[7] || ''), processingStatus: String(r[8] || ''), saveStatus: String(r[9] || ''),
    };
  }).filter((h) => h.submissionId);
  const { section, reportDate, importDate, user } = req.query;
  if (req.user.role !== 'admin') list = list.filter((h) => h.importedBy === req.user.username);
  else if (user) list = list.filter((h) => h.importedBy.toLowerCase().includes(String(user).toLowerCase()));
  if (section) list = list.filter((h) => h.section === section);
  if (reportDate) list = list.filter((h) => h.reportDate === reportDate);
  if (importDate) list = list.filter((h) => h.importTimestamp.startsWith(importDate));
  list.reverse(); // newest first
  res.json({ history: list.slice(0, 1000), total: list.length });
});
