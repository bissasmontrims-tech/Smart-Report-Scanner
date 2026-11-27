import { getUser } from './auth.js';

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export const bad = (m) => new HttpError(400, m);

export function wrap(handler, { auth = true, admin = false } = {}) {
  return async (req, res) => {
    try {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        const o = req.headers.origin;
        if (o) {
          let h; try { h = new URL(o).host; } catch { /* ignore */ }
          if (h !== req.headers.host) throw new HttpError(403, 'Cross-origin request blocked');
        }
      }
      if (auth) {
        const user = await getUser(req);
        if (!user) throw new HttpError(401, 'Please sign in');
        if (admin && user.role !== 'admin') throw new HttpError(403, 'Admin access required');
        req.user = user;
      }
      await handler(req, res);
    } catch (e) {
      if (!(e instanceof HttpError)) console.error(e);
      const status = e.status || 500;
      res.status(status).json({ error: status === 500 ? `Server error: ${String(e.message || e).slice(0, 300)}` : e.message });
    }
  };
}
