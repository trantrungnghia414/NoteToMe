// Điểm vào: đăng nhập xong mới nạp app.js (app.js tự gọi init() → tải dữ liệu từ Firestore).
import { watchAuth, logout } from "./auth.js";
import * as db from "./db.js";

window.NTM_DB = db;
let started = false;

watchAuth(user => {
  if (!user) { if (started) location.reload(); return; }   // đăng xuất ở tab khác → về màn hình đăng nhập
  if (started) return;
  started = true;
  window.NTM_USER = { uid: user.uid, email: user.email || "", name: user.displayName || "" };
  document.getElementById("app").hidden = false;
  const s = document.createElement("script");
  s.src = "js/app.js";
  s.onerror = () => { started = false; alert("Không tải được js/app.js / Could not load js/app.js"); };
  document.body.appendChild(s);
});

document.addEventListener("click", async e => {
  if (!e.target.closest("#lo,#lo2")) return;
  const q = typeof L === "function" ? L("confLogout") : "Sign out?";
  if (!confirm(q)) return;
  try { await window.NTM_FLUSH?.(); } catch (_) {}
  await logout();
  location.reload();
});
