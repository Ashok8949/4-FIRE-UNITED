const INDIA_STATE_CODES = new Set([
  "AN","AP","AR","AS","BR","CH","CT","DN","DD","DL","GA","GJ","HR","HP",
  "JK","JH","KA","KL","LA","LD","MP","MH","MN","ML","MZ","NL","OD","PB",
  "PY","RJ","SK","TN","TG","TR","UP","UT","WB"
]);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CONTROL_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
const CITY_RE = /^[\p{L}\p{M} .'-]+$/u;

function fail(error) {
  return { valid: false, error };
}

function normalizeField(value, maxLength, fieldName) {
  if (value === undefined || value === null) return { value: "" };
  if (typeof value !== "string") return { error: fieldName + " must be text" };
  const normalized = value.normalize("NFC").trim();
  if (CONTROL_RE.test(normalized)) return { error: fieldName + " contains invalid characters" };
  if (normalized.length > maxLength) return { error: fieldName + " is too long" };
  return { value: normalized };
}

function validateIdempotencyKey(value) {
  return typeof value === "string" && UUID_RE.test(value);
}

/**
 * Pure payload validation only. This module does not persist, publish, or
 * authorize a submission. Server-side idempotency, rate limiting and storage
 * must still be implemented by the Worker.
 */
export function validateDiyaPayload(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return fail("Request body must be an object");
  }
  if (!validateIdempotencyKey(input.idempotencyKey)) {
    return fail("A valid idempotency key is required");
  }

  const cityResult = normalizeField(input.city, 48, "City");
  const stateResult = normalizeField(input.state, 2, "State");
  if (cityResult.error) return fail(cityResult.error);
  if (stateResult.error) return fail(stateResult.error);

  const city = cityResult.value;
  const state = stateResult.value.toUpperCase();
  if (city && !CITY_RE.test(city)) return fail("City contains unsupported characters");
  if (city && !state) return fail("State is required when a city is supplied");
  if (state && !INDIA_STATE_CODES.has(state)) return fail("State code is not recognised");

  return {
    valid: true,
    value: {
      idempotencyKey: input.idempotencyKey.toLowerCase(),
      city: city || null,
      state: state || null
    }
  };
}

export function validateWishPayload(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return fail("Request body must be an object");
  }
  if (!validateIdempotencyKey(input.idempotencyKey)) {
    return fail("A valid idempotency key is required");
  }

  const messageResult = normalizeField(input.message, 180, "Wish");
  const nameResult = normalizeField(input.name, 32, "Name");
  if (messageResult.error) return fail(messageResult.error);
  if (nameResult.error) return fail(nameResult.error);
  if (!messageResult.value) return fail("Wish message is required");

  return {
    valid: true,
    value: {
      idempotencyKey: input.idempotencyKey.toLowerCase(),
      message: messageResult.value,
      name: nameResult.value || null
    }
  };
}

export const DIWALIVERSE_STATE_CODES = Object.freeze([...INDIA_STATE_CODES]);
