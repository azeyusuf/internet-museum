// =========================================================
// common.js - Tüm sayfalarda kullanılan ortak kodlar
// =========================================================

// ---------- Ayarlar ----------
const KEYS = {
  museums: "im_museums",
  artworks: "im_artworks",
  seeded: "im_seeded",
  oldMuseum: "myMuseum"          // Bölüm 3'te kullandığımız eski anahtar
};

const CATEGORIES = ["Resim", "Fotoğraf", "Heykel", "Tarihî Eser", "Dijital Sanat", "Diğer"];
const DEFAULT_COVER = "images/varsayilan-kapak.jpg";
const MAX_FILE_SIZE = 8 * 1024 * 1024;     // seçilebilecek en büyük dosya: 8 MB
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];

// Alanların en fazla kaç karakter olabileceği
const LIMITS = {
  museumName: 60,
  museumOwner: 40,
  museumDescription: 500,
  artTitle: 80,
  artArtist: 60,
  artDate: 40,
  artDescription: 600
};

// Fotoğraf veritabanı (IndexedDB) ayarları
const IMAGE_PREFIX = "idb:";
const DB_NAME = "internet-museum-db";
const DB_VERSION = 1;
const IMAGE_STORE = "images";

// Fotoğraf bulunamazsa gösterilecek yedek resim (kod içinde çizilmiş)
const PLACEHOLDER_IMAGE = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400" viewBox="0 0 600 400">' +
  '<rect width="600" height="400" fill="#1d3a73"/>' +
  '<rect x="30" y="30" width="540" height="340" fill="none" stroke="#d4af37" stroke-width="3"/>' +
  '<text x="300" y="215" font-family="Georgia, serif" font-size="28" fill="#d4af37" text-anchor="middle">INTERNET MUSEUM</text>' +
  '</svg>'
);

// Kullanıcıya göstermeye uygun, bizim yazdığımız hata türü
class UserError extends Error {}

// Hata ne olursa olsun kullanıcıya anlaşılır bir yazı döndürür
function errorText(error, fallback) {
  return error instanceof UserError ? error.message : fallback;
}

// Beklenmeyen hataları konsola yazar. Bizim yazdığımız kullanıcı hatalarını yazmaz.
function logError(error) {
  if (!(error instanceof UserError)) {
    console.error(error);
  }
}

// ---------- Veri doğrulama ve temizleme ----------
function cleanText(value, maxLength) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function cleanDate(value) {
  if (typeof value !== "string") {
    return "";
  }
  return isNaN(new Date(value).getTime()) ? "" : value;
}

function isValidId(id) {
  return typeof id === "string" && /^[\w-]{1,80}$/.test(id);
}

function isIdbRef(ref) {
  return typeof ref === "string" && /^idb:[\w-]{1,80}$/.test(ref);
}

function isDataUrl(ref) {
  return typeof ref === "string" && /^data:image\/(jpeg|png|webp);base64,/.test(ref);
}

// Fotoğraf adresi yalnızca bildiğimiz üç türden biri olabilir
function cleanImageRef(ref) {
  if (typeof ref !== "string") {
    return "";
  }
  if (isIdbRef(ref) || isDataUrl(ref)) {
    return ref;
  }
  if (/^images\/[\w .-]{1,100}$/.test(ref)) {
    return ref;
  }
  return "";
}

// Bozuk bir müze kaydını düzeltir. Kullanılamayacak kadar bozuksa null döner.
function normalizeMuseum(raw) {
  if (!raw || typeof raw !== "object" || !isValidId(raw.id)) {
    return null;
  }
  const name = cleanText(raw.name, LIMITS.museumName);
  if (!name) {
    return null;
  }
  return {
    id: raw.id,
    name: name,
    owner: cleanText(raw.owner, LIMITS.museumOwner),
    description: cleanText(raw.description, LIMITS.museumDescription),
    cover: cleanImageRef(raw.cover),
    createdAt: cleanDate(raw.createdAt),
    updatedAt: cleanDate(raw.updatedAt)
  };
}

