import express from "express";
import { appendLog, getJobForUser, getLogs } from "../services/jobStore.js";
import { requireRunnerToken } from "../services/config.js";
import { requireUser } from "../services/session.js";
import { jobEvents } from "../services/events.js";

const router = express.Router();

router.post("/:id", requireRunnerToken, async (req, res, next) => {
  try {
    const logs = await appendLog(Number(req.params.id), req.body.line);
    return logs ? res.sendStatus(204) : res.sendStatus(404);
  } catch (error) { return next(error); }
});

router.get("/:id", requireUser, async (req, res, next) => {
  try {
    if (!await getJobForUser(Number(req.params.id), req.user.login)) return res.sendStatus(404);
    const logs = await getLogs(Number(req.params.id));
    return logs ? res.json(logs) : res.sendStatus(404);
  } catch (error) { return next(error); }
});

router.get("/:id/stream", requireUser, async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!await getJobForUser(id, req.user.login)) return res.sendStatus(404);
    res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" });
    res.write("retry: 3000\n\n");
    const send = (event) => res.write(`event: log\ndata: ${JSON.stringify(event)}\n\n`);
    const heartbeat = setInterval(() => res.write(": keepalive\n\n"), 20_000);
    jobEvents.on(`log:${id}`, send);
    req.on("close", () => { clearInterval(heartbeat); jobEvents.off(`log:${id}`, send); });
  } catch (error) { next(error); }
});

export default router;
