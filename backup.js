// =========================================================
// backup.js - Veri durumu, yedekleme, geri yükleme ve veri kontrolü
// =========================================================

const BACKUP_KEY = "im_lastBackup";
const BACKUP_VERSION = 1;

const exportBtn = document.getElementById("exportBtn");
const importFile = document.getElementById("importFile");
const importBtn = document.getElementById("importBtn");
const checkBtn = document.getElementById("checkBtn");
const repairBtn = document.getElementById("repairBtn");
const problemList = document.getElementById("problemList");

// ---------- Durum ----------
function renderStatus() {
  document.getElementById("statMuseums").textContent = getMuseums().length;
  document.getElementById("statArtworks").textContent = getArtworks().length;

  let last = "";
  try {
    last = localStorage.getItem(BACKUP_KEY) || "";
  } catch (error) {
    console.error(error);
  }
  document.getElementById("statBackup").textContent = last
    ? new Date(last).toLocaleString("tr-TR")
    : "Henüz yedek alınmadı";

  getStorageEstimate().then(info => {
    document.getElementById("statStorage").textContent = info
      ? formatSize(info.usedMB) + " (yaklaşık " + formatSize(info.quotaMB) + " alan var)"
      : "Bilinmiyor";
  });
}

// Bütün fotoğraf adreslerinden "idb:" ile başlayanları, tekrarsız listeler
function collectImageRefs(museums, artworks) {
  const refs = [];
  museums.forEach(m => refs.push(m.cover));
  artworks.forEach(a => refs.push(a.image));
  return Array.from(new Set(refs.filter(isIdbRef)));
}

// ---------- Yedek al ----------
async function buildBackup() {
  const museums = getMuseums();
  const artworks = getArtworks();

  // Fotoğrafları yazıya çevirip dosyanın içine koyuyoruz
  async function inline(ref) {
    if (!isIdbRef(ref)) {
      return ref;
    }
    const blob = await loadImageBlob(ref);
    return blob ? await blobToDataUrl(blob) : "";
  }

  for (const museum of museums) {
    museum.cover = await inline(museum.cover);
  }
  for (const artwork of artworks) {
    artwork.image = await inline(artwork.image);
  }

  return {
    app: "INTERNET MUSEUM",
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    museums: museums,
    artworks: artworks
  };
}

