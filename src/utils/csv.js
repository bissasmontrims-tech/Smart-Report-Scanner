const esc = (v) => {
  let s = String(v ?? '');
  if (/^[=+\-@]/.test(s)) s = `'${s}`; // neutralise spreadsheet formula injection
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function recordsToCsv(records) {
  const head = ['Report Date', 'Import Timestamp', 'Job No', 'Buyer Name', 'Customer Name', 'Order Quantity', 'Checked Quantity', 'QC Pass Quantity', 'Defect Quantity', 'Imported By', 'Source File', 'Source Page'];
  const lines = records.map((r) => [r.reportDateDisplay, r.importTimestamp, r.jobNo, r.buyerName, r.customerName, r.orderQty, r.checkedQty, r.qcPassQty, r.defectQty, r.importedBy, r.sourceFile, r.sourcePage].map(esc).join(','));
  return '\uFEFF' + [head.join(','), ...lines].join('\r\n');
}

export function downloadText(name, text) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
