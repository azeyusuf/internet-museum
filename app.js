// =========================================================
// app.js - Ana sayfa: arama, filtreleme, müze ve eser listesi
// =========================================================

const searchInput = document.getElementById("searchInput");
const categoryFilter = document.getElementById("categoryFilter");
const clearButton = document.getElementById("clearFilters");
const resultInfo = document.getElementById("resultInfo");
const museumGrid = document.getElementById("museumGrid");
const artworkGrid = document.getElementById("artworkGrid");

let isFirstRender = true;     // animasyon yalnızca ilk çizimde oynasın

// Kategori listesini açılır menüye doldur
CATEGORIES.forEach(category => {
  const option = document.createElement("option");
  option.value = category;
  option.textContent = category;
  categoryFilter.appendChild(option);
});

function clearFilters() {
  searchInput.value = "";
  categoryFilter.value = "";
  renderResults();
}

// Liste boşken gösterilecek kutu
// kind: "müze" veya "eser", hasNoData: hiç kayıt yok mu?
function makeEmptyResults(kind, hasNoData, museumCount) {
  if (hasNoData && kind === "müze") {
    return makeEmptyState({
      icon: "🏛️",
      title: "Henüz hiç müze yok",
      text: "İlk dijital müzeni oluşturarak başla.",
      actionText: "Müzeni Oluştur",
      actionHref: "create.html"
    });
  }

  if (hasNoData) {
    return makeEmptyState({
      icon: "🖼️",
      title: "Henüz hiç eser yok",
      text: museumCount > 0
        ? "Bir müzeni açıp \"+ Eser Ekle\" ile ilk eserini ekle."
        : "Önce bir müze oluştur, sonra eserlerini ekle.",
      actionText: museumCount > 0 ? "" : "Müzeni Oluştur",
      actionHref: museumCount > 0 ? "" : "create.html"
    });
  }

  return makeEmptyState({
    icon: "🔍",
    title: "Aramana uygun " + kind + " bulunamadı",
    text: "Farklı bir kelime dene ya da filtreleri temizle.",
    actionText: "Filtreleri Temizle",
    onAction: clearFilters
  });
}

// Arama ve filtreye göre müzeleri ve eserleri ekrana çizer
function renderResults() {
  const query = searchInput.value.trim().toLocaleLowerCase("tr-TR");
  const category = categoryFilter.value;

  const museums = getMuseums().sort(newestFirst);
  const artworks = getArtworks().sort(newestFirst);

  // Müze adını ve eser sayısını çabuk bulmak için iki sözlük hazırla
  const museumNames = {};
  const artworkCounts = {};
  museums.forEach(m => {
    museumNames[m.id] = m.name;
  });
  artworks.forEach(a => {
    artworkCounts[a.museumId] = (artworkCounts[a.museumId] || 0) + 1;
  });

  // Eserleri filtrele
  const foundArtworks = artworks.filter(a => {
    if (category && a.category !== category) {
      return false;
    }
    const text = [a.title, a.artist, a.description, a.category, a.date, museumNames[a.museumId]]
      .join(" ")
      .toLocaleLowerCase("tr-TR");
    return text.includes(query);
  });

  // Müzeleri filtrele
  const foundMuseums = museums.filter(m => {
    if (category) {
      const hasCategory = artworks.some(a => a.museumId === m.id && a.category === category);
      if (!hasCategory) {
        return false;
      }
    }
    const text = [m.name, m.owner, m.description].join(" ").toLocaleLowerCase("tr-TR");
    return text.includes(query);
  });

  // Animasyon sınıfı: yalnızca ilk çizimde açık
  museumGrid.classList.toggle("animate", isFirstRender);
  artworkGrid.classList.toggle("animate", isFirstRender);
  isFirstRender = false;

  // Ekrana çiz
  museumGrid.innerHTML = "";
  if (foundMuseums.length === 0) {
    museumGrid.appendChild(makeEmptyResults("müze", museums.length === 0, museums.length));
  }
  foundMuseums.forEach(m => {
    museumGrid.appendChild(createMuseumCard(m, artworkCounts[m.id] || 0));
  });

  artworkGrid.innerHTML = "";
  if (foundArtworks.length === 0) {
    artworkGrid.appendChild(makeEmptyResults("eser", artworks.length === 0, museums.length));
  }
  foundArtworks.forEach(a => {
    artworkGrid.appendChild(createArtworkCard(a, museumNames[a.museumId]));
  });

  // Sonuç bilgisi
  const isFiltering = query !== "" || category !== "";
  resultInfo.textContent = foundMuseums.length + " müze, " + foundArtworks.length + " eser " +
    (isFiltering ? "bulundu." : "var.");
}

// Vitrin: en çok esere sahip 3 müze ve en son eklenen 4 eser
function renderShowcase() {
  const museums = getMuseums();
  const artworks = getArtworks().sort(newestFirst);

  const museumNames = {};
  const artworkCounts = {};
  museums.forEach(m => {
    museumNames[m.id] = m.name;
  });
  artworks.forEach(a => {
    artworkCounts[a.museumId] = (artworkCounts[a.museumId] || 0) + 1;
  });

  // Önce eser sayısına, eşitse yenilik sırasına göre sırala
  const featured = museums
    .filter(m => artworkCounts[m.id] > 0)
    .sort((a, b) => artworkCounts[b.id] - artworkCounts[a.id] || newestFirst(a, b))
    .slice(0, 3);

  const latest = artworks.slice(0, 4);

  const featuredGrid = document.getElementById("featuredMuseums");
  const latestGrid = document.getElementById("latestArtworks");

  featuredGrid.classList.add("animate");
  latestGrid.classList.add("animate");

  featuredGrid.innerHTML = "";
  featured.forEach(m => {
    featuredGrid.appendChild(createMuseumCard(m, artworkCounts[m.id]));
  });

  latestGrid.innerHTML = "";
  latest.forEach(a => {
    latestGrid.appendChild(createArtworkCard(a, museumNames[a.museumId]));
  });

  // Gösterecek bir şey yoksa bölümü gizle
  document.getElementById("one-cikan").hidden = featured.length === 0;
  document.getElementById("yeni-eserler").hidden = latest.length === 0;
}

// Olaylar
searchInput.addEventListener("input", renderResults);
categoryFilter.addEventListener("change", renderResults);
clearButton.addEventListener("click", clearFilters);

// Koleksiyon kartlarına tıklayınca o kategoriyi seç
document.querySelectorAll(".collection[data-category]").forEach(tile => {
  tile.addEventListener("click", () => {
    categoryFilter.value = tile.dataset.category;
    searchInput.value = "";
    renderResults();
  });
});

// Sayfa açılınca
renderShowcase();
renderResults();