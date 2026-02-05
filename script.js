// Footer year
const year = document.getElementById("year");
if (year) year.textContent = new Date().getFullYear();

// Navbar identity (Admin / User Name)
(async function setNavbarIdentity() {
  const el = document.getElementById("navIdentity");
  if (!el) return;

  try {
    const res = await fetch("/api/auth/me");
    const data = await res.json();

    if (!data?.ok || !data.user) {
      el.textContent = ""; // not logged in
      return;
    }

    if (data.user.role === "admin") {
      el.textContent = "Admin";
    } else {
      // show user's name
      el.textContent = `Welcome ${data.user.fullName || "User"}`;
    }
  } catch {
    el.textContent = "";
  }
})();

// Helpers
function setText(id, text) {
  const el = document.getElementById(id);
  if (el) el.textContent = text || "";
}

function escapeHtml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

// ================== CONTACT FORM (CREATE submissions) ==================
function clearErrors() {
  ["fullName", "email", "phone", "serviceType", "message"].forEach((f) => setText(`err-${f}`, ""));
}

function validateClient(payload) {
  const errors = {};
  if (!payload.fullName || payload.fullName.trim().length < 3) errors.fullName = "Full name must be at least 3 characters.";
  if (!payload.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.email)) errors.email = "Please enter a valid email.";
  if (!payload.serviceType) errors.serviceType = "Please choose a service type.";
  if (!payload.message || payload.message.trim().length < 10) errors.message = "Message must be at least 10 characters.";
  return errors;
}

const form = document.getElementById("contactForm");
const statusEl = document.getElementById("contactMessageStatus");

if (form) {
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearErrors();
    if (statusEl) statusEl.textContent = "Submitting...";

    const formData = new FormData(form);
    const payload = Object.fromEntries(formData.entries());

    const clientErrors = validateClient(payload);
    if (Object.keys(clientErrors).length) {
      Object.entries(clientErrors).forEach(([k, v]) => setText(`err-${k}`, v));
      if (statusEl) statusEl.textContent = "Please fix the highlighted errors.";
      return;
    }

    try {
      const res = await fetch("/api/submissions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (!res.ok) {
        if (data.errors) Object.entries(data.errors).forEach(([k, v]) => setText(`err-${k}`, v));
        if (statusEl) statusEl.textContent = "Submission failed. Check your inputs.";
        return;
      }

      if (statusEl) statusEl.textContent = "Submitted successfully ✅";
      form.reset();
    } catch (err) {
      if (statusEl) statusEl.textContent = "Server/network error. Try again.";
    }
  });
}



// ================== PROFILE: LOGOUT ==================
const logoutBtn = document.getElementById("logoutBtn");
if (logoutBtn) {
  logoutBtn.addEventListener("click", async () => {
    logoutBtn.disabled = true;
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      window.location.href = "/login";
    } finally {
      logoutBtn.disabled = false;
    }
  });
}
