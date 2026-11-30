/*
 * Stall and Menu data (window.QuickieStallStore).
 *
 * The pages only call these functions. In preview mode the data lives in the shared
 * preview database (preview-db.js); with Supabase connected the same functions read
 * and write the `stalls` and `food_items` tables and the `food-images` storage bucket.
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
  var BUCKET = 'food-images';

  function StoreError(message) { this.name = 'StoreError'; this.message = message; }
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

  // Shrinks a photo so it loads fast on phones. Returns a JPEG Blob.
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
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        canvas.toBlob(function (blob) {
          if (blob) resolve(blob); else reject(new StoreError('The image could not be read.'));
        }, 'image/jpeg', quality);
      };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new StoreError('The image could not be read.')); };
      img.src = url;
    });
  }

  function blobToDataUrl(blob) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(reader.result); };
      reader.onerror = function () { reject(new StoreError('The image could not be read.')); };
      reader.readAsDataURL(blob);
    });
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

  function cleanStallPatch(patch) {
    var out = {};
    if (patch.name !== undefined) out.name = String(patch.name).trim().replace(/\s+/g, ' ');
    if (patch.tagline !== undefined) out.tagline = String(patch.tagline).trim().replace(/\s+/g, ' ');
    if (patch.isOpen !== undefined) out.isOpen = Boolean(patch.isOpen);
    if (patch.prepMin !== undefined) { out.prepMin = Number(patch.prepMin) || null; out.prepMax = Number(patch.prepMax) || null; }
    return out;
  }

  function publicStall(s) {
    return { id: s.id, name: s.name, tagline: s.tagline || '', prepMin: s.prepMin || null, prepMax: s.prepMax || null, isOpen: s.isOpen };
  }

  /* ---------- Preview mode (shared preview database) ---------- */

  var pdb = window.QuickiePreviewDB;

  function myPreviewStall(db) {
    var session = auth.getSession();
    var stall = db.stalls.filter(function (s) { return session && s.ownerUsername === session.username; })[0];
    if (!stall) throw new StoreError('Your stall could not be found. Contact the Administrator.');
    return stall;
  }

  function publicItem(i) {
    return {
      id: i.id, name: i.name, category: i.category, description: i.description, price: i.price,
      quantity: i.quantity, imageUrl: i.imageUrl, isArchived: i.isArchived, createdAt: i.createdAt, updatedAt: i.updatedAt
    };
  }

  var preview = {
    getStall: function () {
      return Promise.resolve().then(function () { return pdb.later(publicStall(myPreviewStall(pdb.read()))); });
    },

    updateStall: function (patch) {
      return Promise.resolve().then(function () {
        var db = pdb.read();
        var stall = myPreviewStall(db);
        Object.assign(stall, cleanStallPatch(patch));
        pdb.write(db);
        return pdb.later(publicStall(stall));
      });
    },

    listItems: function () {
      return Promise.resolve().then(function () {
        var db = pdb.read();
        var stall = myPreviewStall(db);
        var items = db.items.filter(function (i) { return i.stallId === stall.id; })
          .sort(function (a, b) { return b.createdAt.localeCompare(a.createdAt); })
          .map(publicItem);
        return pdb.later(items);
      });
    },

    saveItem: function (input) {
      var fields = cleanItemInput(input);
      var imageStep = input.imageFile
        ? resizeImage(input.imageFile, 480, 0.8).then(blobToDataUrl)
        : Promise.resolve(null);
      return imageStep.then(function (imageUrl) {
        var db = pdb.read();
        var stall = myPreviewStall(db);
        var now = new Date().toISOString();
        var item;
        if (input.id) {
          item = db.items.filter(function (i) { return i.id === input.id && i.stallId === stall.id; })[0];
          if (!item) throw new StoreError('This item no longer exists. Refresh the page.');
          Object.assign(item, fields, { updatedAt: now });
          if (imageUrl) item.imageUrl = imageUrl;
        } else {
          item = Object.assign({ id: pdb.uid(), stallId: stall.id, imageUrl: imageUrl, isArchived: false, createdAt: now, updatedAt: now }, fields);
          db.items.push(item);
        }
        pdb.write(db);
        return pdb.later(publicItem(item));
      });
    },

    setArchived: function (id, archived) {
      return Promise.resolve().then(function () {
        var db = pdb.read();
        var stall = myPreviewStall(db);
        var item = db.items.filter(function (i) { return i.id === id && i.stallId === stall.id; })[0];
        if (!item) throw new StoreError('This item no longer exists. Refresh the page.');
        item.isArchived = Boolean(archived);
        item.updatedAt = new Date().toISOString();
        pdb.write(db);
        return pdb.later(publicItem(item));
      });
    }
  };

  /* ---------- Supabase ---------- */

  function uid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function fromItemRow(row) {
    return {
      id: row.id, name: row.name, category: row.category || 'Others', description: row.description || '',
      price: Number(row.price), quantity: row.quantity, imageUrl: row.image_url, isArchived: row.is_archived,
      createdAt: row.created_at, updatedAt: row.updated_at || row.created_at
    };
  }

  function fromStallRow(row) {
    return { id: row.id, name: row.name, tagline: row.tagline || '', prepMin: row.prep_min, prepMax: row.prep_max, isOpen: row.is_open };
  }

  var STALL_COLUMNS = 'id, name, tagline, prep_min, prep_max, is_open';

  function check(result, message) {
    if (result.error) throw new StoreError(message);
    return result.data;
  }

  var stallIdCache = null;

  function myStall(sb) {
    return sb.auth.getUser().then(function (res) {
      var user = res.data && res.data.user;
      if (!user) throw new StoreError('Your session has ended. Sign in again.');
      return sb.from('stalls').select(STALL_COLUMNS).eq('owner_id', user.id).single();
    }).then(function (res) {
      var row = check(res, 'Your stall could not be found. Contact the Administrator.');
      stallIdCache = row.id;
      return fromStallRow(row);
    });
  }

  function stallId(sb) {
    return stallIdCache ? Promise.resolve(stallIdCache) : myStall(sb).then(function (s) { return s.id; });
  }

  function uploadImage(sb, sid, file) {
    return resizeImage(file, 1000, 0.85).then(function (blob) {
      var path = sid + '/' + uid() + '.jpg';
      return sb.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg' }).then(function (res) {
        check(res, 'The image could not be uploaded. Try again.');
        return sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
      });
    });
  }

  var supabaseStore = {
    getStall: function () { return auth.getClient().then(myStall); },

    updateStall: function (patch) {
      var clean = cleanStallPatch(patch);
      var row = {};
      if (clean.name !== undefined) row.name = clean.name;
      if (clean.tagline !== undefined) row.tagline = clean.tagline;
      if (clean.isOpen !== undefined) row.is_open = clean.isOpen;
      if (clean.prepMin !== undefined) { row.prep_min = clean.prepMin; row.prep_max = clean.prepMax; }
      return auth.getClient().then(function (sb) {
        return stallId(sb).then(function (sid) {
          return sb.from('stalls').update(row).eq('id', sid).select(STALL_COLUMNS).single();
        });
      }).then(function (res) { return fromStallRow(check(res, 'Your stall could not be updated. Try again.')); });
    },

    listItems: function () {
      return auth.getClient().then(function (sb) {
        return stallId(sb).then(function (sid) {
          return sb.from('food_items').select('*').eq('stall_id', sid).order('created_at', { ascending: false });
        });
      }).then(function (res) { return check(res, 'Your menu could not be loaded. Try again.').map(fromItemRow); });
    },

    saveItem: function (input) {
      var fields = cleanItemInput(input);
      return auth.getClient().then(function (sb) {
        return stallId(sb).then(function (sid) {
          var imageStep = input.imageFile ? uploadImage(sb, sid, input.imageFile) : Promise.resolve(null);
          return imageStep.then(function (imageUrl) {
            if (imageUrl) fields.image_url = imageUrl;
            var query = input.id
              ? sb.from('food_items').update(fields).eq('id', input.id)
              : sb.from('food_items').insert(Object.assign({ stall_id: sid, is_archived: false }, fields));
            return query.select('*').single();
          });
        });
      }).then(function (res) { return fromItemRow(check(res, 'The item could not be saved. Try again.')); });
    },

    setArchived: function (id, archived) {
      return auth.getClient().then(function (sb) {
        return sb.from('food_items').update({ is_archived: Boolean(archived) }).eq('id', id).select('*').single();
      }).then(function (res) { return fromItemRow(check(res, 'The item could not be updated. Try again.')); });
    }
  };

  // The direct-table code above predates the Edge Functions rule (notes/api/README.md); it is replaced module by module.
  var store = auth.usesSupabase ? auth.notConnected(Object.assign({}, preview, supabaseStore)) : preview;

  window.QuickieStallStore = {
    getStall: store.getStall,
    updateStall: store.updateStall,
    listItems: store.listItems,
    saveItem: store.saveItem,
    setArchived: store.setArchived,
    checkImage: checkImage,
    stockLevel: stockLevel,
    LOW_STOCK_LIMIT: LOW_STOCK_LIMIT,
    StoreError: StoreError
  };
})();
