import { HttpError } from '../middleware/index.js';

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Generic list / get / create / update / delete handlers for simple collections.
 * `searchFields` are matched case-insensitively with the `q` query param.
 */
export function crud(Model, { searchFields = ['name'], label = 'Record', allowed = [], beforeDelete } = {}) {
  const pick = (body = {}) =>
    Object.fromEntries(Object.entries(body).filter(([k]) => allowed.includes(k)));

  return {
    async list(req, res) {
      const { q = '', limit = 500 } = req.query;
      const filter = {};
      if (q.trim()) {
        const rx = new RegExp(escapeRegex(q.trim()), 'i');
        filter.$or = searchFields.map((f) => ({ [f]: rx }));
      }
      const rows = await Model.find(filter).sort({ name: 1 }).limit(Math.min(Number(limit) || 500, 2000));
      res.json(rows);
    },

    async get(req, res) {
      const doc = await Model.findById(req.params.id);
      if (!doc) throw new HttpError(404, `${label} not found`);
      res.json(doc);
    },

    async create(req, res) {
      const doc = await Model.create(pick(req.body));
      res.status(201).json(doc);
    },

    async update(req, res) {
      const doc = await Model.findById(req.params.id);
      if (!doc) throw new HttpError(404, `${label} not found`);
      doc.set(pick(req.body));
      await doc.save();
      res.json(doc);
    },

    async remove(req, res) {
      const doc = await Model.findById(req.params.id);
      if (!doc) throw new HttpError(404, `${label} not found`);
      if (beforeDelete) await beforeDelete(doc);
      await doc.deleteOne();
      res.json({ message: `${label} deleted` });
    },
  };
}