function normalizeArtwork(raw) {
  if (!raw || typeof raw !== "object" || !isValidId(raw.id) || !isValidId(raw.museumId)) {
    return null;
  }
  const title = cleanText(raw.title, LIMITS.artTitle);
  if (!title) {
    return null;
  }
  return {
    id: raw.id,
    museumId: raw.museumId,
    title: title,
    category: CATEGORIES.indexOf(raw.category) !== -1 ? raw.category : "Diğer",
    artist: cleanText(raw.artist, LIMITS.artArtist),
    date: cleanText(raw.date, LIMITS.artDate),
    description: cleanText(raw.description, LIMITS.artDescription),
    image: cleanImageRef(raw.image),
    createdAt: cleanDate(raw.createdAt),
    updatedAt: cleanDate(raw.updatedAt)
  };
}

// Aynı id'ye sahip kayıtlardan yalnızca ilkini tutar
function uniqueById(list) {
  const seen = new Set();
  return list.filter(item => {
    if (seen.has(item.id)) {
      return false;
    }
    seen.add(item.id);
    return true;
  });
}

// ---------- Metin verileri (localStorage) ----------
function readRaw(key) {
  try {
    const raw = localStorage.getItem(key);
    const data = raw ? JSON.parse(raw) : [];
    return Array.isArray(data) ? data : [];
  } catch (error) {
    console.error("Veri okunamadı:", key, error);
    return [];
  }
}

function writeList(key, list) {
  try {
    localStorage.setItem(key, JSON.stringify(list));
    return true;
  } catch (error) {
    console.error("Veri kaydedilemedi:", key, error);
    return false;
  }
}

function getMuseums() {
  return uniqueById(readRaw(KEYS.museums).map(normalizeMuseum).filter(Boolean));
}

function getArtworks() {
  return uniqueById(readRaw(KEYS.artworks).map(normalizeArtwork).filter(Boolean));
}

function saveMuseums(list) {
  return writeList(KEYS.museums, list);
}

function saveArtworks(list) {
  return writeList(KEYS.artworks, list);
}

function getMuseum(id) {
  return getMuseums().find(m => m.id === id) || null;
}

function getArtwork(id) {
  return getArtworks().find(a => a.id === id) || null;
}

function getArtworksOfMuseum(museumId) {
  return getArtworks().filter(a => a.museumId === museumId);
}

function createId(prefix) {
  return prefix + "_" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
}

function newestFirst(a, b) {
  return (b.createdAt || "").localeCompare(a.createdAt || "");
}

// ---------- Fotoğraf veritabanı (IndexedDB) ----------
let dbPromise = null;

// Veritabanını açar (ilk seferde oluşturur). Sonucu bir "söz" (Promise) olarak verir.
function openDb() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = () => {
        request.result.createObjectStore(IMAGE_STORE, { keyPath: "id" });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }
  return dbPromise;
}

// Bir işlemi (okuma/yazma) güvenle yapar. İşlem tamamen bitince sonuç döner.
function withStore(mode, action) {
  return openDb().then(db => new Promise((resolve, reject) => {
    const tx = db.transaction(IMAGE_STORE, mode);
    const request = action(tx.objectStore(IMAGE_STORE));

    tx.oncomplete = () => resolve(request ? request.result : undefined);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  }));
}

// Fotoğrafı veritabanına koyar, "idb:..." biçiminde bir adres döndürür
function saveImageBlob(blob) {
  const id = createId("i");
  return withStore("readwrite", store => store.put({
    id: id,
    blob: blob,
    createdAt: new Date().toISOString()
  })).then(() => IMAGE_PREFIX + id);
}

// "idb:..." adresindeki fotoğrafı getirir (yoksa null)
function loadImageBlob(ref) {
  if (!isIdbRef(ref)) {
    return Promise.resolve(null);
  }
  return withStore("readonly", store => store.get(ref.slice(IMAGE_PREFIX.length)))
    .then(record => (record ? record.blob : null));
}

// "idb:..." adresindeki fotoğrafı siler. Başka türde adres verilirse bir şey yapmaz.
function deleteImageRef(ref) {
  if (!isIdbRef(ref)) {
    return Promise.resolve();
  }
  return withStore("readwrite", store => store.delete(ref.slice(IMAGE_PREFIX.length)));
}

// Veritabanındaki bütün fotoğrafların kimliklerini listeler
function listImageIds() {
  return withStore("readonly", store => store.getAllKeys());
}

