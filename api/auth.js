import { wrap, HttpError } from './_lib/http.js';
import { createSession, clearSession, getUser, verifyLogin } from './_lib/auth.js';

export default wrap(async (req, res) => {
  const action = req.query.action;
  if (action === 'login' && req.method === 'POST') {
    const { username, password } = req.body || {};
    const user = await verifyLogin(username, password);
    if (!user) {
      await new Promise((r) => setTimeout(r, 600));
      throw new HttpError(401, 'Invalid username or password');
    }
    await createSession(res, user);
    return res.json({ user });
  }
  if (action === 'logout' && req.method === 'POST') {
    clearSession(res);
    return res.json({ ok: true });
  }
  if (action === 'me' && req.method === 'GET') {
    const user = await getUser(req);
    return res.json({ user });
  }
  throw new HttpError(404, 'Not found');
}, { auth: false });
