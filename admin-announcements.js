const tbody = document.querySelector("#annTable tbody");
const listStatus = document.getElementById("listStatus");

const annForm = document.getElementById("annForm");
const aStatus = document.getElementById("aStatus");

const editSection = document.getElementById("editSection");
const editForm = document.getElementById("editForm");
const editStatus = document.getElementById("editStatus");

function setErr(id, msg) {
  const el = document.getElementById(id);
  if (el) el.textContent = msg || "";
}

function escapeHtml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

async function loadList() {
  listStatus.textContent = "Loading...";
  tbody.innerHTML = "";

  const res = await fetch("/api/announcements");
  const data = await res.json();

  if (!res.ok || !data.ok) {
    listStatus.textContent = "Failed to load announcements.";
    return;
  }

  if (!data.data.length) {
    listStatus.textContent = "No announcements yet.";
    return;
  }

  listStatus.textContent = "";
  for (const a of data.data) {
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${a.id}</td>
      <td>${escapeHtml(a.title)}</td>
      <td>${new Date(a.createdAt).toLocaleString()}</td>
      <td class="actions">
        <button class="btn small" data-edit="${a.id}">Edit</button>
        <button class="btn small danger" data-del="${a.id}">Delete</button>
      </td>
    `;
    tbody.appendChild(tr);
  }
}

async function createAnnouncement(title, body) {
  const res = await fetch("/api/announcements", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title, body }),
  });
  return { res, data: await res.json() };
}

async function updateAnnouncement(id, title, body) {
  const res = await fetch(`/api/announcements/${id}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title, body }),
  });
  return { res, data: await res.json() };
}

async function deleteAnnouncement(id) {
  const res = await fetch(`/api/announcements/${id}`, { method: "DELETE" });
  return { res, data: await res.json() };
}

annForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  setErr("err-aTitle", "");
  setErr("err-aBody", "");
  aStatus.textContent = "Publishing...";

  const title = document.getElementById("aTitle").value;
  const body = document.getElementById("aBody").value;

  const { res, data } = await createAnnouncement(title, body);

  if (!res.ok) {
    if (data.errors?.title) setErr("err-aTitle", data.errors.title);
    if (data.errors?.body) setErr("err-aBody", data.errors.body);
    aStatus.textContent = "Publish failed.";
    return;
  }

  aStatus.textContent = "Published ✅";
  annForm.reset();
  await loadList();
});

document.addEventListener("click", async (e) => {
  const editId = e.target.getAttribute("data-edit");
  const delId = e.target.getAttribute("data-del");

  if (editId) {
    // load record (just reuse public list to find it quickly)
    const res = await fetch("/api/announcements");
    const data = await res.json();
    const item = data.data?.find((x) => String(x.id) === String(editId));
    if (!item) return;

    document.getElementById("editId").value = item.id;
    document.getElementById("editTitle").value = item.title;
    document.getElementById("editBody").value = item.body;

    editSection.hidden = false;
    editSection.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  if (delId) {
    if (!confirm("Delete this announcement?")) return;
    const { res } = await deleteAnnouncement(delId);
    if (!res.ok) {
      listStatus.textContent = "Delete failed.";
      return;
    }
    listStatus.textContent = "Deleted ✅";
    await loadList();
  }
});

editForm?.addEventListener("submit", async (e) => {
  e.preventDefault();
  setErr("err-editTitle", "");
  setErr("err-editBody", "");
  editStatus.textContent = "Saving...";

  const id = document.getElementById("editId").value;
  const title = document.getElementById("editTitle").value;
  const body = document.getElementById("editBody").value;

  const { res, data } = await updateAnnouncement(id, title, body);

  if (!res.ok) {
    if (data.errors?.title) setErr("err-editTitle", data.errors.title);
    if (data.errors?.body) setErr("err-editBody", data.errors.body);
    editStatus.textContent = "Update failed.";
    return;
  }

  editStatus.textContent = "Updated ✅";
  editSection.hidden = true;
  await loadList();
});

document.getElementById("cancelEdit")?.addEventListener("click", () => {
  editSection.hidden = true;
  editStatus.textContent = "";
});

loadList();
