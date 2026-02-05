const express = require("express");
const path = require("path");
const mysql = require("mysql2/promise");
const session = require("express-session");
const bcrypt = require("bcrypt");

const app = express();
const PORT = 3000;

// ===== Middleware =====
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(__dirname));

// Sessions (simple local dev session store)
app.use(
  session({
    secret: "smart-community-hub-dev-secret", // change for production
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      // secure: true, // enable when using HTTPS
    },
  })
);

// ===== MySQL connection pool (XAMPP) =====
const pool = mysql.createPool({
  host: "localhost",
  user: "root",
  password: "", // XAMPP default
  database: "smart_community_hub", // UPDATED DB NAME
  waitForConnections: true,
  connectionLimit: 10,
});

// ===== Helpers =====
function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function validateSubmission(body) {
  const { fullName, email, serviceType, message } = body;
  const errors = {};
  if (!fullName || fullName.trim().length < 3) errors.fullName = "Full name must be at least 3 characters.";
  if (!email || !isValidEmail(email)) errors.email = "Please enter a valid email.";
  if (!serviceType) errors.serviceType = "Please choose a service type.";
  if (!message || message.trim().length < 10) errors.message = "Message must be at least 10 characters.";
  return errors;
}

function validateSignup(body) {
  const { fullName, email, password } = body;
  const errors = {};
  if (!fullName || fullName.trim().length < 3) errors.fullName = "Full name must be at least 3 characters.";
  if (!email || !isValidEmail(email)) errors.email = "Please enter a valid email.";
  if (!password || String(password).length < 6) errors.password = "Password must be at least 6 characters.";
  return errors;
}

function requireLogin(req, res, next) {
  if (!req.session.user) return res.status(401).json({ ok: false, error: "Not logged in." });
  next();
}

function requireAdmin(req, res, next) {
  if (!req.session.user) return res.status(401).json({ ok: false, error: "Not logged in." });
  if (req.session.user.role !== "admin") return res.status(403).json({ ok: false, error: "Admin only." });
  next();
}

// Who am I (to check admin on frontend)
app.get("/api/auth/me", (req, res) => {
  if (!req.session.user) return res.json({ ok: true, user: null });
  return res.json({ ok: true, user: req.session.user });
});

// ---------- ANNOUNCEMENTS CRUD ----------

