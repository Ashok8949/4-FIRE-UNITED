/* 4FU shared admin navigation: one source of truth for every admin screen. */
(() => {
  const items = [
    ["dashboard.html","Dashboard","fa-house"],
    ["players.html","Players","fa-users"],
    ["tournaments.html","Tournaments","fa-trophy"],
    ["gallery.html","Gallery","fa-image"],
    ["clips.html","Clips","fa-film"],
    ["announcements.html","Announcements","fa-bullhorn"],
    ["messages.html","Messages","fa-envelope"],
    ["applications.html","Applications","fa-file-circle-check"],
    ["challenge-registrations.html","Challenges","fa-fire"],
    ["notifications.html","Notifications","fa-bell"],
    ["telegram-deliveries.html","Telegram Delivery","fa-paper-plane"],
    ["reel-studio.html","Reel Studio","fa-film"],
    ["settings.html","Settings","fa-gear"]
  ];
  const current = (location.pathname.split("/").pop() || "dashboard.html").toLowerCase();
  const panel = new URLSearchParams(location.search).get("panel") || "studioPanel";
  const nav = document.createElement("aside");
  nav.className = "sidebar";
  nav.setAttribute("aria-label","Admin navigation");
  const regular = items.map(([href,label,icon]) => {
    const active = current === href;
    return '<li'+(active?' class="active"':'')+'><a href="'+href+'"'+(active?' aria-current="page"':'')+'><i class="fa-solid '+icon+'"></i><span>'+label+'</span></a></li>';
  }).join("");
  nav.innerHTML = '<div class="logo"><img src="../images/logo/logo.png" alt="4FU"><h2>4 FIRE UNITED</h2></div><ul>' +
    regular +
    '</ul>';
  const old = document.querySelector(".sidebar");
  if (old) old.replaceWith(nav);
  else document.body.insertBefore(nav,document.body.firstChild);
  document.documentElement.classList.add("fu-admin-shell-ready");
})();