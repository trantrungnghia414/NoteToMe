# NoteToMe

Web tĩnh (HTML/CSS/JS thuần) + Firebase Auth + Firestore, host trên Firebase Hosting.

## Deploy
```powershell
firebase.cmd use notetome-8fe8f
firebase.cmd deploy
```
Chỉ đẩy giao diện: `firebase.cmd deploy --only hosting`. Chỉ đẩy rules: `firebase.cmd deploy --only firestore:rules`.

## Chạy thử trên máy
```powershell
firebase.cmd emulators:start --only hosting
# hoặc
npx serve .
```
(Không có package.json nên `npm start` không dùng được.)

## Firebase Console cần bật
- Authentication → Sign-in method: Email/Password và Google
- Authentication → Settings → Authorized domains: có `notetome-8fe8f.web.app` (mặc định đã có) và `localhost`
- Firestore Database đã được tạo

## Sau khi deploy bản mới
Trình duyệt có thể giữ service worker cũ: F12 → Application → Service Workers → Unregister, rồi Ctrl+Shift+R.
