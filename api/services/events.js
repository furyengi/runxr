import { EventEmitter } from "node:events";

// A single self-hosted Runxr instance uses this bus to fan runner output out to
// authenticated dashboard clients. Persistent logs remain the source of truth.
export const jobEvents = new EventEmitter();
jobEvents.setMaxListeners(200);
