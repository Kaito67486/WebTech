(() => {
  // 🔒 Prevent double execution
  if (window.__schAnnouncementsLoaded) return;
  window.__schAnnouncementsLoaded = true;

  const announcementsList = document.getElementById("announcementsList");
  const announcementsStatus = document.getElementById("announcementsStatus");
  const newAnnouncementBtn = document.getElementById("newAnnouncementBtn");

  let requestToken = 0;

  /* ---------- Utils ---------- */
  function escapeHtml(str) {
    return String(str ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#039;");
  }

  /* ---------- Auth ---------- */
  async function getMe() {
    try {
      const res = await fetch("/api/auth/me");
      const data = await res.json();
      return data.user || null;
    } catch {
      return null;
    }
  }

  /* ---------- Load Announcements ---------- */
  async function loadAnnouncements() {
    if (!announcementsList || !announcementsStatus) return;

    const token = ++requestToken;
    announcementsStatus.textContent = "Loading announcements...";

    try {
      const res = await fetch("/api/announcements");
      const data = await res.json();

      // Ignore stale responses
      if (token !== requestToken) return;

      // Clear AFTER fetch completes
      announcementsList.innerHTML = "";

      if (!res.ok || !data.ok) {
        announcementsStatus.textContent = "Failed to load announcements.";
        return;
      }

      const list = data.data || [];
      if (!list.length) {
        announcementsStatus.textContent = "No announcements yet.";
        return;
      }

      announcementsStatus.textContent = "";

      for (const a of list) {
        const d = new Date(a.createdAt);
        const card = document.createElement("article");
        card.className = "card post";
        card.innerHTML = `
          <h2 class="post__title">${escapeHtml(a.title)}</h2>
          <p class="post__meta">
            <time datetime="${d.toISOString()}">${d.toLocaleString()}</time>
          </p>
          <p>${escapeHtml(a.body)}</p>
        `;
        announcementsList.appendChild(card);
      }
    } catch {
      announcementsStatus.textContent = "Network error.";
    }
  }

  /* ---------- Button ---------- */
  if (newAnnouncementBtn) {
    newAnnouncementBtn.addEventListener("click", () => {
      // Go to admin dashboard page
      window.location.href = "/admin-announcements.html";
    });
  }

  /* ---------- Init ---------- */
  (async function init() {
    if (newAnnouncementBtn) newAnnouncementBtn.hidden = true;
    await loadAnnouncements();

    const me = await getMe();

    // ✅ STRICT VISIBILITY RULE
    if (me && me.role === "admin") {
      newAnnouncementBtn.hidden = false;
    } else {
      newAnnouncementBtn.hidden = true;
    }
  })();
})();
