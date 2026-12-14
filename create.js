// =========================================================
// create.js - Müze oluşturma ve düzenleme sayfası
// =========================================================

const form = document.getElementById("museumForm");
const formTitle = document.getElementById("formTitle");
const saveBtn = document.getElementById("saveBtn");
const cancelBtn = document.getElementById("cancelEditBtn");

// Adreste ?id=... varsa düzenleme modundayız
const editId = getParam("id");
const editingMuseum = editId ? getMuseum(editId) : null;

if (editId && !editingMuseum) {
  form.replaceWith(makeNotFound("Düzenlemek istediğin müze bulunamadı."));
  formTitle.textContent = "Müze bulunamadı.";
} else {
  initForm();
}

function initForm() {
  // Düzenleme modunda mevcut bilgileri forma doldur
  if (editingMuseum) {
    document.title = "Müzeyi Düzenle | INTERNET MUSEUM";
    formTitle.textContent = "Müzeni düzenle.";
    saveBtn.textContent = "DEĞİŞİKLİKLERİ KAYDET";
    document.getElementById("museumTitle").value = editingMuseum.name;
    document.getElementById("museumOwner").value = editingMuseum.owner;
    document.getElementById("museumText").value = editingMuseum.description;
    showMessage("Yeni fotoğraf seçmezsen mevcut kapak fotoğrafı korunur.", "");
  }

  // Vazgeç: geldiğimiz yere dön
  cancelBtn.addEventListener("click", () => {
    window.location.href = editingMuseum
      ? "museum.html?id=" + encodeURIComponent(editingMuseum.id)
      : "index.html";
  });

  form.addEventListener("submit", onSubmit);
}

async function onSubmit(event) {
  event.preventDefault();

  const name = document.getElementById("museumTitle").value.trim();
  const owner = document.getElementById("museumOwner").value.trim();
  const description = document.getElementById("museumText").value.trim();
  const coverFile = document.getElementById("museumCover").files[0];

  if (!name || !owner || !description) {
    showMessage("Lütfen zorunlu alanların hepsini doldur.", "error");
    return;
  }

  if (coverFile) {
    const problem = checkImageFile(coverFile);
    if (problem) {
      showMessage(problem, "error");
      return;
    }
  }

  saveBtn.disabled = true;

  // 1. Yeni fotoğraf seçildiyse küçült ve fotoğraf veritabanına koy
  let newCover = "";
  if (coverFile) {
    try {
      showMessage("Fotoğraf hazırlanıyor...", "");
      const blob = await resizeImage(coverFile, 1600, 0.82);
      newCover = await saveImageBlob(blob);
    } catch (error) {
      logError(error);
      saveBtn.disabled = false;
      showMessage(errorText(error, "Fotoğraf kaydedilemedi. Tarayıcı depolaması dolu olabilir."), "error");
      return;
    }
  }

  // 2. Müze kaydını hazırla
  const now = new Date().toISOString();
  const museums = getMuseums();
  let museum;
  let oldCover = "";

  if (editingMuseum) {
    museum = museums.find(m => m.id === editingMuseum.id);
    if (!museum) {
      await deleteImageRef(newCover).catch(() => {});
      saveBtn.disabled = false;
      showMessage("Bu müze artık yok. Başka bir sekmede silinmiş olabilir.", "error");
      return;
    }
    oldCover = museum.cover;
    museum.name = name;
    museum.owner = owner;
    museum.description = description;
    if (newCover) {
      museum.cover = newCover;
    }
    museum.updatedAt = now;
  } else {
    museum = {
      id: createId("m"),
      name,
      owner,
      description,
      cover: newCover,
      createdAt: now,
      updatedAt: now
    };
    museums.push(museum);
  }

  // 3. Kaydet. Olmazsa az önce eklediğimiz fotoğrafı geri sil
  if (!saveMuseums(museums)) {
    await deleteImageRef(newCover).catch(() => {});
    saveBtn.disabled = false;
    showMessage("Müze kaydedilemedi. Tarayıcı depolaması dolu olabilir.", "error");
    return;
  }

  // 4. Kapak değiştiyse eski kapağı sil
  if (newCover && oldCover) {
    await deleteImageRef(oldCover).catch(() => {});
  }

  window.location.href = "museum.html?id=" + encodeURIComponent(museum.id);
}