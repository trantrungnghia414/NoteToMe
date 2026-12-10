// Màn hình đăng nhập / đăng ký / quên mật khẩu / Google. Xuất: watchAuth, logout, currentUser.
import { auth, configured } from "./firebase.js";
import {
  onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword,
  sendPasswordResetEmail, signInWithPopup, GoogleAuthProvider, signOut
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";

let LANG = "vi";
try { LANG = localStorage.getItem("ntm_lang") || ((navigator.language || "").slice(0, 2) === "vi" ? "vi" : "en"); } catch (_) {}
if (LANG !== "vi" && LANG !== "en") LANG = "en";

const T = {
  vi: {
    tag: "Ghi chú cá nhân cho dân IT — Markdown, đoạn code, nhật ký công việc và trợ lý AI.",
    signin: "Đăng nhập", signup: "Đăng ký", google: "Tiếp tục với Google", or: "hoặc",
    email: "Email", pass: "Mật khẩu", pass2: "Nhập lại mật khẩu", forgot: "Quên mật khẩu?",
    wait: "Đang xử lý…", foot: "Dữ liệu của bạn được lưu riêng theo tài khoản và dùng được khi offline.",
    mismatch: "Hai mật khẩu chưa khớp.", needEmail: "Nhập email trước rồi bấm “Quên mật khẩu?”.",
    resetSent: "Đã gửi email đặt lại mật khẩu. Hãy kiểm tra hộp thư (cả mục Spam).",
    inapp: "Google không cho đăng nhập trong trình duyệt của Zalo/Facebook/Messenger. Hãy mở liên kết này bằng Chrome hoặc Safari.",
    noconf: "Chưa cấu hình Firebase. Mở js/firebase-config.js và dán firebaseConfig của project.",
    loadErr: "Không tải được ứng dụng. Kiểm tra kết nối mạng rồi thử lại.", retry: "Tải lại",
    err: {
      "auth/invalid-credential": "Email hoặc mật khẩu không đúng.",
      "auth/wrong-password": "Email hoặc mật khẩu không đúng.",
      "auth/user-not-found": "Email hoặc mật khẩu không đúng.",
      "auth/invalid-email": "Email không hợp lệ.",
      "auth/missing-password": "Hãy nhập mật khẩu.",
      "auth/email-already-in-use": "Email này đã được đăng ký. Hãy đăng nhập.",
      "auth/weak-password": "Mật khẩu quá yếu (tối thiểu 6 ký tự).",
      "auth/too-many-requests": "Thử quá nhiều lần. Vui lòng đợi một lúc rồi thử lại.",
      "auth/user-disabled": "Tài khoản này đã bị vô hiệu hóa.",
      "auth/network-request-failed": "Lỗi mạng. Kiểm tra kết nối rồi thử lại.",
      "auth/unauthorized-domain": "Tên miền này chưa được cho phép. Vào Firebase Console → Authentication → Settings → Authorized domains để thêm.",
      "auth/operation-not-allowed": "Phương thức đăng nhập chưa được bật trong Firebase Console (Authentication → Sign-in method).",
      "auth/popup-blocked": "Trình duyệt đã chặn cửa sổ đăng nhập. Hãy cho phép pop-up rồi thử lại.",
      "auth/cancelled-popup-request": "Cửa sổ đăng nhập đã bị hủy. Hãy thử lại.",
      "auth/account-exists-with-different-credential": "Email này đã đăng ký bằng cách khác. Hãy đăng nhập bằng email/mật khẩu.",
      other: "Có lỗi xảy ra. Vui lòng thử lại."
    }
  },
  en: {
    tag: "Personal notes for IT people — Markdown, code snippets, work log and an AI assistant.",
    signin: "Sign in", signup: "Sign up", google: "Continue with Google", or: "or",
    email: "Email", pass: "Password", pass2: "Confirm password", forgot: "Forgot password?",
    wait: "Working…", foot: "Your data is stored per account and works offline.",
    mismatch: "Passwords do not match.", needEmail: "Enter your email first, then click “Forgot password?”.",
    resetSent: "Password reset email sent. Check your inbox (and Spam).",
    inapp: "Google blocks sign-in inside the Zalo/Facebook/Messenger browser. Please open this link in Chrome or Safari.",
    noconf: "Firebase is not configured. Open js/firebase-config.js and paste your project's firebaseConfig.",
    loadErr: "Could not load the app. Check your connection and try again.", retry: "Reload",
    err: {
      "auth/invalid-credential": "Incorrect email or password.",
      "auth/wrong-password": "Incorrect email or password.",
      "auth/user-not-found": "Incorrect email or password.",
      "auth/invalid-email": "Invalid email address.",
      "auth/missing-password": "Please enter a password.",
      "auth/email-already-in-use": "This email is already registered. Please sign in.",
      "auth/weak-password": "Password is too weak (at least 6 characters).",
      "auth/too-many-requests": "Too many attempts. Please wait a moment and try again.",
      "auth/user-disabled": "This account has been disabled.",
      "auth/network-request-failed": "Network error. Check your connection and try again.",
      "auth/unauthorized-domain": "This domain is not authorized. Add it in Firebase Console → Authentication → Settings → Authorized domains.",
      "auth/operation-not-allowed": "This sign-in method is not enabled in Firebase Console (Authentication → Sign-in method).",
      "auth/popup-blocked": "The sign-in popup was blocked. Allow pop-ups and try again.",
      "auth/cancelled-popup-request": "The sign-in popup was cancelled. Please try again.",
      "auth/account-exists-with-different-credential": "This email is registered another way. Sign in with email/password.",
      other: "Something went wrong. Please try again."
    }
  }
};
const t = () => T[LANG];
const IN_APP = /(FBAN|FBAV|FB_IAB|Zalo|Messenger|Instagram|Line\/|MicroMessenger)/i.test(navigator.userAgent || "");

const LOGO = `<svg viewBox="0 0 24 24" width="40" height="40" aria-hidden="true"><rect width="24" height="24" rx="6.5" fill="currentColor"/><path d="M8 17V7l8 10V7" fill="none" stroke="#fff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const G = `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.3-2.1 3.5-5.2 3.5-8.8z"/><path fill="#34A853" d="M12 24c3.2 0 6-1.1 7.9-2.9l-3.9-3c-1.1.7-2.5 1.2-4 1.2-3.1 0-5.7-2.1-6.6-4.9H1.4v3.1A12 12 0 0 0 12 24z"/><path fill="#FBBC05" d="M5.4 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.4a12 12 0 0 0 0 10.8l4-3.1z"/><path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.5 1.8l3.4-3.4A12 12 0 0 0 1.4 6.6l4 3.1C6.3 6.9 8.9 4.8 12 4.8z"/></svg>`;

let mode = "signin", busy = false, root, msg;

function render() {
  const s = t();
  root.innerHTML = `
  <div class="auth-card">
    <div class="auth-brand">${LOGO}<h1>NoteToMe</h1><p>${s.tag}</p></div>
    ${IN_APP ? `<div class="auth-msg warn" role="alert">${s.inapp}</div>` : ""}
    <div class="auth-tabs" role="tablist">
      <button type="button" role="tab" data-mode="signin" aria-selected="${mode === "signin"}">${s.signin}</button>
      <button type="button" role="tab" data-mode="signup" aria-selected="${mode === "signup"}">${s.signup}</button>
    </div>
    <button type="button" class="auth-google" id="a-google">${G}<span>${s.google}</span></button>
    <div class="auth-or"><span>${s.or}</span></div>
    <form id="a-form" novalidate>
      <label>${s.email}<input class="in" id="a-email" type="email" autocomplete="email" inputmode="email" required></label>
      <label>${s.pass}<input class="in" id="a-pass" type="password" autocomplete="${mode === "signin" ? "current-password" : "new-password"}" required minlength="6"></label>
      ${mode === "signup" ? `<label>${s.pass2}<input class="in" id="a-pass2" type="password" autocomplete="new-password" required minlength="6"></label>` : ""}
      <div class="auth-msg" id="a-msg" role="alert" hidden></div>
      <button class="btn pri auth-submit" id="a-submit" type="submit">${mode === "signin" ? s.signin : s.signup}</button>
      ${mode === "signin" ? `<button type="button" class="auth-link" id="a-forgot">${s.forgot}</button>` : ""}
    </form>
    <p class="auth-foot">${s.foot}</p>
  </div>`;
  msg = root.querySelector("#a-msg");
  if (!configured) show(s.noconf, "warn");
}
function show(text, kind = "err") {
  if (!msg) return;
  msg.hidden = !text; msg.textContent = text || ""; msg.className = "auth-msg " + kind;
}
function setBusy(b) {
  busy = b;
  root.querySelectorAll("button,input").forEach(e => (e.disabled = b));
  const sb = root.querySelector("#a-submit");
  if (sb) sb.textContent = b ? t().wait : (mode === "signin" ? t().signin : t().signup);
}
function explain(e) {
  const m = t().err;
  return m[e && e.code] || m.other;
}
async function run(fn) {
  if (busy) return;
  if (!configured) return show(t().noconf, "warn");
  show("");
  setBusy(true);
  try { await fn(); }
  catch (e) {
    if (e && e.code === "auth/popup-closed-by-user") { /* người dùng tự đóng: im lặng */ }
    else { console.warn("auth:", e && e.code, e); show(explain(e)); }
  }
  finally { if (root.isConnected) setBusy(false); }
}

function bind() {
  root.addEventListener("click", e => {
    const tab = e.target.closest("[data-mode]");
    if (tab && !busy) { mode = tab.dataset.mode; render(); return; }
    if (e.target.closest("#a-google")) run(async () => {
      const p = new GoogleAuthProvider();
      p.setCustomParameters({ prompt: "select_account" });
      await signInWithPopup(auth, p);
    });
    if (e.target.closest("#a-forgot")) run(async () => {
      const em = root.querySelector("#a-email").value.trim();
      if (!em) return show(t().needEmail, "warn");
      await sendPasswordResetEmail(auth, em);
      show(t().resetSent, "ok");
    });
  });
  root.addEventListener("submit", e => {
    e.preventDefault();
    run(async () => {
      const em = root.querySelector("#a-email").value.trim(), pw = root.querySelector("#a-pass").value;
      if (mode === "signup") {
        if (pw !== root.querySelector("#a-pass2").value) return show(t().mismatch, "warn");
        await createUserWithEmailAndPassword(auth, em, pw);
      } else await signInWithEmailAndPassword(auth, em, pw);
    });
  });
}

export const currentUser = () => auth.currentUser;
export const logout = () => signOut(auth);

/** cb(user) được gọi mỗi khi trạng thái đăng nhập đổi (user = null khi chưa đăng nhập). */
export function watchAuth(cb) {
  root = document.getElementById("auth");
  render(); bind();
  onAuthStateChanged(auth, user => {
    document.getElementById("boot")?.remove();
    root.hidden = !!user;
    cb(user);
  }, err => {
    console.error(err);
    document.getElementById("boot")?.remove();
    root.hidden = false;
    show(explain(err));
  });
}
