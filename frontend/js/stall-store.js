/*
 * Stall and Menu data (window.QuickieStallStore), Module 2.
 *
 * Calls Emmanuel's Cycle 2 Edge Functions (notes/api/stall-menu/). The server works out the stall from the
 * signed-in Stall Client, so no stall or owner id is ever sent for writes.
 *
 * Stall shape: { id, name, tagline, prepMin, prepMax, isOpen }
 * Item shape:  { id, name, category, description, price, quantity, imageUrl, isArchived, createdAt, updatedAt }
 */
(function () {
  'use strict';

  var auth = window.QuickieAuth;
  var catalog = window.QuickieCatalog;
  var LOW_STOCK_LIMIT = 5;           // 1 to 5 left counts as "Low stock"
  var MAX_IMAGE_BYTES = 5 * 1024 * 1024;
  var IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

  function StoreError(message, code) { this.name = 'StoreError'; this.message = message; this.code = code; }
  StoreError.prototype = Object.create(Error.prototype);

  function stockLevel(item) {
    if (item.quantity <= 0) return 'sold-out';
    if (item.quantity <= LOW_STOCK_LIMIT) return 'low';
    return 'available';
  }

  /* ---------- Images ---------- */

  function checkImage(file) {
    if (!file) return null;
    if (IMAGE_TYPES.indexOf(file.type) === -1) return 'Choose a JPG, PNG, or WebP image.';
    if (file.size > MAX_IMAGE_BYTES) return 'The image is larger than 5 MB. Choose a smaller one.';
    return null;
  }

  // Shrinks a photo so it uploads and loads fast on phones. Returns a JPEG Blob.
  function resizeImage(file, maxSide, quality) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        var scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        var canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        var ctx = canvas.getContext('2d');
        ctx.fillStyle = '#FFFFFF'; // canvas background behind transparent PNGs, not a page color
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        canvas.toBlob(function (blob) {
          if (blob) resolve(blob); else reject(new StoreError('The image could not be read. Try another photo.'));
        }, 'image/jpeg', quality);
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new StoreError('The image could not be read. Try another photo.')); };
      img.src = url;
    });
  }

  /* ---------- Mapping ---------- */

  function fromStall(row) {
    return { id: row.id, name: row.name, tagline: row.tagline || '', prepMin: row.prep_min, prepMax: row.prep_max, isOpen: row.is_open };
  }

  function fromItem(row) {
    return {
      id: row.id, name: row.name, category: row.category || 'Others', description: row.description || '',
      price: Number(row.price), quantity: row.quantity, imageUrl: row.image_url, isArchived: row.is_archived,
      createdAt: row.created_at, updatedAt: row.updated_at || row.created_at
    };
  }

  // Turns an Edge Function error into a message a stall client can act on.
  function friendly(fallback) {
    return function (err) {
      var code = err && err.code;
      var msg =
        code === 'NETWORK' ? 'Quickie can’t be reached. Check your internet connection and try again.' :
        code === 'UNAUTHORIZED' ? 'Your session has ended. Sign in again.' :
        code === 'ACCOUNT_INACTIVE' ? 'This account has been deactivated. Contact the Administrator.' :
        code === 'STALL_NOT_FOUND' ? 'Your stall could not be found. Ask the Administrator to set it up.' :
        code === 'FORBIDDEN' ? 'Only a Stall Client with an active stall can do this.' :
        code === 'ITEM_NOT_FOUND' ? 'This item no longer exists. Refresh the page.' :
        code === 'CONFLICT' ? 'Another stall already uses that name. Choose a different one.' :
        code === 'INVALID_IMAGE' ? 'That photo isn’t accepted. Use a JPG, PNG or WebP under 5 MB.' :
        code === 'UPLOAD_FAILED' ? 'The photo could not be uploaded. Try again.' :
        code === 'INVALID_REQUEST' ? (err.message || fallback) :
        fallback;
      throw new StoreError(msg, code);
    };
  }

  function cleanItemInput(input) {
    var category = catalog.CATEGORIES.indexOf(input.category) === -1 ? 'Others' : input.category;
    return {
      name: String(input.name || '').trim(),
      category: category,
      description: String(input.description || '').trim(),
      price: Math.round(Number(input.price) * 100) / 100,
      quantity: Math.max(0, Math.floor(Number(input.quantity)))
    };
  }

  /* ---------- API ---------- */

  function getStall() {
    return auth.callFunction('get-stall', 'GET').then(fromStall, friendly('Your stall could not be loaded. Try again.'));
  }

  // patch: { name?, tagline?, prepMin?/prepMax? (sent together), isOpen? }
  function updateStall(patch) {
    var body = {};
    if (patch.name !== undefined) body.name = String(patch.name).trim().replace(/\s+/g, ' ');
    if (patch.tagline !== undefined) body.tagline = String(patch.tagline).trim().replace(/\s+/g, ' ');
    if (patch.isOpen !== undefined) body.is_open = Boolean(patch.isOpen);
    if (patch.prepMin !== undefined) { body.prep_min = Number(patch.prepMin) || null; body.prep_max = Number(patch.prepMax) || null; }
    return auth.callFunction('update-stall', 'PATCH', body).then(fromStall, friendly('Your stall could not be updated. Try again.'));
  }

  function listItems() {
    return auth.callList('get-food-items').then(function (rows) { return rows.map(fromItem); },
      friendly('Your menu could not be loaded. Try again.'));
  }

  function uploadImage(file) {
    return resizeImage(file, 1000, 0.85).then(function (blob) {
      var form = new FormData();
      form.append('file', blob, 'food.jpg');
      return auth.callFunction('upload-food-image', 'POST', form).then(function (d) { return d.image_url; },
        friendly('The photo could not be uploaded. Try again.'));
    });
  }

  // input: { id? (edit), name, category, description, price, quantity, imageFile? }
  function saveItem(input) {
    var fields = cleanItemInput(input);
    var imageStep = input.imageFile ? uploadImage(input.imageFile) : Promise.resolve(null);
    return imageStep.then(function (imageUrl) {
      if (imageUrl) fields.image_url = imageUrl; // omitted on edit keeps the current photo
      return input.id
        ? auth.callFunction('update-food-item', 'PATCH', Object.assign({ id: input.id }, fields))
        : auth.callFunction('create-food-item', 'POST', fields);
    }).then(fromItem, function (err) {
      if (err instanceof StoreError) throw err;
      return friendly('The item could not be saved. Try again.')(err);
    });
  }

  function setArchived(id, archived) {
    return auth.callFunction('archive-food-item', 'PATCH', { id: id, is_archived: Boolean(archived) })
      .then(fromItem, friendly('The item could not be updated. Try again.'));
  }

  window.QuickieStallStore = {
    getStall: getStall,
    updateStall: updateStall,
    listItems: listItems,
    saveItem: saveItem,
    setArchived: setArchived,
    checkImage: checkImage,
    stockLevel: stockLevel,
    LOW_STOCK_LIMIT: LOW_STOCK_LIMIT,
    StoreError: StoreError
  };
})();
