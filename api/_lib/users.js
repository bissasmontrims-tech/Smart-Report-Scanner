import { getValues } from './sheets.js';

let cache = null;
let at = 0;

export async function loadUsers(force = false) {
  if (!force && cache && Date.now() - at < 60000) return cache;
  const rows = await getValues('_Users', 'A2:E');
  cache = rows
    .map((r, i) => ({
      row: i + 2,
      username: String(r[0] || ''),
      hash: String(r[1] || ''),
      role: String(r[2] || 'user'),
      active: String(r[3]).toUpperCase() === 'TRUE',
      createdAt: String(r[4] || ''),
    }))
    .filter((u) => u.username);
  at = Date.now();
  return cache;
}
export const invalidateUsers = () => { cache = null; };
export async function findUser(name) {
  const list = await loadUsers();
  return list.find((u) => u.username.toLowerCase() === String(name).toLowerCase());
}
