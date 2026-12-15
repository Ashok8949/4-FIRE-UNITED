function normalizeNotificationPreference(value) {
  return {
    pushEnabled: value?.pushEnabled !== false,
  };
}

function normalizeNotificationIds(value) {
  if (!Array.isArray(value) || value.length < 1 || value.length > 50) {
    throw new Error("invalid-notification-ids");
  }
  const ids = [...new Set(value.map((id) => String(id || "").trim()))];
  if (ids.some((id) => !/^[A-Za-z0-9_-]{1,150}$/.test(id))) {
    throw new Error("invalid-notification-id");
  }
  return ids;
}

function filterPlayerNotifications(rows, playerId, readState = {}) {
  return (rows || []).filter((row) => {
    const data = row.data || {};
    return data.target === "ALL" || data.target === playerId;
  }).map((row) => {
    const data = row.data || {};
    const state = readState[row.id] || {};
    return {
      id: row.id,
      title: String(data.title || "4 FIRE UNITED").slice(0, 100),
      message: String(data.message || "").slice(0, 500),
      link: String(data.link || "/player-dashboard.html").slice(0, 500),
      category: String(data.category || "general").slice(0, 30),
      isRead: state.isRead === true,
      createdAt: Number(row.createdAt || 0),
    };
  });
}

module.exports = {
  normalizeNotificationPreference,
  normalizeNotificationIds,
  filterPlayerNotifications,
};
