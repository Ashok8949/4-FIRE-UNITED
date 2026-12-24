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
    ["ai-studio.html","AI Studio","fa-wand-magic-sparkles"],
    ["settings.html","Settings","fa-gear"]
  ];
  const automation = [
    ["overviewPanel","Overview","fa-gauge-high"],
    ["newsPanel","Newsroom","fa-newspaper"],
    ["studioPanel","AI Studio · Approvals","fa-wand-magic-sparkles"],
    ["publishingPanel","Publishing","fa-calendar-check"],
    ["reportsPanel","Publishing Reports","fa-chart-line"],
    ["opsPanel","Live Operations","fa-tower-broadcast"],
    ["reelEditorPanel","Reel Editor","fa-clapperboard"],
    ["websiteIntelPanel","Website Intelligence","fa-globe"]
  ];
  const current = (location.pathname.split("/").pop() || "dashboard.html").toLowerCase();
  const panel = new URLSearchParams(location.search).get("panel") || "studioPanel";
  const onAutomation = current === "automation.html" || current === "ai-studio.html";
  const nav = document.createElement("aside");
  nav.className = "sidebar";
  nav.setAttribute("aria-label","Admin navigation");
  const regular = items.map(([href,label,icon]) => {
    const active = current === href;
    return '<li'+(active?' class="active"':'')+'><a href="'+href+'"'+(active?' aria-current="page"':'')+'><i class="fa-solid '+icon+'"></i><span>'+label+'</span></a></li>';
  }).join("");
  const sub = automation.map(([id,label,icon]) =>
    '<a class="fu-automation-subitem'+(onAutomation && panel===id?' active':'')+'" href="ai-studio.html?panel='+encodeURIComponent(id)+'"><i class="fa-solid '+icon+'"></i><span>'+label+'</span></a>'
  ).join("");
  nav.innerHTML = '<div class="logo"><img src="../images/logo/logo.png" alt="4FU"><h2>4 FIRE UNITED</h2></div><ul>' +
    regular +
    '<li class="fu-automation-group'+(onAutomation?' active open':'')+'"><button type="button" class="fu-automation-toggle" aria-expanded="'+(onAutomation?'true':'false')+'"><i class="fa-solid fa-robot"></i><span>Automation</span><i class="fa-solid fa-chevron-down fu-automation-chevron"></i></button><div class="fu-automation-submenu" '+(onAutomation?'':'hidden')+'>'+sub+'</div></li>' +
    '</ul>';
  const style = document.createElement("style");
  style.textContent = `
    .sidebar .fu-automation-group{display:block!important}
    .sidebar .fu-automation-toggle{width:100%;display:flex;align-items:center;gap:12px;padding:12px 16px;border:0;background:transparent;color:inherit;text-align:left;font:inherit;cursor:pointer}
    .sidebar .fu-automation-toggle>span{flex:1}
    .sidebar .fu-automation-chevron{font-size:10px;transition:transform .2s}
    .sidebar .fu-automation-group.open .fu-automation-chevron{transform:rotate(180deg)}
    .sidebar .fu-automation-submenu{display:grid;gap:3px;padding:4px 8px 9px 18px}
    .sidebar .fu-automation-submenu[hidden]{display:none}
    .sidebar .fu-automation-subitem{display:flex;align-items:center;gap:10px;padding:9px 10px;border-radius:8px;color:inherit;text-decoration:none;font-size:12px;opacity:.82}
    .sidebar .fu-automation-subitem:hover,.sidebar .fu-automation-subitem.active{opacity:1;background:rgba(255,123,0,.13);color:#ff9b45}
    .sidebar .fu-automation-subitem i{width:15px;text-align:center}
  `;
  document.head.appendChild(style);
  nav.querySelector(".fu-automation-toggle").addEventListener("click", () => {
    const group = nav.querySelector(".fu-automation-group");
    const submenu = nav.querySelector(".fu-automation-submenu");
    const expanded = group.classList.toggle("open");
    submenu.hidden = !expanded;
    nav.querySelector(".fu-automation-toggle").setAttribute("aria-expanded",String(expanded));
  });
  const old = document.querySelector(".sidebar");
  if (old) old.replaceWith(nav);
  else document.body.insertBefore(nav,document.body.firstChild);
  document.documentElement.classList.add("fu-admin-shell-ready");
})();