function downloadJson(data, fileName) {
  const blob = new Blob([JSON.stringify(data)], { type: "application/json" });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function onExport() {
  exportBtn.disabled = true;
  showMessage("Yedek hazırlanıyor...", "");

  try {
    const backup = await buildBackup();
    const day = new Date().toISOString().slice(0, 10);
    downloadJson(backup, "internet-museum-yedek-" + day + ".json");

    try {
      localStorage.setItem(BACKUP_KEY, new Date().toISOString());
    } catch (error) {
      console.error(error);
    }

    showMessage("Yedek indirildi. Dosyayı güvenli bir yere kaydet (örneğin USB bellek veya e-posta).", "success");
  } catch (error) {
    console.error(error);
    showMessage("Yedek alınamadı.", "error");
  }

  exportBtn.disabled = false;
  renderStatus();
}

// ---------- Geri yükle ----------
// Dosyayı okur ve doğrular. Bozuk kayıtları ayıklar.
async function readBackupFile(file) {
  let data;
  try {
    data = JSON.parse(await file.text());
  } catch (error) {
    throw new UserError("Bu dosya geçerli bir yedek dosyası değil.");
  }

  if (!data || data.app !== "INTERNET MUSEUM" || !Array.isArray(data.museums) || !Array.isArray(data.artworks)) {
    throw new UserError("Bu dosya bir INTERNET MUSEUM yedeği gibi görünmüyor.");
  }
  if (typeof data.version !== "number" || data.version > BACKUP_VERSION) {
    throw new UserError("Bu yedek daha yeni bir sürümden. Siteyi güncelleyip tekrar dene.");
  }

  const museums = uniqueById(data.museums.map(normalizeMuseum).filter(Boolean));
  const museumIds = new Set(museums.map(m => m.id));
  const artworks = uniqueById(data.artworks.map(normalizeArtwork).filter(Boolean))
    .filter(a => museumIds.has(a.museumId));

  if (museums.length === 0 && artworks.length === 0) {
    throw new UserError("Yedek dosyasında geri yüklenecek veri yok.");
  }

  const skipped = (data.museums.length - museums.length) + (data.artworks.length - artworks.length);
  return { museums, artworks, skipped };
}

// Doğrulanmış yedeği uygular. Hata olursa eski veriler korunur.
async function applyBackup(parsed) {
  const oldMuseums = getMuseums();
  const oldArtworks = getArtworks();
  const oldRefs = collectImageRefs(oldMuseums, oldArtworks);
  const newRefs = [];
  let brokenImages = 0;

  // Yedekteki fotoğraf yazısını fotoğraf veritabanına koyar
  async function importImage(ref) {
    if (isDataUrl(ref)) {
      let blob;
      try {
        blob = dataUrlToBlob(ref);
      } catch (error) {
        brokenImages++;
        return "";
      }
      const newRef = await saveImageBlob(blob);
      newRefs.push(newRef);
      return newRef;
    }
    if (isIdbRef(ref)) {
      return "";            // yedek dosyasında olmaması gereken bir adres
    }
    return ref;
  }

  try {
    for (const museum of parsed.museums) {
      museum.cover = await importImage(museum.cover);
    }
    for (const artwork of parsed.artworks) {
      artwork.image = await importImage(artwork.image);
    }

    const museumsSaved = saveMuseums(parsed.museums);
    const artworksSaved = museumsSaved && saveArtworks(parsed.artworks);

    if (!artworksSaved) {
      if (museumsSaved) {
        saveMuseums(oldMuseums);      // yarım kalan işlemi geri al
      }
      throw new UserError("Veriler kaydedilemedi. Mevcut verilerine dokunulmadı.");
    }
  } catch (error) {
    // Başarısız oldu: yeni koyduğumuz fotoğrafları geri sil
    await Promise.all(newRefs.map(ref => deleteImageRef(ref).catch(() => {})));
    throw error;
  }

  // Başarılı: örnek içerik tekrar eklenmesin, eski fotoğrafları sil
  try {
    localStorage.setItem(KEYS.seeded, "1");
  } catch (error) {
    console.error(error);
  }
  await Promise.all(oldRefs.map(ref => deleteImageRef(ref).catch(() => {})));

  return { brokenImages };
}

async function onImport() {
  const file = importFile.files[0];
  if (!file) {
    showMessage("Önce bir yedek dosyası seç.", "error");
    return;
  }

  importBtn.disabled = true;

  try {
    showMessage("Yedek dosyası okunuyor...", "");
    const parsed = await readBackupFile(file);

    let question = "Yedekte " + parsed.museums.length + " müze ve " + parsed.artworks.length + " eser var.";
    if (parsed.skipped > 0) {
      question += "\n(" + parsed.skipped + " bozuk kayıt atlanacak.)";
    }
    question += "\n\nŞu anki bütün verilerin SİLİNİP yedektekilerle değiştirilecek. Devam edilsin mi?";

    if (!confirm(question)) {
      showMessage("Geri yükleme iptal edildi.", "");
      return;
    }

    showMessage("Geri yükleniyor...", "");
    const result = await applyBackup(parsed);

    let text = "Geri yükleme tamamlandı: " + parsed.museums.length + " müze, " + parsed.artworks.length + " eser.";
    if (result.brokenImages > 0) {
      text += " " + result.brokenImages + " fotoğraf bozuk olduğu için eklenemedi.";
    }
    showMessage(text, "success");
    importFile.value = "";
    renderStatus();
  } catch (error) {
    logError(error);
    showMessage(errorText(error, "Geri yükleme başarısız oldu. Mevcut verilerine dokunulmadı."), "error");
  } finally {
    importBtn.disabled = false;
  }
}

// ---------- Veri kontrolü ----------
async function checkData() {
  const rawMuseums = readRaw(KEYS.museums);
  const rawArtworks = readRaw(KEYS.artworks);
  const museums = getMuseums();
  const artworks = getArtworks();
  const museumIds = new Set(museums.map(m => m.id));

  const invalidCount = (rawMuseums.length - museums.length) + (rawArtworks.length - artworks.length);
  const orphans = artworks.filter(a => !museumIds.has(a.museumId));

  const refs = collectImageRefs(museums, artworks);
  const storedIds = new Set(await listImageIds());
  const usedIds = new Set(refs.map(ref => ref.slice(IMAGE_PREFIX.length)));

  const missing = refs.filter(ref => !storedIds.has(ref.slice(IMAGE_PREFIX.length)));
  const unused = Array.from(storedIds).filter(id => !usedIds.has(id));

  return { invalidCount, orphans, missing, unused };
}

function showReport(report) {
  problemList.innerHTML = "";
  const problems = [];

  if (report.invalidCount > 0) {
    problems.push(report.invalidCount + " bozuk veya yinelenen kayıt var. Düzeltince temizlenir.");
  }
  if (report.orphans.length > 0) {
    problems.push(report.orphans.length + " eserin müzesi bulunamıyor. Düzeltince \"Kurtarılan Eserler\" müzesine taşınır.");
  }
  if (report.missing.length > 0) {
    problems.push(report.missing.length + " fotoğraf dosyası kayıp. Düzeltince bu kayıtlardan fotoğraf kaldırılır, yedek resim görünür.");
  }
  if (report.unused.length > 0) {
    problems.push(report.unused.length + " kullanılmayan fotoğraf yer kaplıyor. Düzeltince silinir.");
  }

  if (problems.length === 0) {
    problemList.appendChild(makeEl("li", "ok", "Her şey yolunda. Hiçbir sorun bulunamadı."));
    repairBtn.hidden = true;
    return;
  }

  problems.forEach(text => problemList.appendChild(makeEl("li", "", text)));
  repairBtn.hidden = false;
}

async function onCheck() {
  checkBtn.disabled = true;
  showMessage("Veriler kontrol ediliyor...", "");

  try {
    showReport(await checkData());
    showMessage("", "");
  } catch (error) {
    console.error(error);
    showMessage("Kontrol yapılamadı. Fotoğraf veritabanına ulaşılamıyor olabilir.", "error");
  }

  checkBtn.disabled = false;
}

async function repairData() {
  let museums = getMuseums();
  let artworks = getArtworks();
  const summary = { rescued: 0, clearedImages: 0, removedUnused: 0 };

  // 1. Müzesi olmayan eserleri "Kurtarılan Eserler" müzesine taşı
  const museumIds = new Set(museums.map(m => m.id));
  const orphans = artworks.filter(a => !museumIds.has(a.museumId));

  if (orphans.length > 0) {
    let rescue = museums.find(m => m.name === "Kurtarılan Eserler");
    if (!rescue) {
      const now = new Date().toISOString();
      rescue = {
        id: createId("m"),
        name: "Kurtarılan Eserler",
        owner: "Sistem",
        description: "Müzesi bulunamayan eserler buraya taşındı. Eserleri düzenleyip silebilirsin.",
        cover: "",
        createdAt: now,
        updatedAt: now
      };
      museums.push(rescue);
    }
    orphans.forEach(a => {
      a.museumId = rescue.id;
    });
    summary.rescued = orphans.length;
  }

  // 2. Kayıp fotoğrafları kayıtlardan temizle
  const storedIds = new Set(await listImageIds());
  const isMissing = ref => isIdbRef(ref) && !storedIds.has(ref.slice(IMAGE_PREFIX.length));

  museums.forEach(m => {
    if (isMissing(m.cover)) {
      m.cover = "";
      summary.clearedImages++;
    }
  });
  artworks.forEach(a => {
    if (isMissing(a.image)) {
      a.image = "";
      summary.clearedImages++;
    }
  });

  // 3. Temizlenmiş listeleri kaydet (bozuk ve yinelenen kayıtlar da böylece gider)
  if (!saveMuseums(museums) || !saveArtworks(artworks)) {
    throw new UserError("Düzeltmeler kaydedilemedi.");
  }

  // 4. Kullanılmayan fotoğrafları sil
  const usedIds = new Set(collectImageRefs(museums, artworks).map(ref => ref.slice(IMAGE_PREFIX.length)));
  const unused = Array.from(storedIds).filter(id => !usedIds.has(id));
  await Promise.all(unused.map(id => deleteImageRef(IMAGE_PREFIX + id).catch(() => {})));
  summary.removedUnused = unused.length;

  return summary;
}

async function onRepair() {
  repairBtn.disabled = true;
  showMessage("Sorunlar düzeltiliyor...", "");

  try {
    const summary = await repairData();
    showReport(await checkData());
    renderStatus();
    showMessage(
      "Düzeltme tamamlandı. Taşınan eser: " + summary.rescued +
      ", temizlenen fotoğraf kaydı: " + summary.clearedImages +
      ", silinen kullanılmayan fotoğraf: " + summary.removedUnused + ".",
      "success"
    );
  } catch (error) {
    logError(error);
    showMessage(errorText(error, "Düzeltme yapılamadı."), "error");
  }

  repairBtn.disabled = false;
}

// ---------- Olaylar ----------
exportBtn.addEventListener("click", onExport);
importBtn.addEventListener("click", onImport);
checkBtn.addEventListener("click", onCheck);
repairBtn.addEventListener("click", onRepair);

renderStatus();