# POST find-order-by-token

Deployed v1. Active Stall Client; lookup scoped to own stall. This is a read-like operation using POST so the proof stays out of query strings.

Endpoint: `POST /functions/v1/find-order-by-token`

Request JSON (exactly one field):

```json
{"proof":"QUICKIE|Q-1001|11111111-1111-4111-8111-111111111111"}
```

Alternatively `{"proof":"111111"}`. Full QR requires exact `QUICKIE` prefix, order number, and matching UUID. Manual code is exactly six hexadecimal characters, case-insensitive. Leading/trailing whitespace is trimmed. Examples are synthetic, not valid live claims.

```js
const match = await QuickieAuth.callFunction('find-order-by-token', 'POST', {proof: scannedText.trim()});
```

HTTP 200 with `data` set to an order object, or `null` if no matching order at the caller's stall. Results may be any status; the UI must check `ready` before allowing claim. No QR token returned. An expired order is swept before lookup.

HTTP 400 `INVALID_REQUEST` or `INVALID_PROOF`; 409 `AMBIGUOUS_CODE` if multiple matching short codes exist at the stall (scan the full QR instead). Do not verify locally or reveal the token in logs. Send the original proof again to `complete-order`. See [README](README.md).
