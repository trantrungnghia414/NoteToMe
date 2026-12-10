// Khởi tạo Firebase (SDK nạp trực tiếp từ gstatic, không cần bundler).
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import {
  initializeFirestore, persistentLocalCache, persistentMultipleTabManager
} from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

export const configured = !/^PASTE/.test(firebaseConfig.apiKey || "PASTE");
export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
// Cache bền vững (IndexedDB) + nhiều tab: dùng được khi offline.
export const fs = initializeFirestore(app, {
  localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() })
});
