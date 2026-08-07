import assert from "node:assert/strict";
import crypto from "node:crypto";
import test from "node:test";
import { config } from "../api/services/config.js";
import { normalizeBranch, validateGitHubRepository, verifyGitHubSignature } from "../api/services/security.js";

test("validates GitHub HMAC signatures", () => {
  config.webhookSecret = "test-secret";
  const payload = Buffer.from('{"hello":"runxr"}');
  const signature = `sha256=${crypto.createHmac("sha256", config.webhookSecret).update(payload).digest("hex")}`;
  assert.equal(verifyGitHubSignature(payload, signature), true);
  assert.equal(verifyGitHubSignature(payload, "sha256-not-valid"), false);
});

test("rejects non-GitHub and malformed repository URLs", () => {
  config.allowedOwners = new Set(["furyengi"]);
  assert.deepEqual(validateGitHubRepository("https://github.com/furyengi/runxr.git"), {
    owner: "furyengi", repository: "runxr", cloneUrl: "https://github.com/furyengi/runxr.git",
  });
  assert.equal(validateGitHubRepository("git@github.com:furyengi/runxr.git"), null);
  assert.equal(validateGitHubRepository("https://github.com/other/runxr.git"), null);
  assert.equal(validateGitHubRepository("https://example.com/furyengi/runxr.git"), null);
});

test("accepts safe branch refs only", () => {
  assert.equal(normalizeBranch("refs/heads/feature/runner-v1"), "feature/runner-v1");
  assert.equal(normalizeBranch("refs/heads/../../main"), null);
});
