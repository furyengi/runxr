import express from "express";

const router = express.Router();
const logs = {};

router.post("/:id", (req, res) => {
  const id = req.params.id;
  if (!logs[id]) logs[id] = [];
  logs[id].push(req.body.line);
  res.sendStatus(200);
});

router.get("/:id", (req, res) => {
  res.json(logs[req.params.id] || []);
});

export default router;