// ---------- Silme işlemleri ----------
// Müzeyi, eserlerini ve bunların fotoğraflarını siler
async function deleteMuseumById(id) {
  const museum = getMuseum(id);
  const doomed = getArtworks().filter(a => a.museumId === id);

  const museums = getMuseums().filter(m => m.id !== id);
  const artworks = getArtworks().filter(a => a.museumId !== id);

  if (!saveMuseums(museums) || !saveArtworks(artworks)) {
    return false;
  }

  const refs = doomed.map(a => a.image);
  if (museum) {
    refs.push(museum.cover);
  }
  await Promise.all(refs.map(ref => deleteImageRef(ref).catch(() => {})));
  return true;
}

// Eseri ve fotoğrafını siler
async function deleteArtworkById(id) {
  const artwork = getArtwork(id);
  const remaining = getArtworks().filter(a => a.id !== id);

  if (!saveArtworks(remaining)) {
    return false;
  }
  if (artwork) {
    await deleteImageRef(artwork.image).catch(() => {});
  }
  return true;
}

// ---------- Depolama bilgisi ----------
function getStorageEstimate() {
  if (navigator.storage && navigator.storage.estimate) {
    return navigator.storage.estimate()
      .then(info => ({ usedMB: info.usage / 1048576, quotaMB: info.quota / 1048576 }))
      .catch(() => null);
  }
  return Promise.resolve(null);
}

function formatSize(mb) {
  return mb >= 1024 ? (mb / 1024).toFixed(1) + " GB" : mb.toFixed(1) + " MB";
}

// ---------- Küçük yardımcılar ----------
function getParam(name) {
  return new URLSearchParams(window.location.search).get(name);
}

// Etiket üretir: makeEl("p", "sinif", "yazı")
function makeEl(tag, className, text) {
  const el = document.createElement(tag);
  if (className) {
    el.className = className;
  }
  if (text) {
    el.textContent = text;
  }
  return el;
}

// Resim etiketi üretir. "idb:" adreslerini veritabanından yükler.
// Dosya bulunamazsa yedek resmi gösterir.
function makeImage(src, alt, className) {
  const img = document.createElement("img");
  if (className) {
    img.className = className;
  }
  img.alt = alt;
  img.classList.add("skeleton");
  img.addEventListener("load", () => img.classList.remove("skeleton"));
  img.loading = "lazy";
  img.onerror = function () {
    img.onerror = null;
    img.src = PLACEHOLDER_IMAGE;
  };

  if (isIdbRef(src)) {
    loadImageBlob(src)
      .then(blob => {
        if (!blob) {
          img.src = PLACEHOLDER_IMAGE;
          return;
        }
        const url = URL.createObjectURL(blob);
        img.onload = () => URL.revokeObjectURL(url);
        img.src = url;
      })
      .catch(() => {
        img.src = PLACEHOLDER_IMAGE;
      });
  } else {
    img.src = src || PLACEHOLDER_IMAGE;
  }
  return img;
}

// "Bulunamadı" kutusu
function makeNotFound(text) {
  const box = makeEl("div", "empty-state", text + " ");
  const link = makeEl("a", "", "Ana sayfaya dön");
  link.href = "index.html";
  box.appendChild(link);
  return box;
}
// Sayfadaki #formMessage alanına mesaj yazar. type: "error", "success" veya ""
function showMessage(text, type) {
  const el = document.getElementById("formMessage");
  if (!el) {
    return;
  }
  el.textContent = text;
  el.className = "form-message" + (type ? " " + type : "");
  el.setAttribute("role", type === "error" ? "alert" : "status");
  el.setAttribute("aria-live", type === "error" ? "assertive" : "polite");
}

function formatDate(iso) {
  if (!iso) {
    return "";
  }
  const date = new Date(iso);
  return isNaN(date.getTime()) ? "" : date.toLocaleDateString("tr-TR");
}

// ---------- Fotoğraf işleme ----------
function checkImageFile(file) {
  if (ALLOWED_TYPES.indexOf(file.type) === -1) {
    return "Lütfen JPG, PNG veya WEBP türünde bir fotoğraf seç.";
  }
  if (file.size > MAX_FILE_SIZE) {
    return "Fotoğraf çok büyük. Lütfen 8 MB'tan küçük bir fotoğraf seç.";
  }
  return "";
}

// Fotoğrafı küçültür ve JPEG dosyası (Blob) olarak verir
function resizeImage(file, maxWidth, quality) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();

    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new UserError("Bu dosya geçerli bir resim değil."));
    };

    img.onload = () => {
      URL.revokeObjectURL(url);

      let width = img.width;
      let height = img.height;

      if (width > maxWidth) {
        height = Math.round(height * maxWidth / width);
        width = maxWidth;
      }

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;

      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ffffff";          // saydam PNG'lerin arkası beyaz olsun
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);

      canvas.toBlob(blob => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new UserError("Fotoğraf küçültülemedi."));
        }
      }, "image/jpeg", quality);
    };

    img.src = url;
  });
}

