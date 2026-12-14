// =========================================================
// museum.js - Müze detay sayfası
// =========================================================

const museumId = getParam("id");
const museum = museumId ? getMuseum(museumId) : null;

const museumView = document.getElementById("museumView");
const artworksSection = document.getElementById("artworksSection");
const artworkGrid = document.getElementById("artworkGrid");

if (!museum) {
  museumView.appendChild(makeNotFound("Bu müze bulunamadı."));
  artworksSection.hidden = true;
} else {
  document.title = museum.name + " | INTERNET MUSEUM";
  renderMuseum();
  renderArtworks();
}

// Müzenin afişini, bilgilerini ve butonlarını çizer
function renderMuseum() {
  const artworkCount = getArtworksOfMuseum(museum.id).length;

  const view = makeEl("article", "museum-view");

  // Afiş
  const banner = makeEl("div", "museum-banner");
  const cover = makeImage(museum.cover || DEFAULT_COVER, museum.name + " müzesinin kapak fotoğrafı", "museum-cover");

  const bannerText = makeEl("div", "museum-banner-text");
  bannerText.append(
    makeEl("span", "museum-label", "DİJİTAL MÜZE"),
    makeEl("h1", "", museum.name),
    makeEl("p", "museum-owner", "Oluşturan: " + museum.owner)
  );
  banner.append(cover, bannerText);

  // Alt kısım
  const body = makeEl("div", "museum-body");
  body.appendChild(makeEl("p", "museum-desc", museum.description));

  const dateText = formatDate(museum.createdAt);
  body.appendChild(makeEl("p", "museum-date",
    artworkCount + " eser" + (dateText ? " · Oluşturulma tarihi: " + dateText : "")));

  // Butonlar
  const actions = makeEl("div", "museum-actions");

  const addLink = makeEl("a", "", "+ Eser Ekle");
  addLink.href = "artwork-form.html?museum=" + encodeURIComponent(museum.id);

  const editLink = makeEl("a", "", "Müzeyi Düzenle");
  editLink.href = "create.html?id=" + encodeURIComponent(museum.id);

  const deleteBtn = makeEl("button", "danger", "Müzeyi Sil");
  deleteBtn.type = "button";
  deleteBtn.addEventListener("click", onDeleteMuseum);

  actions.append(addLink, editLink, deleteBtn);
  body.appendChild(actions);

  view.append(banner, body);
  museumView.appendChild(view);
}

// Müzedeki eserleri çizer
function renderArtworks() {
  const artworks = getArtworksOfMuseum(museum.id).sort(newestFirst);

  artworkGrid.innerHTML = "";

  if (artworks.length === 0) {
    artworkGrid.appendChild(makeEmptyState({
      icon: "🖼️",
      title: "Bu müzede henüz eser yok",
      text: "İlk eserini ekleyerek müzeni doldurmaya başla.",
      actionText: "+ Eser Ekle",
      actionHref: "artwork-form.html?museum=" + encodeURIComponent(museum.id)
    }));
    return;
  }

  artworkGrid.classList.add("animate");
  artworks.forEach(a => {
    artworkGrid.appendChild(createArtworkCard(a, ""));
  });
}

// Müzeyi (ve içindeki eserleri) siler
async function onDeleteMuseum() {
  const count = getArtworksOfMuseum(museum.id).length;
  const question = count > 0
    ? "Bu müzeyi ve içindeki " + count + " eseri silmek istediğine emin misin? Bu işlem geri alınamaz."
    : "Bu müzeyi silmek istediğine emin misin? Bu işlem geri alınamaz.";

  if (!confirm(question)) {
    return;
  }

  const done = await deleteMuseumById(museum.id);

  if (!done) {
    showMessage("Müze silinemedi.", "error");
    return;
  }

  setFlash("Müze silindi.", "success");
  window.location.href = "index.html";
}