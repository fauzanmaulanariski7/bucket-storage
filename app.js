// Bucket Storage - simulasi penyimpanan cloud berbasis web (data disimpan di IndexedDB browser)
const $ = (s) => document.querySelector(s);
const ALLOWED = ["pdf", "docx", "xlsx", "jpg", "jpeg"];
const MIME = {
  pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};
const state = { bucket: null, folder: null }; // folder null = level atas bucket

// ---------- IndexedDB ----------
let db;
function openDB() {
  return new Promise((res, rej) => {
    const r = indexedDB.open("bucket-storage", 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      d.createObjectStore("buckets", { keyPath: "name" });
      const f = d.createObjectStore("folders", { keyPath: "id" });
      f.createIndex("bucket", "bucket");
      const o = d.createObjectStore("files", { keyPath: "id", autoIncrement: true });
      o.createIndex("bucket", "bucket");
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
const tx = (store, mode = "readonly") => db.transaction(store, mode).objectStore(store);
const req = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const all = (store) => req(tx(store).getAll());
const put = (store, v) => req(tx(store, "readwrite").put(v));
const del = (store, k) => req(tx(store, "readwrite").delete(k));
const clearAll = () => Promise.all(["buckets", "folders", "files"].map((s) => req(tx(s, "readwrite").clear())));

function b64blob(b64, mime) {
  const bin = atob(b64), arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: mime });
}
async function seed() {
  for (const b of SEED.buckets) {
    await put("buckets", { name: b.name, desc: b.desc, created: Date.now() });
    for (const f of b.folders) await put("folders", { id: b.name + "/" + f, bucket: b.name, name: f });
  }
  for (const f of SEED.files)
    await put("files", { bucket: f.bucket, folder: f.folder, name: f.name, size: f.size, mime: f.mime, modified: Date.now(), blob: b64blob(f.b64, f.mime) });
}

// ---------- util ----------
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmtSize = (n) => (n < 1024 ? n + " B" : n < 1048576 ? (n / 1024).toFixed(1) + " KB" : (n / 1048576).toFixed(1) + " MB");
const fmtDate = (t) => new Date(t).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" });
const ext = (n) => n.split(".").pop().toLowerCase();
const icon = (n) => ({ pdf: "📕", docx: "📘", xlsx: "📗", jpg: "🖼️", jpeg: "🖼️" }[ext(n)] || "📄");
function toast(m) { const t = $("#toast"); t.textContent = m; t.classList.add("show"); setTimeout(() => t.classList.remove("show"), 2200); }
function hl(text, q) {
  if (!q) return esc(text);
  const i = text.toLowerCase().indexOf(q.toLowerCase());
  if (i < 0) return esc(text);
  return esc(text.slice(0, i)) + "<mark>" + esc(text.slice(i, i + q.length)) + "</mark>" + esc(text.slice(i + q.length));
}

// ---------- render ----------
async function renderBuckets() {
  const buckets = await all("buckets"), files = await all("files");
  buckets.sort((a, b) => a.name.localeCompare(b.name));
  $("#bucketList").innerHTML = buckets.map((b) => {
    const n = files.filter((f) => f.bucket === b.name).length;
    return `<li data-b="${esc(b.name)}" class="${b.name === state.bucket ? "active" : ""}">🪣 ${esc(b.name)}<small>${esc(b.desc || "")} · ${n} file</small></li>`;
  }).join("") || '<li class="muted">Belum ada bucket</li>';
}

async function renderBrowse() {
  const has = !!state.bucket;
  $("#btnNewFolder").disabled = $("#btnUpload").disabled = $("#btnDelBucket").disabled = !has;
  const crumbs = $("#crumbs");
  if (!has) {
    crumbs.textContent = "Pilih atau buat bucket di panel kiri.";
    $("#listBody").innerHTML = ""; $("#empty").hidden = true; return;
  }
  crumbs.innerHTML = `<span data-go="root">🪣 ${esc(state.bucket)}</span>` +
    (state.folder ? ` / <span>${esc(state.folder)}</span>` : "");
  const folders = (await all("folders")).filter((f) => f.bucket === state.bucket);
  const files = (await all("files")).filter((f) => f.bucket === state.bucket && (f.folder || null) === state.folder);
  let rows = "";
  if (!state.folder) {
    rows += folders.sort((a, b) => a.name.localeCompare(b.name)).map((f) => `<tr>
      <td><button class="lnk" data-open="${esc(f.name)}">📁 ${esc(f.name)}</button></td><td>Folder</td><td>—</td><td>—</td>
      <td><button class="act" data-delfolder="${esc(f.name)}">🗑 Hapus</button></td></tr>`).join("");
  } else {
    rows += `<tr><td><button class="lnk" data-go="root">⬆ ..</button></td><td></td><td></td><td></td><td></td></tr>`;
  }
  rows += files.sort((a, b) => a.name.localeCompare(b.name)).map((f) => `<tr>
    <td>${icon(f.name)} <button class="lnk" data-prev="${f.id}">${esc(f.name)}</button></td><td>${ext(f.name).toUpperCase()}</td>
    <td>${fmtSize(f.size)}</td><td>${fmtDate(f.modified)}</td>
    <td><button class="act" data-dl="${f.id}">⬇ Unduh</button><button class="act" data-delfile="${f.id}">🗑 Hapus</button></td></tr>`).join("");
  $("#listBody").innerHTML = rows;
  $("#empty").hidden = folders.length + files.length > 0 && !(state.folder && !files.length);
}

async function render() { await renderBuckets(); await renderBrowse(); }

// ---------- aksi ----------
async function createBucket() {
  let name = prompt("Nama bucket (huruf kecil, angka, tanda minus; 3-40 karakter):", "bucket-");
  if (name === null) return;
  name = name.trim();
  if (!/^[a-z0-9][a-z0-9-]{2,39}$/.test(name)) return toast("Nama tidak valid.");
  if (await req(tx("buckets").get(name))) return toast("Bucket sudah ada.");
  const desc = prompt("Deskripsi / fungsi bucket:", "") || "";
  await put("buckets", { name, desc, created: Date.now() });
  state.bucket = name; state.folder = null;
  toast("Bucket dibuat: " + name); render();
}
async function deleteBucket() {
  if (!confirm(`Hapus bucket "${state.bucket}" beserta seluruh folder dan file di dalamnya?`)) return;
  const b = state.bucket;
  for (const f of (await all("files")).filter((x) => x.bucket === b)) await del("files", f.id);
  for (const f of (await all("folders")).filter((x) => x.bucket === b)) await del("folders", f.id);
  await del("buckets", b);
  state.bucket = null; state.folder = null;
  toast("Bucket dihapus."); render();
}
async function newFolder() {
  if (state.folder) return toast("Folder dibuat dari level bucket.");
  const name = (prompt("Nama folder (contoh: Data_Mahasiswa):") || "").trim();
  if (!name) return;
  if (!/^[\w-]+$/.test(name)) return toast("Gunakan huruf, angka, _ atau -.");
  const id = state.bucket + "/" + name;
  if (await req(tx("folders").get(id))) return toast("Folder sudah ada.");
  await put("folders", { id, bucket: state.bucket, name });
  toast("Folder dibuat."); render();
}
async function uploadFiles(list) {
  if (!state.bucket) return toast("Pilih bucket terlebih dahulu.");
  let ok = 0, bad = 0;
  for (const file of list) {
    if (!ALLOWED.includes(ext(file.name))) { bad++; continue; }
    await put("files", { bucket: state.bucket, folder: state.folder, name: file.name, size: file.size,
      mime: file.type || MIME[ext(file.name)], modified: Date.now(), blob: file });
    ok++;
  }
  toast(`${ok} file diunggah` + (bad ? `, ${bad} ditolak (format tidak didukung)` : "") + (state.folder ? "" : " ke root bucket"));
  render();
}
async function getFile(id) { return req(tx("files").get(Number(id))); }
async function download(id) {
  const f = await getFile(id), a = document.createElement("a");
  a.href = URL.createObjectURL(f.blob); a.download = f.name; a.click();
}
async function preview(id) {
  const f = await getFile(id), url = URL.createObjectURL(f.blob), e = ext(f.name);
  let h = `<h3>${esc(f.name)}</h3>`;
  if (e === "pdf") h += `<iframe src="${url}"></iframe>`;
  else if (e === "jpg" || e === "jpeg") h += `<img src="${url}" alt="">`;
  else h += `<p>Pratinjau tidak tersedia untuk ${e.toUpperCase()}. Gunakan tombol Unduh.</p>`;
  $("#prevBody").innerHTML = h; $("#preview").hidden = false;
}

// ---------- pencarian ----------
async function search(q) {
  q = q.trim();
  $("#searchView").hidden = !q; $("#browseView").hidden = !!q;
  if (!q) return;
  const res = (await all("files")).filter((f) => f.name.toLowerCase().includes(q.toLowerCase()));
  $("#searchTerm").textContent = `"${q}"`;
  $("#searchCount").textContent = `${res.length} file ditemukan`;
  $("#searchBody").innerHTML = res.map((f) => `<tr>
    <td>${icon(f.name)} <button class="lnk" data-prev="${f.id}">${hl(f.name, q)}</button></td>
    <td>${esc(f.bucket)}</td><td>${esc(f.folder || "(root)")}</td><td>${fmtSize(f.size)}</td>
    <td><button class="act" data-goto="${f.id}">📂 Buka lokasi</button><button class="act" data-dl="${f.id}">⬇ Unduh</button></td></tr>`).join("")
    || `<tr><td colspan="5" class="muted">Tidak ada file yang cocok.</td></tr>`;
}

// ---------- event ----------
document.addEventListener("click", async (e) => {
  const t = e.target.closest("[data-b],[data-open],[data-go],[data-dl],[data-prev],[data-delfile],[data-delfolder],[data-goto]");
  if (!t) return;
  const d = t.dataset;
  if (d.b) { state.bucket = d.b; state.folder = null; $("#q").value = ""; await search(""); render(); }
  else if (d.open) { state.folder = d.open; render(); }
  else if (d.go) { state.folder = null; render(); }
  else if (d.dl) download(d.dl);
  else if (d.prev) preview(d.prev);
  else if (d.goto) { const f = await getFile(d.goto); state.bucket = f.bucket; state.folder = f.folder || null; $("#q").value = ""; await search(""); render(); }
  else if (d.delfile) { if (confirm("Hapus file ini?")) { await del("files", Number(d.delfile)); toast("File dihapus."); render(); } }
  else if (d.delfolder) {
    if (!confirm(`Hapus folder "${d.delfolder}" beserta isinya?`)) return;
    for (const f of (await all("files")).filter((x) => x.bucket === state.bucket && x.folder === d.delfolder)) await del("files", f.id);
    await del("folders", state.bucket + "/" + d.delfolder); toast("Folder dihapus."); render();
  }
});
$("#btnNewBucket").onclick = createBucket;
$("#btnDelBucket").onclick = deleteBucket;
$("#btnNewFolder").onclick = newFolder;
$("#btnUpload").onclick = () => $("#fileInput").click();
$("#fileInput").onchange = (e) => { uploadFiles([...e.target.files]); e.target.value = ""; };
$("#q").addEventListener("input", (e) => search(e.target.value));
$("#closePrev").onclick = () => ($("#preview").hidden = true);
$("#btnReset").onclick = async () => {
  if (!confirm("Kembalikan semua data ke contoh awal? Perubahan Anda akan hilang.")) return;
  await clearAll(); await seed(); state.bucket = "bucket-akademik"; state.folder = null; render(); toast("Data direset.");
};
const drop = $("#drop");
["dragenter", "dragover"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add("over"); }));
["dragleave", "drop"].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove("over"); }));
drop.addEventListener("drop", (e) => uploadFiles([...e.dataTransfer.files]));
window.addEventListener("dragover", (e) => e.preventDefault());
window.addEventListener("drop", (e) => e.preventDefault());

(async () => {
  db = await openDB();
  if ((await all("buckets")).length === 0) await seed();
  state.bucket = (await all("buckets"))[0]?.name || null;
  render();
})();
