import { wrap } from './_lib/http.js';
import { SECTIONS, getConfig } from './_lib/config.js';

export default wrap(async (req, res) => {
  res.json({ sections: SECTIONS, config: getConfig() });
});
