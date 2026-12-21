const baseWords = window.WORDWANDER_WORDS;
const locales = window.WORDWANDER_I18N;
const categoryKeys = ["all", "relationship", "daily", "nature", "travel", "feelings", "philosophy"];
const $ = (id) => document.getElementById(id);
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
let localeCode = "zh-CN";
let locale = locales[localeCode];
let words = [];
let currentIndex = 0;
let activeCategory = "all";
let expanded = false;
let isShuffling = false;
let toastTimer;
let favorites = loadJSON("wordwander-favorites", []);

function loadJSON(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) || fallback; }
  catch { return fallback; }
}

function saveJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
}

function template(text, values) {
  return text.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? "");
}

function localizeWords() {
  words = baseWords.map(item => ({
    ...item,
    categoryKey: item.category,
    category: locale.categories[item.category],
    language: locale.languages[item.language],
    ...locale.words[item.id]
  }));
}

function showToast(message) {
  clearTimeout(toastTimer);
  $("toast").textContent = message;
  $("toast").classList.add("show");
  toastTimer = setTimeout(() => $("toast").classList.remove("show"), 2400);
}

function updateFavoriteButton() {
  const saved = favorites.includes(words[currentIndex].id);
  $("favorite").setAttribute("aria-pressed", String(saved));
  $("favorite").textContent = saved ? locale.ui.saved : locale.ui.save;
  $("favorite-count").textContent = favorites.length;
}

function shareURL(item) {
  const url = new URL(location.href);
  url.searchParams.set("lang", localeCode);
  url.hash = `word=${item.id}`;
  return url.toString();
}

function renderWord(index, updateHash = true) {
  currentIndex = index;
  const item = words[index];
  $("card-category").textContent = item.category;
  $("card-number").textContent = String(index + 1).padStart(3, "0");
  $("word-language").textContent = item.language;
  $("word").textContent = item.word;
  $("word").dataset.long = String(item.word.length > 12);
  $("pronunciation").textContent = item.pronunciation;
  $("literal").textContent = item.literal;
  $("quip").textContent = item.quip;
  $("card-index").textContent = `${String(index + 1).padStart(2, "0")} / ${words.length}`;
  updateFavoriteButton();
  document.title = `${item.word} | ${locale.ui.siteName}`;
  if (updateHash) history.replaceState(null, "", shareURL(item));
}

function shuffleWord() {
  if (isShuffling) return;
  isShuffling = true;
  $("shuffle").disabled = true;
  const candidates = words.map((_, i) => i).filter(i => i !== currentIndex && (activeCategory === "all" || words[i].categoryKey === activeCategory));
  const next = candidates.length ? candidates[Math.floor(Math.random() * candidates.length)] : currentIndex;
  $("word-card").classList.add("is-leaving");
  setTimeout(() => {
    renderWord(next);
    $("word-card").classList.remove("is-leaving");
    $("shuffle").disabled = false;
    isShuffling = false;
  }, reducedMotion.matches ? 0 : 190);
}

function stepWord(direction) {
  if (isShuffling) return;
  const list = filteredWords();
  if (list.length < 2) return;
  const position = list.findIndex(item => item.index === currentIndex);
  const nextPosition = position === -1
    ? (direction > 0 ? 0 : list.length - 1)
    : (position + direction + list.length) % list.length;
  const card = $("word-card");
  const exitClass = direction > 0 ? "page-exit-left" : "page-exit-right";
  const enterClass = direction > 0 ? "page-enter-right" : "page-enter-left";
  isShuffling = true;
  $("previous-word").disabled = true;
  $("next-word").disabled = true;
  resetSwipe();
  card.classList.add(exitClass);
  const delay = reducedMotion.matches ? 0 : 180;
  setTimeout(() => {
    renderWord(list[nextPosition].index);
    card.classList.remove(exitClass);
    card.classList.add(enterClass);
    requestAnimationFrame(() => requestAnimationFrame(() => card.classList.remove(enterClass)));
    setTimeout(() => {
      isShuffling = false;
      $("previous-word").disabled = false;
      $("next-word").disabled = false;
    }, delay);
  }, delay);
}

function scrollToWord() {
  const target = window.matchMedia("(max-width: 767px)").matches ? document.querySelector(".card-stage") : document.querySelector(".hero");
  target.scrollIntoView({ behavior: reducedMotion.matches ? "auto" : "smooth", block: "start" });
}

function renderFilters() {
  $("filters").replaceChildren();
  categoryKeys.forEach(category => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "filter";
    button.textContent = locale.categories[category];
    button.setAttribute("aria-pressed", String(category === activeCategory));
    button.addEventListener("click", () => {
      activeCategory = category;
      expanded = false;
      renderFilters();
      renderGrid();
    });
    $("filters").append(button);
  });
}

function filteredWords() {
  return words.map((item, index) => ({ ...item, index })).filter(item => activeCategory === "all" || item.categoryKey === activeCategory);
}

