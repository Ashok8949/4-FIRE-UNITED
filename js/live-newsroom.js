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
        const href = /^https?:\/\//i.test(item.url || "") ? escapeHtml(item.url) : "#";
        return '<article class="fourfu-live-news-card">' +
          '<div class="fourfu-live-news-meta"><span>' + region + '</span><span>' + dateLabel(item.publishedAt) + '</span></div>' +
          '<h3>' + title + '</h3><p>' + summary + '</p>' +
          '<div class="fourfu-live-news-footer"><small>' + source + '</small>' +
          (href !== "#" ? '<a href="' + href + '" target="_blank" rel="noopener noreferrer">READ SOURCE <i class="fa-solid fa-arrow-up-right-from-square"></i></a>' : "") +
          '</div></article>';
      }).join("");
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