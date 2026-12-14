// =========================================================
// artwork-form.js - Eser ekleme ve düzenleme sayfası
// =========================================================

const form = document.getElementById("artworkForm");
const formTitle = document.getElementById("formTitle");
const formSubtitle = document.getElementById("formSubtitle");
const saveBtn = document.getElementById("saveBtn");
const cancelBtn = document.getElementById("cancelEditBtn");
const categorySelect = document.getElementById("artCategory");
const imageInput = document.getElementById("artImage");
const storageInfo = document.getElementById("storageInfo");

// ?id=... varsa eseri düzenliyoruz, ?museum=... varsa o müzeye yeni eser ekliyoruz
const artworkId = getParam("id");
const editingArtwork = artworkId ? getArtwork(artworkId) : null;
const museumId = editingArtwork ? editingArtwork.museumId : getParam("museum");
const museum = museumId ? getMuseum(museumId) : null;

if (!museum || (artworkId && !editingArtwork)) {
  form.replaceWith(makeNotFound("Eser ya da müze bulunamadı."));
  formTitle.textContent = "Sayfa bulunamadı.";
} else {
  initForm();
}

function initForm() {
  // Kategori listesini doldur
  CATEGORIES.forEach(category => {
    const option = document.createElement("option");
    option.value = category;
    option.textContent = category;
    categorySelect.appendChild(option);
  });

  formSubtitle.textContent = "Müze: " + museum.name;
  showStorageInfo();

  if (editingArtwork) {
    document.title = "Eseri Düzenle | INTERNET MUSEUM";
    formTitle.textContent = "Eseri düzenle.";
    saveBtn.textContent = "DEĞİŞİKLİKLERİ KAYDET";
    document.getElementById("artTitle").value = editingArtwork.title;
    categorySelect.value = editingArtwork.category;
    document.getElementById("artArtist").value = editingArtwork.artist || "";
    document.getElementById("artDate").value = editingArtwork.date || "";
    document.getElementById("artText").value = editingArtwork.description;
    showMessage("Yeni fotoğraf seçmezsen mevcut fotoğraf korunur.", "");
  } else {
    document.title = "Eser Ekle | INTERNET MUSEUM";
    imageInput.required = true;     // yeni eserde fotoğraf zorunlu
  }

  cancelBtn.addEventListener("click", () => {
    window.location.href = editingArtwork
      ? "artwork.html?id=" + encodeURIComponent(editingArtwork.id)
      : "museum.html?id=" + encodeURIComponent(museum.id);
  });

  form.addEventListener("submit", onSubmit);
  setupFormValidation(form);
}

// Tarayıcının bu site için ayırdığı alanı gösterir
function showStorageInfo() {
  getStorageEstimate().then(info => {
    if (info) {
      storageInfo.textContent = "Depolama: " + formatSize(info.usedMB) + " kullanıldı, yaklaşık " +
        formatSize(info.quotaMB) + " alan var.";
    }
  });
}

async function onSubmit(event) {
  event.preventDefault();

  const title = document.getElementById("artTitle").value.trim();
  const category = categorySelect.value;
  const artist = document.getElementById("artArtist").value.trim();
  const date = document.getElementById("artDate").value.trim();
  const description = document.getElementById("artText").value.trim();
  const imageFile = imageInput.files[0];

  if (!title || !category || !description) {
    showMessage("Lütfen başlık, kategori ve açıklama alanlarını doldur.", "error");
    return;
  }

  if (imageFile) {
    const problem = checkImageFile(imageFile);
    if (problem) {
      showMessage(problem, "error");
      return;
    }
  }

  saveBtn.disabled = true;

  // 1. Yeni fotoğraf seçildiyse küçült ve fotoğraf veritabanına koy
  let newImage = "";
  if (imageFile) {
    try {
      showMessage("Fotoğraf hazırlanıyor...", "");
      const blob = await resizeImage(imageFile, 1400, 0.82);
      newImage = await saveImageBlob(blob);
    } catch (error) {
      logError(error);
      saveBtn.disabled = false;
      showMessage(errorText(error, "Fotoğraf kaydedilemedi. Tarayıcı depolaması dolu olabilir."), "error");
      return;
    }
  }

  // 2. Eser kaydını hazırla
  const now = new Date().toISOString();
  const artworks = getArtworks();
  let artwork;
  let oldImage = "";

  if (editingArtwork) {
    artwork = artworks.find(a => a.id === editingArtwork.id);
    if (!artwork) {
      await deleteImageRef(newImage).catch(() => {});
      saveBtn.disabled = false;
      showMessage("Bu eser artık yok. Başka bir sekmede silinmiş olabilir.", "error");
      return;
    }
    oldImage = artwork.image;
    artwork.title = title;
    artwork.category = category;
    artwork.artist = artist;
    artwork.date = date;
    artwork.description = description;
    if (newImage) {
      artwork.image = newImage;
    }
    artwork.updatedAt = now;
  } else {
    artwork = {
      id: createId("a"),
      museumId: museum.id,
      title,
      category,
      artist,
      date,
      description,
      image: newImage,
      createdAt: now,
      updatedAt: now
    };
    artworks.push(artwork);
  }

  // 3. Kaydet. Olmazsa az önce eklediğimiz fotoğrafı geri sil
  if (!saveArtworks(artworks)) {
    await deleteImageRef(newImage).catch(() => {});
    saveBtn.disabled = false;
    showMessage("Eser kaydedilemedi. Tarayıcı depolaması dolu olabilir.", "error");
    return;
  }

  // 4. Fotoğraf değiştiyse eskisini sil
  if (newImage && oldImage) {
    await deleteImageRef(oldImage).catch(() => {});
  }
  setFlash(editingArtwork ? "Eser güncellendi." : "Eser eklendi.", "success");
  window.location.href = "artwork.html?id=" + encodeURIComponent(artwork.id);
}