function renderGrid() {
  const list = filteredWords();
  const visible = expanded ? list : list.slice(0, 9);
  $("word-grid").replaceChildren();
  visible.forEach(item => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "word-tile";
    button.setAttribute("aria-label", template(locale.ui.viewWord, { language: item.language, word: item.word }));
    button.innerHTML = `<span class="tile-meta"><span>${item.language}</span><span>${item.category}</span></span><span class="tile-word">${item.word}</span><span class="tile-quip">${item.quip}</span><span class="tile-arrow" aria-hidden="true">↗</span>`;
    button.addEventListener("click", () => {
      renderWord(item.index);
      scrollToWord();
    });
    $("word-grid").append(button);
  });
  $("more").hidden = list.length <= 9;
  $("more").textContent = expanded ? locale.ui.showLess : template(locale.ui.showMore, { count: list.length - 9 });
}

function toggleFavorite() {
  const id = words[currentIndex].id;
  if (favorites.includes(id)) {
    favorites = favorites.filter(savedId => savedId !== id);
    showToast(locale.ui.removedToast);
  } else {
    favorites.push(id);
    showToast(locale.ui.savedToast);
  }
  saveJSON("wordwander-favorites", favorites);
  updateFavoriteButton();
  renderPocket();
}

function renderPocket() {
  const saved = words.filter(item => favorites.includes(item.id));
  if (!saved.length) {
    $("pocket-content").innerHTML = `<div class="empty"><div class="empty-mark">∅</div><h3>${locale.ui.emptyTitle}</h3><p>${locale.ui.emptyBody}</p></div>`;
    return;
  }
  const list = document.createElement("div");
  list.className = "pocket-list";
  saved.forEach(item => {
    const row = document.createElement("div");
    row.className = "pocket-item";
    const info = document.createElement("div");
    info.innerHTML = `<div class="pocket-word">${item.word}</div><div class="pocket-meaning">${item.language} · ${item.literal}</div>`;
    const actions = document.createElement("div");
    actions.className = "pocket-actions";
    const view = document.createElement("button");
    view.type = "button";
    view.textContent = locale.ui.view;
    view.addEventListener("click", () => {
      $("pocket").close();
      renderWord(words.findIndex(word => word.id === item.id));
      scrollToWord();
    });
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = locale.ui.remove;
    remove.addEventListener("click", () => {
      favorites = favorites.filter(id => id !== item.id);
      saveJSON("wordwander-favorites", favorites);
      updateFavoriteButton();
      renderPocket();
    });
    actions.append(view, remove);
    row.append(info, actions);
    list.append(row);
  });
  $("pocket-content").replaceChildren(list);
}

async function shareWord() {
  const item = words[currentIndex];
  const text = `${item.word} (${item.language})\n${item.literal}\n\n${item.quip}\n\n${locale.ui.shareFrom} ${shareURL(item)}`;
  try {
    await navigator.clipboard.writeText(text);
    showToast(locale.ui.copiedToast);
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.append(area);
    area.select();
    const copied = document.execCommand("copy");
    area.remove();
    showToast(copied ? locale.ui.copiedToast : locale.ui.copyError);
  }
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  $("theme-toggle").textContent = theme === "dark" ? locale.ui.themeLight : locale.ui.themeDark;
  $("theme-toggle").setAttribute("aria-label", theme === "dark" ? locale.ui.lightAria : locale.ui.darkAria);
  document.querySelector('meta[name="theme-color"]').content = theme === "dark" ? "#181817" : "#f3f3ed";
  saveJSON("wordwander-theme", JSON.stringify(theme));
}

function renderTicker() {
  const content = locale.ui.ticker.map(text => `<span>${text}</span><span>＊</span>`).join("");
  document.querySelector(".ticker-track").innerHTML = content + content;
}

