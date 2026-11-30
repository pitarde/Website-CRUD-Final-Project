# POST upload-food-image

Deployed v1 in IT412. JWT verification enabled.

Endpoint: `POST https://dnolwqbcfqgfootwjpnz.supabase.co/functions/v1/upload-food-image`

Access: Active authenticated Stall Client with an assigned active stall; ownership determined server-side.

Headers: `Authorization: Bearer <user-access-token>` and `apikey: <publishable-key>`. For JSON requests use `Content-Type: application/json`.

## Request

Multipart FormData with `file` field, actual File/Blob. JPEG, PNG, WebP, max 5 MiB; content signature checked. Do not manually set multipart Content-Type.

## Frontend example

```js
const form = new FormData();
form.append("file", resizedBlob, "food.jpg");
const {data,error} = await supabase.functions.invoke("upload-food-image", {method:"POST",body:form});
if (error) throw error;
const imageUrl = data.data.image_url;
```

## Response

201: `{ "image_url": "https://dnolwqbcfqgfootwjpnz.supabase.co/storage/v1/object/public/food-images/<stall_id>/<uuid>.jpg", "path": "<stall_id>/<uuid>.jpg" }` inside data. Extension depends on MIME type. Standard success/error envelopes and common errors are defined in [Cycle 2 API index](README.md).

Use the returned image_url in create/update. No direct frontend storage writes. 400 INVALID_IMAGE, 500 UPLOAD_FAILED. Public asset reads are allowed; photos remain accessible by known URL.
