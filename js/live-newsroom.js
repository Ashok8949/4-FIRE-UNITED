(() => {
  "use strict";
  const API = "https://feature-4fu-notification-admin-dashboard-4fu-automation-worker.4fu-freefire.workers.dev/api/public/news?limit=12";
  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  }[ch]));
  const dateLabel = value => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "Recently" : date.toLocaleDateString("en-IN", {
      day:"2-digit", month:"short", year:"numeric"
    });
  };
  async function loadLiveNews() {
    const grid = document.getElementById("fourfu-live-news-grid");
    const state = document.getElementById("fourfu-live-news-state");
    if (!grid || !state) return;
    try {
      const response = await fetch(API, { cache:"no-store", headers:{accept:"application/json"} });
      if (!response.ok) throw new Error("News feed HTTP " + response.status);
      const payload = await response.json();
      const items = Array.isArray(payload.news) ? payload.news : [];
      if (!items.length) {
        state.textContent = "Verified Free Fire news will appear here automatically as new reports pass source and AI checks.";
        grid.innerHTML = "";
        return;
      }
      state.textContent = "LIVE FEED · Updated " + new Date(payload.updatedAt || Date.now()).toLocaleTimeString("en-IN");
      grid.innerHTML = items.map(item => {
        const title = escapeHtml(item.title);
        const summary = escapeHtml(item.summary || "Open the original report for details.");
        const source = escapeHtml(item.sourceName || "Verified source");
        const region = escapeHtml(item.region || "Global");
        const href = /^https?:\\/\\//i.test(item.url || "") ? escapeHtml(item.url) : "#";
        return '<article class="fourfu-live-news-card">' +
          '<div class="fourfu-live-news-meta"><span>' + region + '</span><span>' + dateLabel(item.publishedAt) + '</span></div>' +
          '<h3>' + title + '</h3><p>' + summary + '</p>' +
          '<div class="fourfu-live-news-footer"><small>' + source + '</small>' +
          (href !== "#" ? '<a href="' + href + '" target="_blank" rel="noopener noreferrer">READ SOURCE <i class="fa-solid fa-arrow-up-right-from-square"></i></a>' : "") +
          '</div></article>';
      }).join("");
      const cards = Array.from(grid.querySelectorAll(".fourfu-live-news-card"));
      let active = 0;
      const paint = () => cards.forEach((card, index) => {
        let offset = index - active;
        const half = cards.length / 2;
        if (offset > half) offset -= cards.length;
        if (offset < -half) offset += cards.length;
        const distance = Math.abs(offset);
        card.style.setProperty("--offset", offset);
        card.style.setProperty("--scale", distance === 0 ? "1" : distance === 1 ? ".82" : ".68");
        card.style.setProperty("--opacity", distance > 2 ? "0" : distance === 0 ? "1" : distance === 1 ? ".72" : ".35");
        card.style.setProperty("--blur", distance > 1 ? "1px" : "0");
        card.style.setProperty("--z", String(10 - distance));
        card.classList.toggle("is-active", distance === 0);
        card.setAttribute("aria-hidden", distance > 2 ? "true" : "false");
      });
      let controls = grid.parentElement.querySelector(".fourfu-news-controls");
      if (!controls) {
        controls = document.createElement("div");
        controls.className = "fourfu-news-controls";
        controls.innerHTML = '<button type="button" aria-label="Previous news" data-news-dir="-1"><i class="fa-solid fa-chevron-left"></i></button><span class="fourfu-news-count" aria-live="polite"></span><button type="button" aria-label="Next news" data-news-dir="1"><i class="fa-solid fa-chevron-right"></i></button>';
        grid.insertAdjacentElement("afterend", controls);
        controls.addEventListener("click", event => {
          const button = event.target.closest("button[data-news-dir]");
          if (!button) return;
          active = (active + Number(button.dataset.newsDir) + cards.length) % cards.length;
          paint();
        });
        let touchStart = 0;
        grid.addEventListener("touchstart", event => { touchStart = event.changedTouches[0].clientX; }, {passive:true});
        grid.addEventListener("touchend", event => {
          const delta = event.changedTouches[0].clientX - touchStart;
          if (Math.abs(delta) > 45) {
            active = (active + (delta < 0 ? 1 : -1) + cards.length) % cards.length;
            paint();
          }
        }, {passive:true});
      }
      controls.querySelector(".fourfu-news-count").textContent = String(active + 1).padStart(2,"0") + " / " + String(cards.length).padStart(2,"0");
      paint();
      const updateCount = () => { controls.querySelector(".fourfu-news-count").textContent = String(active + 1).padStart(2,"0") + " / " + String(cards.length).padStart(2,"0"); };
      controls.addEventListener("click", updateCount);

    } catch (error) {
      console.warn("4FU live newsroom unavailable:", error);
      state.textContent = "Live newsroom is reconnecting. Existing website sections are unaffected.";
    }
  }
  function start() {
    loadLiveNews();
    clearInterval(window.__4FU_PUBLIC_NEWS_REFRESH);
    window.__4FU_PUBLIC_NEWS_REFRESH = setInterval(loadLiveNews, 5 * 60 * 1000);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, {once:true});
  else start();
})();