function applyLocale(code) {
  localeCode = locales[code] ? code : "zh-CN";
  locale = locales[localeCode];
  saveJSON("wordwander-language", JSON.stringify(localeCode));
  document.documentElement.lang = locale.htmlLang;
  document.querySelector('meta[name="description"]').content = locale.description;
  $("language-select").value = localeCode;
  localizeWords();

  $("brand-name").textContent = locale.ui.siteName;
  document.querySelector(".brand").setAttribute("aria-label", locale.ui.brandAria);
  document.querySelector(".nav-actions").setAttribute("aria-label", locale.ui.navAria);
  $("language-select").setAttribute("aria-label", locale.ui.languageAria);
  $("pocket-open").innerHTML = `${locale.ui.pocket}<span class="count" id="favorite-count">0</span>`;
  $("hero-title").innerHTML = locale.ui.heroTitle;
  document.querySelector(".hero-intro").textContent = locale.ui.intro;
  $("shuffle").querySelector("span").textContent = locale.ui.shuffle;
  $("word-total").textContent = words.length;
  document.querySelector(".hero-note").innerHTML = `<span id="word-total">${words.length}</span>${template(locale.ui.note, { count: "" })}`;
  document.querySelector(".quip-label").textContent = locale.ui.quipLabel;
  $("share").textContent = locale.ui.share;
  $("previous-word").textContent = locale.ui.previous;
  $("next-word").textContent = locale.ui.next;
  $("swipe-hint").textContent = locale.ui.swipeHint;
  document.querySelector(".mobile-pager").setAttribute("aria-label", locale.ui.pagerAria);
  $("collection-title").textContent = locale.ui.collectionTitle;
  document.querySelector(".section-heading p").textContent = locale.ui.collectionIntro;
  $("filters").setAttribute("aria-label", locale.ui.filterAria);
  document.querySelector(".manifesto").setAttribute("aria-label", locale.ui.aboutAria);
  document.querySelector(".manifesto-big").innerHTML = locale.ui.manifestoTitle;
  document.querySelector(".manifesto-side p").textContent = locale.ui.manifestoBody;
  document.querySelector(".manifesto-side small").innerHTML = locale.ui.localNote;
  document.querySelector("footer span:last-child").textContent = locale.ui.footerTag;
  document.querySelector("footer span:first-child").textContent = `${locale.ui.siteName} · A SMALL MUSEUM OF WORDS`;
  $("pocket-title").textContent = locale.ui.pocketTitle;
  $("pocket-close").setAttribute("aria-label", locale.ui.closeAria);
  renderTicker();
  applyTheme(document.documentElement.dataset.theme || "light");
  renderWord(currentIndex, false);
  renderFilters();
  renderGrid();
  renderPocket();
}

let swipeGesture = null;

function resetSwipe() {
  swipeGesture = null;
  $("word-card").classList.remove("is-dragging");
  $("word-card").style.transform = "";
}

$("word-card").addEventListener("pointerdown", event => {
  if (isShuffling || !window.matchMedia("(max-width: 767px)").matches || event.target.closest("button, a")) return;
  swipeGesture = { id: event.pointerId, startX: event.clientX, startY: event.clientY, dx: 0, dy: 0, dragging: false };
  $("word-card").setPointerCapture(event.pointerId);
});

$("word-card").addEventListener("pointermove", event => {
  if (!swipeGesture || swipeGesture.id !== event.pointerId) return;
  swipeGesture.dx = event.clientX - swipeGesture.startX;
  swipeGesture.dy = event.clientY - swipeGesture.startY;
  const { dx, dy } = swipeGesture;
  if (!swipeGesture.dragging && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) swipeGesture.dragging = true;
  if (!swipeGesture.dragging) return;
  event.preventDefault();
  const offset = Math.max(-110, Math.min(110, dx * .65));
  $("word-card").classList.add("is-dragging");
  $("word-card").style.transform = `translateX(${offset}px) rotate(${offset * .018}deg)`;
});

$("word-card").addEventListener("pointerup", event => {
  if (!swipeGesture || swipeGesture.id !== event.pointerId) return;
  const { dx, dy, dragging } = swipeGesture;
  if (dragging && Math.abs(dx) >= 64 && Math.abs(dx) > Math.abs(dy) * 1.2) {
    stepWord(dx < 0 ? 1 : -1);
  } else {
    resetSwipe();
  }
});
$("word-card").addEventListener("pointercancel", resetSwipe);

$("previous-word").addEventListener("click", () => stepWord(-1));
$("next-word").addEventListener("click", () => stepWord(1));
$("shuffle").addEventListener("click", shuffleWord);
$("favorite").addEventListener("click", toggleFavorite);
$("share").addEventListener("click", shareWord);
$("more").addEventListener("click", () => { expanded = !expanded; renderGrid(); });
$("pocket-open").addEventListener("click", () => { renderPocket(); $("pocket").showModal(); });
$("pocket-close").addEventListener("click", () => $("pocket").close());
$("pocket").addEventListener("click", event => {
  const rect = $("pocket").getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) $("pocket").close();
});
$("theme-toggle").addEventListener("click", () => applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark"));
$("language-select").addEventListener("change", event => {
  applyLocale(event.target.value);
  renderWord(currentIndex);
});
document.addEventListener("keydown", event => {
  if (event.code === "Space" && !window.matchMedia("(max-width: 767px)").matches && !event.repeat && document.activeElement === document.body && !$("pocket").open) {
    event.preventDefault();
    shuffleWord();
  }
});

const query = new URLSearchParams(location.search);
const savedLocale = loadJSON("wordwander-language", null);
const browserLocale = navigator.language.toLowerCase();
const detectedLocale = browserLocale.startsWith("zh-tw") || browserLocale.startsWith("zh-hk") || browserLocale.includes("hant") ? "zh-TW" : browserLocale.startsWith("zh") ? "zh-CN" : "en";
const requestedLocale = query.get("lang") || savedLocale || detectedLocale;
const initialId = new URLSearchParams(location.hash.slice(1)).get("word");
currentIndex = Math.max(0, baseWords.findIndex(item => item.id === initialId));
applyTheme(loadJSON("wordwander-theme", null) || (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));
applyLocale(requestedLocale);
