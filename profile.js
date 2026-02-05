(async () => {
  const emailEl = document.getElementById("profileEmail");
  const roleEl = document.getElementById("profileRole");
  const logoutBtn = document.getElementById("logoutBtn");
  const statusEl = document.getElementById("profileStatus");

  async function getMe() {
    const res = await fetch("/api/auth/me");
    const data = await res.json();
    return data.user;
  }

  async function logout() {
    statusEl.textContent = "Logging out...";
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "index.html";
  }

  const me = await getMe();

  // Not logged in → redirect
  if (!me) {
    window.location.href = "index.html";
    return;
  }

  emailEl.textContent = me.email;
  roleEl.textContent = me.role;

  logoutBtn.addEventListener("click", logout);
})();
