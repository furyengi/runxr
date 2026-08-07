import express from "express";
import { config } from "../services/config.js";
import { requireUser } from "../services/session.js";

const router = express.Router();

router.get("/status", requireUser, (_req, res) => {
  res.json({
    slack: Boolean(config.slackWebhookUrl),
    email: Boolean(config.resendApiKey && config.notificationEmail),
    emailRecipient: config.notificationEmail || null,
  });
});

export default router;
