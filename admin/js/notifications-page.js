let notifications = [];
let selectedNotifications = [];
const container = document.getElementById("allNotifications");

db.collection("notifications")
.orderBy("createdAt", "desc")
.onSnapshot((snapshot) => {

    container.innerHTML = "";

    notifications = [];

    if (snapshot.empty) {

        container.innerHTML = `
            <div class="dashboard-section">
                <h2>No Notifications</h2>
            </div>
        `;

        return;

    }

    snapshot.forEach((doc) => {

    notifications.push({

        id: doc.id,

        ...doc.data()

    });

});

renderNotifications();

});

const searchBox = document.getElementById("notificationSearch");
const filterBox = document.getElementById("notificationFilter");

searchBox.addEventListener("input", renderNotifications);
filterBox.addEventListener("change", renderNotifications);

document.getElementById("markAllRead").onclick = async () => {

    const snapshot = await db.collection("notifications")
        .where("isRead", "==", false)
        .get();

    if (snapshot.empty) {

        alert("No unread notifications.");

        return;

    }

    const batch = db.batch();

    snapshot.forEach(doc => {

        batch.update(doc.ref, {

            isRead: true

        });

    });

    await batch.commit();

};

function escapeNotificationText(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[char]);
}

function safeNotificationLink(value) {
    const link = String(value || "/player-dashboard.html").trim();
    if (link.startsWith("/") && !link.startsWith("//")) return link;
    try {
        const parsed = new URL(link, window.location.origin);
        return parsed.protocol === "https:" && parsed.origin === window.location.origin
            ? parsed.pathname + parsed.search + parsed.hash
            : "/player-dashboard.html";
    } catch (_) {
        return "/player-dashboard.html";
    }
}

function renderDeliveryOverview() {
    const count = (status) => notifications.filter((item) => item.delivery?.status === status).length;
    const set = (id, value) => {
        const element = document.getElementById(id);
        if (element) element.textContent = String(value);
    };
    set("pushTotal", notifications.filter((item) => item.type === "push").length);
    set("pushSent", count("sent"));
    set("pushPartial", count("partial"));
    set("pushIssues", count("failed") + count("skipped"));
}

function renderNotifications() {
    container.innerHTML = "";
    const search = searchBox.value.toLowerCase();
    const filter = filterBox.value;
    const filtered = notifications.filter((item) => {
        const matchSearch = String(item.title || "").toLowerCase().includes(search) ||
            String(item.message || "").toLowerCase().includes(search);
        const matchFilter = filter === "read" ? Boolean(item.isRead) :
            filter === "unread" ? !item.isRead : true;
        return matchSearch && matchFilter;
    });

    if (filtered.length === 0) {
        container.innerHTML = '<div class="dashboard-section"><h2>No Notifications Found</h2></div>';
        return;
    }

    filtered.forEach((notification) => {
        const deliveryStatus = notification.delivery?.status || "awaiting";
        const deliveryText = deliveryStatus === "awaiting" ? "Awaiting provider result" :
            "FCM: " + deliveryStatus.toUpperCase() +
            " · sent " + Number(notification.delivery?.successCount || 0) +
            " / failed " + Number(notification.delivery?.failureCount || 0);
        const link = safeNotificationLink(notification.link);
        container.insertAdjacentHTML("beforeend", `
          <div class="dashboard-section">
            <div class="activity-item ${notification.isRead ? "" : "unread"}">
              <input type="checkbox" class="notification-check" value="${escapeNotificationText(notification.id)}"
                onchange="toggleNotification('${escapeNotificationText(notification.id)}',this.checked)">
              <i class="fa-solid fa-bell"></i>
              <div style="flex:1;min-width:0">
                <h4>${escapeNotificationText(notification.title || "4 FIRE UNITED")}</h4>
                <p>${escapeNotificationText(notification.message || "")}</p>
                <small style="display:block;color:#aaa;margin-top:6px">${escapeNotificationText(deliveryText)}</small>
              </div>
              <a class="notification-open-btn" href="${escapeNotificationText(link)}">
                <i class="fa-solid fa-arrow-up-right-from-square"></i> Open
              </a>
            </div>
          </div>`);
    });
}

function toggleNotification(id, checked){

    if(checked){

        if(!selectedNotifications.includes(id)){

            selectedNotifications.push(id);

        }

    }

    else{

        selectedNotifications =
            selectedNotifications.filter(x => x !== id);

    }

}

document.getElementById("deleteSelectedBtn").onclick = async ()=>{

    if(selectedNotifications.length===0){

        alert("Select notifications first.");

        return;

    }

    if(!confirm(`Delete ${selectedNotifications.length} notification(s)?`)){

        return;

    }

    const batch = db.batch();

    selectedNotifications.forEach(id=>{

        batch.delete(

            db.collection("notifications").doc(id)

        );

    });

    await batch.commit();

    alert("Notifications deleted.");

};

document.getElementById("selectAllBtn").onclick = ()=>{

    selectedNotifications=[];

    document
    .querySelectorAll(".notification-check")
    .forEach(c=>{

        c.checked=true;

        selectedNotifications.push(c.value);

    });

};