// GET (public)
app.get("/api/announcements", async (req, res) => {
  try {
    const [rows] = await pool.execute(
      `SELECT id, title, body, createdAt
       FROM announcements
       ORDER BY createdAt DESC, id DESC`
    );
    return res.json({ ok: true, data: rows });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

// POST (admin only)
app.post("/api/announcements", requireAdmin, async (req, res) => {
  try {
    const { title, body } = req.body;
    const errors = {};
    if (!title || title.trim().length < 3) errors.title = "Title must be at least 3 characters.";
    if (!body || body.trim().length < 5) errors.body = "Body must be at least 5 characters.";
    if (Object.keys(errors).length) return res.status(400).json({ ok: false, errors });

    const createdAt = new Date();
    const [result] = await pool.execute(
      `INSERT INTO announcements (title, body, createdAt) VALUES (?, ?, ?)`,
      [title.trim(), body.trim(), createdAt]
    );
    return res.json({ ok: true, id: result.insertId });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

// UPDATE (admin only)
app.put("/api/announcements/:id", requireAdmin, async (req, res) => {
  try {
    const { title, body } = req.body;
    const errors = {};
    if (!title || title.trim().length < 3) errors.title = "Title must be at least 3 characters.";
    if (!body || body.trim().length < 5) errors.body = "Body must be at least 5 characters.";
    if (Object.keys(errors).length) return res.status(400).json({ ok: false, errors });

    const [result] = await pool.execute(
      `UPDATE announcements SET title=?, body=? WHERE id=?`,
      [title.trim(), body.trim(), req.params.id]
    );

    if (result.affectedRows === 0) return res.status(404).json({ ok: false, error: "Announcement not found." });
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

// DELETE (admin only)
app.delete("/api/announcements/:id", requireAdmin, async (req, res) => {
  try {
    const [result] = await pool.execute(`DELETE FROM announcements WHERE id=?`, [req.params.id]);
    if (result.affectedRows === 0) return res.status(404).json({ ok: false, error: "Announcement not found." });
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});


// ===== Ensure admin exists =====
async function ensureAdminUser() {
  const adminEmail = "admin@smartcommunity.com";
  const adminPassword = "123456";

  const [rows] = await pool.execute(`SELECT id FROM users WHERE email = ? LIMIT 1`, [adminEmail]);
  if (rows.length) return;

  const passwordHash = await bcrypt.hash(adminPassword, 10);
  const createdAt = new Date();

  await pool.execute(
    `INSERT INTO users (fullName, email, passwordHash, role, createdAt)
     VALUES (?, ?, ?, 'admin', ?)`,
    ["Admin", adminEmail, passwordHash, createdAt]
  );

  console.log("✅ Admin user created:", adminEmail);
}

// ===== Pages (clean routes) =====
app.get("/", (req, res) => res.sendFile(path.join(__dirname, "index.html")));
app.get("/announcements", (req, res) => res.sendFile(path.join(__dirname, "announcements.html")));
app.get("/contact", (req, res) => res.sendFile(path.join(__dirname, "contact.html")));

app.get("/login", (req, res) => res.sendFile(path.join(__dirname, "login.html")));
app.get("/signup", (req, res) => res.sendFile(path.join(__dirname, "signup.html")));

// Profile page: requires login, otherwise redirect
app.get("/profile", (req, res) => {
  if (!req.session.user) return res.redirect("/login");
  return res.sendFile(path.join(__dirname, "profile.html"));
});

// Admin announcements page: requires admin, otherwise redirect
app.get("/admin-announcements", (req, res) => {
  if (!req.session.user) return res.redirect("/login");
  if (req.session.user.role !== "admin") return res.status(403).send("403 - Admin only");
  return res.sendFile(path.join(__dirname, "admin-announcements.html"));
});

// ===== AUTH API =====
app.get("/api/auth/me", (req, res) => {
  if (!req.session.user) return res.json({ ok: true, user: null });
  return res.json({ ok: true, user: req.session.user });
});

app.post("/api/auth/signup", async (req, res) => {
  try {
    const errors = validateSignup(req.body);
    if (Object.keys(errors).length) return res.status(400).json({ ok: false, errors });

    const { fullName, email, password } = req.body;

    const [existing] = await pool.execute(`SELECT id FROM users WHERE email=? LIMIT 1`, [email.trim()]);
    if (existing.length) return res.status(400).json({ ok: false, errors: { email: "Email already registered." } });

    const passwordHash = await bcrypt.hash(String(password), 10);
    const createdAt = new Date();

    const [result] = await pool.execute(
      `INSERT INTO users (fullName, email, passwordHash, role, createdAt)
       VALUES (?, ?, ?, 'user', ?)`,
      [fullName.trim(), email.trim(), passwordHash, createdAt]
    );

    // Auto-login after signup
    req.session.user = { id: result.insertId, fullName: fullName.trim(), email: email.trim(), role: "user" };
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

app.post("/api/auth/login", async (req, res) => {
  try {
    const { email, password } = req.body;
    const errors = {};
    if (!email || !isValidEmail(email)) errors.email = "Enter a valid email.";
    if (!password) errors.password = "Password is required.";
    if (Object.keys(errors).length) return res.status(400).json({ ok: false, errors });

    const [rows] = await pool.execute(
      `SELECT id, fullName, email, passwordHash, role FROM users WHERE email=? LIMIT 1`,
      [email.trim()]
    );
    if (!rows.length) return res.status(400).json({ ok: false, errors: { email: "No account found." } });

    const user = rows[0];
    const ok = await bcrypt.compare(String(password), user.passwordHash);
    if (!ok) return res.status(400).json({ ok: false, errors: { password: "Incorrect password." } });

    req.session.user = { id: user.id, fullName: user.fullName, email: user.email, role: user.role };
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

app.post("/api/auth/logout", (req, res) => {
  req.session.destroy(() => {
    res.clearCookie("connect.sid");
    return res.json({ ok: true });
  });
});

// ===== SUBMISSIONS CRUD API (keep from your project) =====

// CREATE
app.post("/api/submissions", async (req, res) => {
  try {
    const errors = validateSubmission(req.body);
    if (Object.keys(errors).length) return res.status(400).json({ ok: false, errors });

    const { fullName, email, phone, serviceType, message } = req.body;
    const createdAt = new Date();

    const [result] = await pool.execute(
      `INSERT INTO submissions (fullName, email, phone, serviceType, message, createdAt)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [fullName.trim(), email.trim(), (phone || "").trim(), serviceType, message.trim(), createdAt]
    );

    return res.json({ ok: true, id: result.insertId });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

// READ (all)
app.get("/api/submissions", async (req, res) => {
  try {
    const [rows] = await pool.execute(
      `SELECT id, fullName, email, phone, serviceType, message, createdAt
       FROM submissions
       ORDER BY id DESC`
    );
    return res.json({ ok: true, data: rows });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

// READ (one)
app.get("/api/submissions/:id", async (req, res) => {
  try {
    const [rows] = await pool.execute(
      `SELECT id, fullName, email, phone, serviceType, message, createdAt
       FROM submissions
       WHERE id = ?`,
      [req.params.id]
    );

    if (rows.length === 0) return res.status(404).json({ ok: false, error: "Record not found." });
    return res.json({ ok: true, data: rows[0] });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

// UPDATE
app.put("/api/submissions/:id", async (req, res) => {
  try {
    const errors = validateSubmission(req.body);
    if (Object.keys(errors).length) return res.status(400).json({ ok: false, errors });

    const { fullName, email, phone, serviceType, message } = req.body;

    const [result] = await pool.execute(
      `UPDATE submissions
       SET fullName=?, email=?, phone=?, serviceType=?, message=?
       WHERE id=?`,
      [fullName.trim(), email.trim(), (phone || "").trim(), serviceType, message.trim(), req.params.id]
    );

    if (result.affectedRows === 0) return res.status(404).json({ ok: false, error: "Record not found." });
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

// DELETE
app.delete("/api/submissions/:id", async (req, res) => {
  try {
    const [result] = await pool.execute(`DELETE FROM submissions WHERE id=?`, [req.params.id]);

    if (result.affectedRows === 0) return res.status(404).json({ ok: false, error: "Record not found." });
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

// ===== ANNOUNCEMENTS API =====

// Public list
app.get("/api/announcements", async (req, res) => {
  try {
    const [rows] = await pool.execute(
      `SELECT id, title, body, createdAt
       FROM announcements
       ORDER BY createdAt DESC, id DESC`
    );
    return res.json({ ok: true, data: rows });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

// Admin create
app.post("/api/announcements", requireAdmin, async (req, res) => {
  try {
    const { title, body } = req.body;
    const errors = {};
    if (!title || title.trim().length < 3) errors.title = "Title must be at least 3 characters.";
    if (!body || body.trim().length < 5) errors.body = "Body must be at least 5 characters.";
    if (Object.keys(errors).length) return res.status(400).json({ ok: false, errors });

    const createdAt = new Date();
    const [result] = await pool.execute(
      `INSERT INTO announcements (title, body, createdAt) VALUES (?, ?, ?)`,
      [title.trim(), body.trim(), createdAt]
    );
    return res.json({ ok: true, id: result.insertId });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

// Admin update
app.put("/api/announcements/:id", requireAdmin, async (req, res) => {
  try {
    const { title, body } = req.body;
    const errors = {};
    if (!title || title.trim().length < 3) errors.title = "Title must be at least 3 characters.";
    if (!body || body.trim().length < 5) errors.body = "Body must be at least 5 characters.";
    if (Object.keys(errors).length) return res.status(400).json({ ok: false, errors });

    const [result] = await pool.execute(
      `UPDATE announcements SET title=?, body=? WHERE id=?`,
      [title.trim(), body.trim(), req.params.id]
    );

    if (result.affectedRows === 0) return res.status(404).json({ ok: false, error: "Announcement not found." });
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

// Admin delete
app.delete("/api/announcements/:id", requireAdmin, async (req, res) => {
  try {
    const [result] = await pool.execute(`DELETE FROM announcements WHERE id=?`, [req.params.id]);
    if (result.affectedRows === 0) return res.status(404).json({ ok: false, error: "Announcement not found." });
    return res.json({ ok: true });
  } catch (err) {
    return res.status(500).json({ ok: false, error: err.message });
  }
});

// 404
app.use((req, res) => res.status(404).send("404 - Page not found"));

// Start
(async () => {
  await ensureAdminUser();
  app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`));
})();
