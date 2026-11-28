import test from "node:test";
import assert from "node:assert/strict";
import { validateDiyaPayload, validateWishPayload } from "../backend/validation.mjs";

const key = "123e4567-e89b-42d3-a456-426614174000";

test("accepts a diya submission with no location", () => {
  const result = validateDiyaPayload({ idempotencyKey: key });
  assert.equal(result.valid, true);
  assert.deepEqual(result.value, { idempotencyKey: key, city: null, state: null });
});

test("normalizes city and state and accepts Unicode names", () => {
  const result = validateDiyaPayload({ idempotencyKey: key, city: "  जयपुर  ", state: "rj" });
  assert.equal(result.valid, true);
  assert.equal(result.value.city, "जयपुर");
  assert.equal(result.value.state, "RJ");
});

test("rejects city without a state", () => {
  assert.equal(validateDiyaPayload({ idempotencyKey: key, city: "Jaipur" }).valid, false);
});

test("rejects invalid state codes and invalid idempotency keys", () => {
  assert.equal(validateDiyaPayload({ idempotencyKey: key, state: "XX" }).valid, false);
  assert.equal(validateDiyaPayload({ idempotencyKey: "not-a-uuid" }).valid, false);
});

test("rejects unsupported city characters and control characters", () => {
  assert.equal(validateDiyaPayload({ idempotencyKey: key, city: "Jaipur<script>", state: "RJ" }).valid, false);
  assert.equal(validateDiyaPayload({ idempotencyKey: key, city: "Jaipur\n", state: "RJ" }).valid, false);
});

test("accepts and trims a bounded wish", () => {
  const result = validateWishPayload({ idempotencyKey: key, message: "  शुभ दीपावली  ", name: "  A friend  " });
  assert.equal(result.valid, true);
  assert.deepEqual(result.value, { idempotencyKey: key, message: "शुभ दीपावली", name: "A friend" });
});

test("rejects empty and oversized wish messages", () => {
  assert.equal(validateWishPayload({ idempotencyKey: key, message: "   " }).valid, false);
  assert.equal(validateWishPayload({ idempotencyKey: key, message: "x".repeat(181) }).valid, false);
});

test("keeps markup as text for the UI to render safely, not as HTML", () => {
  const result = validateWishPayload({ idempotencyKey: key, message: "<script>alert(1)</script>" });
  assert.equal(result.valid, true);
  assert.equal(result.value.message, "<script>alert(1)</script>");
});
