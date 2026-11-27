export const NUM_FIELDS = ['orderQty', 'checkedQty', 'qcPassQty', 'defectQty'];
export const isNum = (v) => v === '' || v == null || /^\d{1,9}$/.test(String(v).trim());
export const toN = (v) => (v === '' || v == null || !isNum(v) ? 0 : Number(v));

export function rowProblems(r) {
  const invalid = NUM_FIELDS.filter((f) => !isNum(r[f]));
  const all3 = [r.checkedQty, r.qcPassQty, r.defectQty].every((v) => v !== '' && v != null);
  const mismatch = all3 && invalid.length === 0 && toN(r.qcPassQty) + toN(r.defectQty) !== toN(r.checkedQty);
  return { invalid, mismatch, missingJob: !String(r.jobNo || '').trim() };
}
