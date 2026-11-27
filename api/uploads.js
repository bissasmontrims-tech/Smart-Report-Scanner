import crypto from 'node:crypto';
import { wrap, bad, HttpError } from './_lib/http.js';
import { getConfig } from './_lib/config.js';
import { presignPut, headObject, deleteObject } from './_lib/storage.js';

export const safeUser = (u) => u.replace(/[^a-z0-9_-]/gi, '_');
const safeName = (n) => String(n || 'file').replace(/[^\w.\- ]/g, '_').slice(-80);

export default wrap(async (req, res) => {
  const cfg = getConfig();
  const action = req.query.action;
  if (req.method !== 'POST') throw new HttpError(405, 'Method not allowed');

  if (action === 'create') {
    const files = req.body?.files;
    if (!Array.isArray(files) || !files.length || files.length > 50) throw bad('Provide 1-50 files per request');
    const prefix = `uploads/${safeUser(req.user.username)}/${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
    const uploads = [];
    for (const [i, f] of files.entries()) {
      if (!cfg.allowedTypes.includes(f.type)) throw bad(`File type not allowed: ${f.type || 'unknown'}`);
      if (!Number.isFinite(f.size) || f.size <= 0 || f.size > cfg.maxFileMB * 1024 * 1024) throw bad(`File too large (max ${cfg.maxFileMB} MB)`);
      const key = `${prefix}/${i}-${safeName(f.name)}`;
      uploads.push({ index: i, key, contentType: f.type, url: await presignPut(key, f.type) });
    }
    return res.json({ uploads });
  }

  if (action === 'complete') {
    const keys = req.body?.keys;
    if (!Array.isArray(keys) || !keys.length || keys.length > 50) throw bad('Provide 1-50 keys');
    const own = `uploads/${safeUser(req.user.username)}/`;
    const results = [];
    for (const key of keys) {
      if (typeof key !== 'string' || !key.startsWith(own)) throw new HttpError(403, 'Invalid upload key');
      const h = await headObject(key);
      if (!h) { results.push({ key, ok: false, error: 'Not found in storage' }); continue; }
      if (h.size > cfg.maxFileMB * 1024 * 1024) { await deleteObject(key); results.push({ key, ok: false, error: 'Too large' }); continue; }
      results.push({ key, ok: true, size: h.size });
    }
    return res.json({ results });
  }
  throw new HttpError(404, 'Not found');
});
