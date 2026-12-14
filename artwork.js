// =========================================================
// artwork.js - Eser detay sayfası
// =========================================================

const artwork = getArtwork(getParam("id"));
const artworkView = document.getElementById("artworkView");
const backLink = document.getElementById("backLink");

if (!artwork) {
  artworkView.appendChild(makeNotFound("Bu eser bulunamadı. Silinmiş olabilir."));
} else {
  const museum = getMuseum(artwork.museumId);

  document.title = artwork.title + " | INTERNET MUSEUM";

  if (museum) {
    backLink.href = "museum.html?id=" + encodeURIComponent(museum.id);
    backLink.textContent = "← " + museum.name;
  }

  renderArtwork(museum);
}

function renderArtwork(museum) {
  const layout = makeEl("article", "artwork-detail");

  // Sol: fotoğraf
  layout.appendChild(makeImage(artwork.image, artwork.title, "artwork-image"));

  // Sağ: bilgiler
  const info = makeEl("div", "artwork-info");

  if (artwork.category) {
    info.appendChild(makeEl("span", "artwork-label", artwork.category));
  }
  info.appendChild(makeEl("h1", "", artwork.title));

  if (artwork.date) {
    info.appendChild(makeEl("p", "artwork-meta", "Tarih / Dönem: " + artwork.date));
  }
  if (artwork.artist) {
    info.appendChild(makeEl("p", "artwork-meta", "Sanatçı: " + artwork.artist));
  }

  info.appendChild(makeEl("p", "artwork-desc", artwork.description));

  if (museum) {
    const museumLine = makeEl("p", "artwork-meta", "Sergilendiği müze: ");
    const museumLink = makeEl("a", "", museum.name);
    museumLink.href = "museum.html?id=" + encodeURIComponent(museum.id);
    museumLine.appendChild(museumLink);
    info.appendChild(museumLine);
  }

  // Butonlar
  const actions = makeEl("div", "museum-actions");

  const editLink = makeEl("a", "", "Düzenle");
  editLink.href = "artwork-form.html?id=" + encodeURIComponent(artwork.id);

  const deleteBtn = makeEl("button", "danger", "Eseri Sil");
  deleteBtn.type = "button";
  deleteBtn.addEventListener("click", () => onDeleteArtwork(museum));

  actions.append(editLink, deleteBtn);
  info.appendChild(actions);

  layout.appendChild(info);
  artworkView.appendChild(layout);
}

async function onDeleteArtwork(museum) {
  if (!confirm("Bu eseri silmek istediğine emin misin? Bu işlem geri alınamaz.")) {
    return;
  }

  const done = await deleteArtworkById(artwork.id);

  if (!done) {
    showMessage("Eser silinemedi.", "error");
    return;
  }

  setFlash("Eser silindi.", "success");
  window.location.href = museum
    ? "museum.html?id=" + encodeURIComponent(museum.id)
    : "index.html";
}