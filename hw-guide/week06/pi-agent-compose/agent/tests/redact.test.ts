import assert from "node:assert/strict";
import test from "node:test";
import { redactText, redactValue } from "../dist/redact.js";

test("redactText masks Bearer tokens, sk keys, and inline secrets while preserving normal text", () => {
  const input =
    "Authorization: Bearer eyJhbGciOi.fake.token; key=sk-abc1234567890xyz; password=mysecret; text=什么是幂等";
  const redacted = redactText(input);

  assert.ok(!redacted.includes("eyJhbGciOi"));
  assert.ok(!redacted.includes("sk-abc1234567890xyz"));
  assert.ok(!redacted.includes("mysecret"));
  assert.ok(redacted.includes("Bearer [REDACTED]"));
  assert.ok(redacted.includes("sk-[REDACTED]"));
  assert.ok(redacted.includes("什么是幂等"));
});

test("redactValue recursively masks sensitive object keys while preserving numeric token usage", () => {
  const obj = {
    tenant: "demo",
    api_key: "sk-secret1234567890",
    access_token: "tok-secret-value",
    usage: {
      input_tokens: 209,
      output_tokens: 59,
      total_tokens: 268,
    },
    nested: {
      authorization: "Bearer secret-token",
      message: "ok",
    },
  };
  const sanitized = redactValue(obj);
  assert.equal(sanitized.tenant, "demo");
  assert.equal(sanitized.api_key, "[REDACTED]");
  assert.equal(sanitized.access_token, "[REDACTED]");
  assert.deepEqual(sanitized.usage, {
    input_tokens: 209,
    output_tokens: 59,
    total_tokens: 268,
  });
  assert.equal(sanitized.nested.authorization, "[REDACTED]");
  assert.equal(sanitized.nested.message, "ok");
});
