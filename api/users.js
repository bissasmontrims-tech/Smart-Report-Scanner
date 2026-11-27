import bcrypt from 'bcryptjs';
import { wrap, bad, HttpError } from './_lib/http.js';
import { adminName } from './_lib/auth.js';
import { nowStamp } from './_lib/config.js';
import { appendValues, updateValues, deleteRow, audit } from './_lib/sheets.js';
import { loadUsers, invalidateUsers } from './_lib/users.js';

const pub = (u) => ({ username: u.username, role: u.role, active: u.active, createdAt: u.createdAt });

export default wrap(async (req, res) => {
  if (req.method === 'GET') {
    const list = await loadUsers(true);
    return res.json({ users: list.map(pub), adminUsername: adminName() });
  }
  const b = req.body || {};
  if (req.method === 'POST') {
    const username = String(b.username || '').trim().toLowerCase();
    if (!/^[a-z0-9._-]{3,32}$/.test(username)) throw bad('Username: 3-32 chars (a-z, 0-9, . _ -)');
    if (username === adminName()) throw bad('That username is reserved');
    if (String(b.password || '').length < 8) throw bad('Password must be at least 8 characters');
    const list = await loadUsers(true);
    if (list.some((u) => u.username === username)) throw bad('Username already exists');
    const role = b.role === 'admin' ? 'admin' : 'user';
    await appendValues('_Users', [[username, bcrypt.hashSync(b.password, 12), role, 'TRUE', nowStamp()]]);
    invalidateUsers();
    await audit(req.user.username, 'user-create', { username, role });
    return res.json({ ok: true });
  }
  const list = await loadUsers(true);
  const target = String(b.username || req.query.username || '').toLowerCase();
  const u = list.find((x) => x.username === target);
  if (!u) throw new HttpError(404, 'User not found');
  if (req.method === 'PATCH') {
    const active = typeof b.active === 'boolean' ? b.active : u.active;
    let hash = u.hash;
    if (b.password) {
      if (String(b.password).length < 8) throw bad('Password must be at least 8 characters');
      hash = bcrypt.hashSync(b.password, 12);
    }
    await updateValues('_Users', `A${u.row}:E${u.row}`, [[u.username, hash, u.role, active ? 'TRUE' : 'FALSE', u.createdAt]]);
    invalidateUsers();
    await audit(req.user.username, 'user-update', { username: u.username, active, passwordReset: !!b.password });
    return res.json({ ok: true });
  }
  if (req.method === 'DELETE') {
    await deleteRow('_Users', u.row);
    invalidateUsers();
    await audit(req.user.username, 'user-delete', { username: u.username });
    return res.json({ ok: true });
  }
  throw new HttpError(405, 'Method not allowed');
}, { admin: true });
