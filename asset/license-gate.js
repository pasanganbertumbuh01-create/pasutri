import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { getDatabase, get, ref } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-database.js";

const firebaseConfig = {
    apiKey: "AIzaSyBmZQyouE1AtMVZZEJTD3tYPcBmDEOeaZc",
    authDomain: "lovalove-f6a9a.firebaseapp.com",
    databaseURL: "https://lovalove-f6a9a-default-rtdb.asia-southeast1.firebasedatabase.app",
    projectId: "lovalove-f6a9a",
    storageBucket: "lovalove-f6a9a.firebasestorage.app",
    messagingSenderId: "421900810930",
    appId: "1:421900810930:web:0ce874fd2d60f8865767ab"
};

const style = document.createElement("style");
style.textContent = "body { visibility: hidden; } body.license-ready, body.license-denied { visibility: visible; } .license-denied-screen { min-height: 100vh; display: grid; place-items: center; padding: 24px; color: #fff; background: #08030b; font: 600 15px system-ui, sans-serif; text-align: center; }";
document.head.appendChild(style);

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);
const database = getDatabase(app);

function deny(message) {
    document.body.className = "license-denied";
    document.body.innerHTML = `<main class="license-denied-screen"><div><h1>Akses membutuhkan lisensi</h1><p>${message}</p><a href="login.html" style="color:#ffe082">Masuk dengan kode lisensi</a></div></main>`;
}

async function verify(user) {
    if (!user || user.isAnonymous) return deny("Silakan masuk menggunakan akun dan kode lisensi yang valid.");
    const userSnapshot = await get(ref(database, `users/${user.uid}`));
    const licenseCode = userSnapshot.val()?.licenseCode;
    if (!licenseCode) return deny("Akun ini belum memiliki kode lisensi.");
    const licenseSnapshot = await get(ref(database, `licenseCodes/${licenseCode}`));
    const license = licenseSnapshot.val();
    const registeredInSlot = license?.slots?.slot1 === user.uid || license?.slots?.slot2 === user.uid;
    const registeredInLegacyUsers = license?.users?.[user.uid] === true;
    if (!license?.active || (!registeredInSlot && !registeredInLegacyUsers)) return deny("Kode lisensi tidak aktif atau tidak terdaftar untuk akun ini.");
    sessionStorage.setItem("lovalove_license_verified", "1");
    document.body.classList.add("license-ready");
}

onAuthStateChanged(auth, user => {
    verify(user).catch(() => deny("Lisensi belum dapat diverifikasi. Periksa koneksi dan Firebase Rules."));
});
