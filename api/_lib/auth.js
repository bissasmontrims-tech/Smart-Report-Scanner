import { SignJWT, jwtVerify } from 'jose';
import bcrypt from 'bcryptjs';
import { findUser } from './users.js';

const COOKIE = 'srs_session';
const TTL = 60 * 60 * 12;

export const adminName = () => (process.env.ADMIN_USERNAME || 'admin').trim().toLowerCase();

function secretKey() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error('SESSION_SECRET must be set (32+ characters)');
  return new TextEncoder().encode(s);
}

function parseCookies(header) {
  const out = {};
  header.split(';').forEach((p) => {
    const i = p.indexOf('=');
    if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim());
  });
  return out;
}

const secureFlag = () => (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== 'development' ? '; Secure' : '');

export async function createSession(res, user) {
  const token = await new SignJWT({ u: user.username })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(`${TTL}s`)
    .sign(secretKey());
  res.setHeader('Set-Cookie', `${COOKIE}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${TTL}${secureFlag()}`);
}

export function clearSession(res) {
  res.setHeader('Set-Cookie', `${COOKIE}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0${secureFlag()}`);
}

// Role is NEVER read from the token: it is re-derived server-side on every request.
export async function getUser(req) {
  const token = parseCookies(req.headers.cookie || '')[COOKIE];
  if (!token) return null;
  let payload;
  try { ({ payload } = await jwtVerify(token, secretKey())); } catch { return null; }
  const name = String(payload.u || '');
  if (!name) return null;
  if (name === adminName()) return { username: name, role: 'admin' };
  const u = await findUser(name);
  if (!u || !u.active) return null;
  return { username: u.username, role: u.role === 'admin' ? 'admin' : 'user' };
}

export async function verifyLogin(username, password) {
  const name = String(username || '').trim().toLowerCase();
  const pw = String(password || '');
  if (!name || !pw || pw.length > 200) return null;
  if (name === adminName()) {
    const h = process.env.ADMIN_PASSWORD_HASH;
    return h && (await bcrypt.compare(pw, h)) ? { username: name, role: 'admin' } : null;
  }
  const u = await findUser(name);
  if (u && u.active && (await bcrypt.compare(pw, u.hash))) return { username: u.username, role: u.role === 'admin' ? 'admin' : 'user' };
  return null;
}
