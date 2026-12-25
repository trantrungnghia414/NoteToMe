// Lớp lưu trữ Firestore — giữ API giống bản IndexedDB cũ:
//   all(store) · get(store,id) · put(store,value) · remove(store,id) · replaceAll(data) · clearAll()
// Bổ sung: sync(store, mảng) (chỉ ghi phần thay đổi), meta(k[,v]), getChat/setChat, legacy().
// Dữ liệu: users/{uid}/{store}/{id}
import { fs, auth } from "./firebase.js";
import {
  collection, doc, getDoc, getDocs, getDocFromCache, getDocsFromCache,
  setDoc, deleteDoc, writeBatch, query, where, onSnapshot
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";

const STORES = ["notes", "snippets", "trash", "worklog", "todos", "chat", "meta"];
const ID_KEY = { meta: "k" };                       // các store khác dùng "id"
const LEGACY_LOCAL = ["aiKey", "aiModel", "backup"];  // bản cũ lưu trong localStorage → tự chuyển lên Firestore
const NET = new Set(["unavailable", "deadline-exceeded", "failed-precondition"]);
const BATCH = 400;                                  // giới hạn Firestore là 500

const sleep = ms => new Promise(r => setTimeout(r, ms));
const clean = v => JSON.parse(JSON.stringify(v));   // Firestore không nhận undefined
const stable = v => JSON.stringify(v, (k, x) =>
  x && typeof x === "object" && !Array.isArray(x)
    ? Object.keys(x).sort().reduce((o, key) => (o[key] = x[key], o), {}) : x);

const uid = () => {
  const u = auth.currentUser;
  if (!u) throw new Error("not-signed-in");
  return u.uid;
};
const col = s => collection(fs, "users", uid(), s);
const docId = (s, v) => String(v[ID_KEY[s] || "id"]).replace(/\//g, "_");
const ref = (s, id) => doc(fs, "users", uid(), s, String(id));

// Offline: setDoc/deleteDoc chỉ resolve khi server xác nhận → không chờ để khỏi treo UI.
// Online: chờ tối đa 10 giây; lỗi thật (vd permission-denied) vẫn được ném ra.
const settle = p => {
  p.catch(() => {});
  return navigator.onLine ? Promise.race([p, sleep(10000)]) : Promise.resolve();
};

// Hàng đợi: mọi thao tác ghi chạy tuần tự.
let chain = Promise.resolve();
const queue = fn => { const p = chain.then(fn); chain = p.catch(() => {}); return p; };

// Bản ghi nhớ trạng thái đã ghi (id → chuỗi JSON) để chỉ ghi phần thay đổi.
const known = {};
const loaded = new Set();
const kmap = s => known[s] || (known[s] = new Map());

async function readCol(store) {
  const c = col(store);
  if (!navigator.onLine) return getDocsFromCache(c);
  try { return await getDocs(c); }
  catch (e) { if (NET.has(e.code)) return getDocsFromCache(c); throw e; }
}
async function readDoc(store, id) {
  const r = ref(store, id);
  try {
    return await (navigator.onLine ? getDoc(r) : getDocFromCache(r));
  } catch (e) {
    try { return await getDocFromCache(r); } catch (_) {}
    if (navigator.onLine && !NET.has(e.code)) throw e;
    return null;
  }
}
async function ensureKnown(store) { if (!loaded.has(store)) await all(store); }

async function commit(ops) {
  for (let i = 0; i < ops.length; i += BATCH) {
    const b = writeBatch(fs);
    ops.slice(i, i + BATCH).forEach(o => o.del ? b.delete(o.ref) : b.set(o.ref, o.data));
    await settle(b.commit());
  }
}

/* ---------------- API tương thích ---------------- */
export async function all(store) {
  const snap = await readCol(store);
  const m = new Map(), out = [];
  snap.docs.forEach(d => { const v = d.data(); out.push(v); m.set(d.id, stable(v)); });
  known[store] = m; loaded.add(store);
  return out;
}
export async function get(store, id) {
  const d = await readDoc(store, id);
  return d && d.exists() ? d.data() : null;
}
export function put(store, value) {
  return queue(async () => {
    const id = docId(store, value), data = clean(value), s = stable(data), m = kmap(store);
    if (m.get(id) === s) return value;
    await settle(setDoc(ref(store, id), data));
    m.set(id, s);
    return value;
  });
}
export function remove(store, id) {
  return queue(async () => {
    await settle(deleteDoc(ref(store, id)));
    kmap(store).delete(String(id));
  });
}

/** Đồng bộ cả mảng của một store: chỉ ghi mục mới/đổi, xóa mục đã mất. */
export function sync(store, arr) {
  return queue(async () => {
    await ensureKnown(store);
    const m = kmap(store), prev = new Map(m), next = new Map(), ops = [];
    arr.forEach(v => {
      const id = docId(store, v), data = clean(v), s = stable(data);
      next.set(id, s);
      if (prev.get(id) !== s) ops.push({ ref: ref(store, id), data });
    });
    prev.forEach((_, id) => { if (!next.has(id)) ops.push({ ref: ref(store, id), del: true }); });
    if (!ops.length) return;
    try {
      await commit(ops);
      known[store] = next;
    } catch (e) { known[store] = prev; throw e; }
  });
}

/** Ghi đè toàn bộ dữ liệu: data = {notes, snippets, trash, worklog, chat, meta:{k:v}} */
export async function replaceAll(data) {
  for (const s of ["notes", "snippets", "trash", "worklog", "todos", "chat"]) await sync(s, data[s] || []);
  for (const [k, v] of Object.entries(data.meta || {})) await meta(k, v);
}
/** Xóa sạch dữ liệu của người dùng trên Firestore. */
export async function clearAll() {
  for (const s of STORES) await sync(s, []);
  await imgClear();
  await nimgClear();
  Object.keys(localStorage).filter(k => k.startsWith(`ntm:${uid()}:`)).forEach(k => localStorage.removeItem(k));
}

/* ---------------- ảnh nhật ký: mỗi ảnh một document, gắn theo tuần (wk = ngày Thứ Hai) ---------------- */
export async function imgWeek(wk) {
  const q = query(col("wlimg"), where("wk", "==", wk));
  let snap;
  if (!navigator.onLine) snap = await getDocsFromCache(q);
  else {
    try { snap = await getDocs(q); }
    catch (e) { if (NET.has(e.code)) snap = await getDocsFromCache(q); else throw e; }
  }
  return snap.docs.map(x => x.data());
}
/** Theo dõi ảnh của một tuần theo thời gian thực: máy khác thêm/xóa ảnh là máy này tự cập nhật. Trả về hàm hủy theo dõi. */
export function imgWatch(wk, cb, onErr) {
  const q = query(col("wlimg"), where("wk", "==", wk));
  return onSnapshot(q, s => cb(s.docs.map(x => x.data())), onErr);
}
export const imgPut = it => queue(() => settle(setDoc(ref("wlimg", it.id), clean(it))));
export const imgDel = id => queue(() => settle(deleteDoc(ref("wlimg", id))));
export async function imgClear() {
  const snap = await readCol("wlimg");
  await queue(() => commit(snap.docs.map(x => ({ ref: x.ref, del: true }))));
}

/* ---------------- ảnh trong ghi chú: mỗi ảnh một document, gắn theo id ghi chú (nid) ---------------- */
export async function nimgList(nid) {
  const q = query(col("ntimg"), where("nid", "==", String(nid)));
  let snap;
  if (!navigator.onLine) snap = await getDocsFromCache(q);
  else {
    try { snap = await getDocs(q); }
    catch (e) { if (NET.has(e.code)) snap = await getDocsFromCache(q); else throw e; }
  }
  return snap.docs.map(x => x.data());
}
export const nimgPut = it => queue(() => settle(setDoc(ref("ntimg", it.id), clean(it))));
export const nimgDel = id => queue(() => settle(deleteDoc(ref("ntimg", id))));
export async function nimgClear() {
  const snap = await readCol("ntimg");
  await queue(() => commit(snap.docs.map(x => ({ ref: x.ref, del: true }))));
}

/* ---------------- meta (cats, seeded, …) ---------------- */
export async function meta(k, v) {
  if (v === undefined) {
    const d = await get("meta", k);
    if (d) return d.v;
    if (LEGACY_LOCAL.includes(k)) {                  // dữ liệu cũ trên thiết bị này → chuyển lên Firestore một lần
      const key = `ntm:${uid()}:${k}`;
      try {
        const raw = localStorage.getItem(key);
        if (raw !== null) {
          const val = JSON.parse(raw);
          await put("meta", { k, v: val });
          localStorage.removeItem(key);
          return val;
        }
      } catch (_) {}
    }
    return undefined;
  }
  await put("meta", { k, v });
}

/* ---------------- lịch sử chat: mỗi tin nhắn một document ---------------- */
const pad = i => String(i).padStart(4, "0");
export async function getChat() {
  const a = await all("chat");
  return a.sort((x, y) => x.id < y.id ? -1 : 1).map(x => x.m);
}
export const setChat = arr => sync("chat", arr.map((m, i) => ({ id: pad(i), m })));

/* ---------------- đọc dữ liệu IndexedDB cũ (nếu có) để chuyển lên ---------------- */
export function legacy() {
  return new Promise(res => {
    if (!window.indexedDB) return res(null);
    let r;
    try { r = indexedDB.open("notetome"); } catch (_) { return res(null); }
    r.onupgradeneeded = () => { try { r.transaction.abort(); } catch (_) {} }; // DB chưa tồn tại → không tạo mới
    r.onerror = () => res(null);
    r.onsuccess = () => {
      const d = r.result, names = [...d.objectStoreNames];
      if (!names.includes("notes")) { d.close(); return res(null); }
      const rd = s => new Promise(ok => {
        if (!names.includes(s)) return ok([]);
        const q = d.transaction(s).objectStore(s).getAll();
        q.onsuccess = () => ok(q.result || []); q.onerror = () => ok([]);
      });
      Promise.all(["notes", "snippets", "trash", "meta"].map(rd)).then(([notes, snippets, trash, mt]) => {
        d.close();
        const m = {}; mt.forEach(x => m[x.k] = x.v);
        res({ notes, snippets, trash, cats: m.cats || [], worklog: m.worklog || [],
              aiKey: m.aiKey || "", aiModel: m.aiModel || "", chat: m.chatHistory || [] });
      });
    };
  });
}