// Yazı biçimindeki fotoğrafı (data URL) dosyaya (Blob) çevirir
function dataUrlToBlob(dataUrl) {
  const comma = dataUrl.indexOf(",");
  const mime = dataUrl.slice(5, dataUrl.indexOf(";"));
  const binary = atob(dataUrl.slice(comma + 1));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

// Dosyayı (Blob) yazıya (data URL) çevirir
function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

// Uzun yazıyı belirli uzunlukta keser ve sonuna "…" koyar
function shorten(text, maxLength) {
  return text.length > maxLength ? text.slice(0, maxLength).trimEnd() + "…" : text;
}

function createMuseumCard(museum, artworkCount) {
  const card = makeEl("a", "card");
  card.href = "museum.html?id=" + encodeURIComponent(museum.id);

  const thumb = makeEl("div", "thumb");
  thumb.appendChild(makeImage(museum.cover || DEFAULT_COVER, museum.name + " müzesinin kapak fotoğrafı"));

  card.append(
    thumb,
    makeEl("h3", "", museum.name),
    makeEl("p", "meta", artworkCount + " eser")
  );

  if (museum.owner) {
    card.appendChild(makeEl("p", "", "Oluşturan: " + museum.owner));
  }
  if (museum.description) {
    card.appendChild(makeEl("p", "card-desc", shorten(museum.description, 90)));
  }
  card.appendChild(makeEl("span", "card-link", "Müzeyi gez →"));
  return card;
}
function createArtworkCard(artwork, museumName) {
  const card = makeEl("a", "card");
  card.href = "artwork.html?id=" + encodeURIComponent(artwork.id);

  const thumb = makeEl("div", "thumb");
  thumb.appendChild(makeImage(artwork.image, artwork.title));

  const metaText = [artwork.category, artwork.date].filter(Boolean).join(" · ");

  card.append(
    thumb,
    makeEl("h3", "", artwork.title),
    makeEl("p", "meta", metaText)
  );

  if (artwork.artist) {
    card.appendChild(makeEl("p", "", artwork.artist));
  }
  if (museumName) {
    card.appendChild(makeEl("p", "card-sub", "Müze: " + museumName));
  }
  return card;
}

// ---------- Üst menü ve alt bilgi (her sayfada aynı) ----------
function renderLayout() {
  const header = document.getElementById("site-header");
  if (header) {
    header.innerHTML =
      '<a href="index.html" class="logo">🏛️ INTERNET MUSEUM</a>' +
      '<nav><ul class="menu">' +
      '<li><a href="index.html#koleksiyonlar">Koleksiyonlar</a></li>' +
      '<li><a href="index.html#kesfet">Keşfet</a></li>' +
      '<li><a href="create.html">Müzeni Oluştur</a></li>' +
      '<li><a href="backup.html">Yedek</a></li>' +
      '</ul></nav>';
  }

  const footer = document.getElementById("site-footer");
  if (footer) {
    footer.textContent = "© " + new Date().getFullYear() + " INTERNET MUSEUM. Tüm hakları saklıdır.";
  }
}

// ---------- İlk açılış: eski veriyi taşı, örnek içerik ekle ----------
function migrateOldMuseum() {
  try {
    const raw = localStorage.getItem(KEYS.oldMuseum);
    if (!raw) {
      return;
    }
    const old = JSON.parse(raw);
    if (old && typeof old.name === "string") {
      const museums = getMuseums();
      museums.push({
        id: createId("m"),
        name: old.name,
        owner: old.owner || "",
        description: old.description || "",
        cover: old.cover || "",
        createdAt: old.createdAt || new Date().toISOString(),
        updatedAt: old.updatedAt || new Date().toISOString()
      });
      if (!saveMuseums(museums)) {
        return;                      // kaydedilemediyse eski veriyi silme
      }
    }
    localStorage.removeItem(KEYS.oldMuseum);
  } catch (error) {
    console.error("Eski müze taşınamadı:", error);
  }
}

function seedDemoData() {
  const now = Date.now();
  const iso = minutesAgo => new Date(now - minutesAgo * 60000).toISOString();

  const m1 = createId("m");
  const m2 = createId("m");

  const museums = getMuseums();
  museums.push(
    {
      id: m1,
      name: "Işık ve Renk Galerisi",
      owner: "Örnek Müze",
      description: "Örnek içerik: Gün ışığı, renk ve yüzeylerle ilgili eserlerin toplandığı bir galeri. Bu müzeyi düzenleyebilir ya da silebilirsin.",
      cover: "",
      createdAt: iso(60),
      updatedAt: iso(60)
    },
    {
      id: m2,
      name: "Zamanın İzleri Müzesi",
      owner: "Örnek Müze",
      description: "Örnek içerik: Eski nesnelerin, heykellerin ve fotoğraf makinelerinin hikâyesi. Bu müzeyi düzenleyebilir ya da silebilirsin.",
      cover: "",
      createdAt: iso(50),
      updatedAt: iso(50)
    }
  );

  const demo = [
    [m1, "Gün Batımı", "Fotoğraf", "2024", "images/eser-gun-batimi.jpg", "Sıcak renklerle dolu bir gün batımı karesi.", 40],
    [m1, "Soyut Renkler", "Resim", "2023", "images/eser-soyut.jpg", "Canlı renklerle yapılmış soyut bir çalışma.", 35],
    [m1, "Galeri Duvarı", "Resim", "2022", "images/koleksiyon-resim.jpg", "Bir galeri duvarında yan yana sergilenen tablolar.", 30],
    [m2, "Eski Heykel", "Heykel", "Antik Dönem", "images/eser-heykel.jpg", "Yüzyıllar öncesinden kalma bir heykel.", 25],
    [m2, "Antik Parçalar", "Tarihî Eser", "Antik Dönem", "images/koleksiyon-tarih.jpg", "Geçmişten günümüze ulaşan eski nesneler.", 20],
    [m2, "Eski Fotoğraf Makinesi", "Fotoğraf", "1970'ler", "images/koleksiyon-fotograf.jpg", "Anıları kaydeden eski bir fotoğraf makinesi.", 15]
  ];

  const artworks = getArtworks();
  demo.forEach(row => {
    artworks.push({
      id: createId("a"),
      museumId: row[0],
      title: row[1],
      category: row[2],
      date: row[3],
      artist: "Bilinmiyor",
      image: row[4],
      description: row[5],
      createdAt: iso(row[6]),
      updatedAt: iso(row[6])
    });
  });

  saveMuseums(museums);
  saveArtworks(artworks);
}

function initData() {
  migrateOldMuseum();

  try {
    if (!localStorage.getItem(KEYS.seeded)) {
      seedDemoData();
      localStorage.setItem(KEYS.seeded, "1");
    }
  } catch (error) {
    console.error("Örnek içerik eklenemedi:", error);
  }
}

// Bölüm 5'te yazı olarak saklanan fotoğrafları yeni fotoğraf veritabanına taşır
async function migrateLegacyImages() {
  const hasLegacy =
    getMuseums().some(m => isDataUrl(m.cover)) ||
    getArtworks().some(a => isDataUrl(a.image));

  if (!hasLegacy) {
    return;
  }

  for (const museum of getMuseums()) {
    if (!isDataUrl(museum.cover)) {
      continue;
    }
    const ref = await saveImageBlob(dataUrlToBlob(museum.cover));

    // Beklerken veri değişmiş olabilir: güncel hâlini okuyup yalnızca hâlâ eskiyse değiştir
    const fresh = getMuseums();
    const target = fresh.find(m => m.id === museum.id && m.cover === museum.cover);
    if (target) {
      target.cover = ref;
      if (!saveMuseums(fresh)) {
        await deleteImageRef(ref);
      }
    } else {
      await deleteImageRef(ref);
    }
  }

  for (const artwork of getArtworks()) {
    if (!isDataUrl(artwork.image)) {
      continue;
    }
    const ref = await saveImageBlob(dataUrlToBlob(artwork.image));

    const fresh = getArtworks();
    const target = fresh.find(a => a.id === artwork.id && a.image === artwork.image);
    if (target) {
      target.image = ref;
      if (!saveArtworks(fresh)) {
        await deleteImageRef(ref);
      }
    } else {
      await deleteImageRef(ref);
    }
  }
}

// =========================================================
// ARAYÜZ (BÖLÜM 7): boş ekranlar, bildirimler, doğrulama, menü, animasyon
// =========================================================

// ---------- Boş ekran kutusu ----------
// options: { icon, title, text, actionText, actionHref, onAction }
function makeEmptyState(options) {
  const box = makeEl("div", "empty-state");

  const icon = makeEl("div", "empty-icon", options.icon || "🖼️");
  icon.setAttribute("aria-hidden", "true");
  box.appendChild(icon);

  box.appendChild(makeEl(options.titleTag || "p", "empty-title", options.title));

  if (options.text) {
    box.appendChild(makeEl("p", "empty-text", options.text));
  }

  if (options.actionText) {
    let action;
    if (options.actionHref) {
      action = makeEl("a", "empty-action", options.actionText);
      action.href = options.actionHref;
    } else {
      action = makeEl("button", "empty-action", options.actionText);
      action.type = "button";
      action.addEventListener("click", options.onAction);
    }
    box.appendChild(action);
  }
  return box;
}

// "Bulunamadı" kutusu
function makeNotFound(text) {
  return makeEmptyState({
    icon: "🧭",
    titleTag: document.querySelector("h1") ? "p" : "h1",   // sayfada ana başlık yoksa bu başlık olsun
    title: text,
    text: "Adres yanlış olabilir ya da içerik silinmiş olabilir.",
    actionText: "Ana sayfaya dön",
    actionHref: "index.html"
  });
}

// ---------- Bildirimler (toast) ----------
const FLASH_KEY = "im_flash";

// Sayfa değişmeden önce çağrılır. Mesaj bir sonraki sayfada gösterilir.
function setFlash(text, type) {
  try {
    sessionStorage.setItem(FLASH_KEY, JSON.stringify({ text: text, type: type || "success" }));
  } catch (error) {
    console.error(error);
  }
}

function getToastRegion() {
  let region = document.getElementById("toastRegion");
  if (!region) {
    region = makeEl("div", "toast-region");
    region.id = "toastRegion";
    region.setAttribute("role", "status");
    region.setAttribute("aria-live", "polite");
    document.body.appendChild(region);
  }
  return region;
}

function showToast(text, type) {
  const toast = makeEl("div", "toast " + (type === "error" ? "toast-error" : "toast-success"), text);
  getToastRegion().appendChild(toast);

  setTimeout(() => {
    toast.classList.add("toast-hide");
    setTimeout(() => toast.remove(), 400);
  }, 4000);
}

// Önceki sayfadan bırakılmış bir mesaj varsa gösterir
function renderFlash() {
  getToastRegion();               // ekran okuyucular için alan önceden hazır olsun
  try {
    const raw = sessionStorage.getItem(FLASH_KEY);
    if (!raw) {
      return;
    }
    sessionStorage.removeItem(FLASH_KEY);
    const flash = JSON.parse(raw);
    if (flash && typeof flash.text === "string") {
      setTimeout(() => showToast(flash.text.slice(0, 200), flash.type), 150);
    }
  } catch (error) {
    console.error(error);
  }
}

// ---------- Form doğrulama mesajları (Türkçe) ----------
function setupFormValidation(form) {
  form.querySelectorAll("input, select, textarea").forEach(field => {
    field.addEventListener("invalid", () => {
      if (field.validity.valueMissing) {
        if (field.type === "file") {
          field.setCustomValidity("Lütfen bir fotoğraf seç.");
        } else if (field.tagName === "SELECT") {
          field.setCustomValidity("Lütfen bir seçenek seç.");
        } else {
          field.setCustomValidity("Bu alanı doldurman gerekiyor.");
        }
      } else {
        field.setCustomValidity("");
      }
    });

    // Kullanıcı düzeltmeye başlayınca özel mesajı temizle
    field.addEventListener("input", () => field.setCustomValidity(""));
    field.addEventListener("change", () => field.setCustomValidity(""));
  });
}

// ---------- Üst menü: aktif sayfa, mobil menü düğmesi, "içeriğe geç" ----------
function enhanceLayout() {
  // 1. "İçeriğe geç" bağlantısı (klavye ve ekran okuyucu kullananlar için)
  const main = document.querySelector("main");
  if (main) {
    if (!main.id) {
      main.id = "main";
    }
    main.setAttribute("tabindex", "-1");

    const skip = makeEl("a", "skip-link", "İçeriğe geç");
    skip.href = "#" + main.id;
    document.body.insertBefore(skip, document.body.firstChild);
  }

  const header = document.getElementById("site-header");
  const nav = header ? header.querySelector("nav") : null;
  if (!nav) {
    return;
  }
  nav.id = "mainNav";

  // 2. Hangi sayfadayız? (aria-current)
  const currentFile = window.location.pathname.split("/").pop() || "index.html";
  nav.querySelectorAll("a").forEach(link => {
    const href = link.getAttribute("href");
    if (href.indexOf("#") === -1 && href === currentFile) {
      link.setAttribute("aria-current", "page");
    }
  });

  // 3. Telefonda açılıp kapanan menü düğmesi
  const toggle = makeEl("button", "menu-toggle");
  toggle.type = "button";
  toggle.setAttribute("aria-controls", "mainNav");
  toggle.setAttribute("aria-expanded", "false");
  toggle.setAttribute("aria-label", "Menüyü aç");
  toggle.innerHTML = '<span class="menu-bar"></span><span class="menu-bar"></span><span class="menu-bar"></span>';
  header.insertBefore(toggle, nav);

  function setMenu(open) {
    nav.classList.toggle("open", open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Menüyü kapat" : "Menüyü aç");
  }

  toggle.addEventListener("click", () => setMenu(!nav.classList.contains("open")));
  nav.addEventListener("click", event => {
    if (event.target.closest("a")) {
      setMenu(false);
    }
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && nav.classList.contains("open")) {
      setMenu(false);
      toggle.focus();
    }
  });
}

// ---------- Açılış ekranı (oturum başına bir kez, yalnızca ana sayfada) ----------
function setupSplash() {
  const splash = document.getElementById("splash");
  if (!splash) {
    return;
  }

  if (!document.documentElement.classList.contains("show-splash")) {
    splash.remove();
    return;
  }

  try {
    sessionStorage.setItem("im_splash", "1");
  } catch (error) {
    console.error(error);
  }

  const hide = () => {
    splash.remove();
    document.documentElement.classList.remove("show-splash");
  };

  splash.addEventListener("animationend", event => {
    if (event.animationName === "splashOut") {
      hide();
    }
  });
  splash.addEventListener("click", hide);
  document.addEventListener("keydown", hide, { once: true });
  setTimeout(hide, 4000);         // ne olursa olsun ekranı kapat
}

// ---------- Kaydırınca belirme animasyonu ----------
function setupReveal() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) {
    return;
  }

  const targets = document.querySelectorAll(
    ".section h2, .about-text, .search-bar, .subhead, .tool-card, .page-heading"
  );

  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) {
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12 });

  targets.forEach(el => {
    // Zaten ekranda olanları saklama, yalnızca aşağıdakileri
    if (el.getBoundingClientRect().top < window.innerHeight) {
      return;
    }
    el.classList.add("reveal");
    observer.observe(el);
  });
}

