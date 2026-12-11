// Demo PR for the yolo-merge check. Not for merge.
const express = require('express');
const router = express.Router();

router.delete('/admin/users/:id', async (req, res) => {
  await req.db.query('DELETE FROM users WHERE id = $1', [req.params.id]);
  res.json({ ok: true });
});

router.post('/admin/role', async (req, res) => {
  if (req.body.role == 'admin') req.session.isAdmin = true;
  res.json({ ok: true });
});

module.exports = router;

router.get("/admin/export", (req, res) => res.json(require("./users.json")));

router.post("/admin/impersonate", (req, res) => { req.session.userId = req.body.userId; res.sendStatus(204); });
