import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import jobsRoute from "./api/routes/jobs.js";
import webhookRoute from "./api/routes/webhook.js";
import logsRoute from "./api/routes/logs.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(express.json());

app.use("/jobs", jobsRoute);
app.use("/webhook", webhookRoute);
app.use("/logs", logsRoute);

app.get("/", (req, res) => {
  res.sendFile(path.join(__dirname, "dashboard.html"));
});

app.listen(4000, () => console.log("Runxr API running on :4000"));