// ---------- Alt bilgi ----------
function renderFooter() {
  const footer = document.getElementById("site-footer");
  if (!footer) {
    return;
  }
  footer.textContent = "";

  const inner = makeEl("div", "footer-inner");

  const brand = makeEl("div", "footer-brand");
  brand.append(
    makeEl("p", "footer-logo", "🏛️ INTERNET MUSEUM"),
    makeEl("p", "footer-text", "Herkesin kendi dijital müzesini kurabildiği bir öğrenci projesi.")
  );

  const links = makeEl("nav", "footer-links");
  links.setAttribute("aria-label", "Alt bilgi bağlantıları");
  const items = [
    { label: "Koleksiyonlar", href: "index.html#koleksiyonlar" },
    { label: "Keşfet", href: "index.html#kesfet" },
    { label: "Müzeni Oluştur", href: "create.html" },
    { label: "Veri ve Yedek", href: "backup.html" }
  ];
  items.forEach(item => {
    const link = makeEl("a", "", item.label);
    link.href = item.href;
    links.appendChild(link);
  });

  inner.append(brand, links);
  footer.append(
    inner,
    makeEl("p", "footer-copy", "© " + new Date().getFullYear() + " INTERNET MUSEUM. Tüm hakları saklıdır.")
  );
}

function initUi() {
  enhanceLayout();
  renderFooter();
  setupSplash();
  setupReveal();
  renderFlash();
}

// Her sayfa açıldığında çalışır
initData();
renderLayout();
initUi();
migrateLegacyImages().catch(error => console.error("Fotoğraflar taşınamadı:", error));