import { getApp, getApps, initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { getDatabase, get, onValue, ref, update } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-database.js";

const firebaseConfig = {
    apiKey: "AIzaSyBmZQyouE1AtMVZZEJTD3tYPcBmDEOeaZc",
    authDomain: "lovalove-f6a9a.firebaseapp.com",
    databaseURL: "https://lovalove-f6a9a-default-rtdb.asia-southeast1.firebasedatabase.app",
    projectId: "lovalove-f6a9a",
    storageBucket: "lovalove-f6a9a.firebasestorage.app",
    messagingSenderId: "421900810930",
    appId: "1:421900810930:web:0ce874fd2d60f8865767ab"
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);
const database = getDatabase(app);
const statusElement = document.getElementById("coupleStatus");
const codeElement = document.getElementById("coupleCode");
const copyCodeButton = document.getElementById("copyCoupleCodeBtn");
const joinArea = document.getElementById("coupleJoinArea");
let currentUser = null;
let coupleListener = null;

function status(message, error = false) {
    if (!statusElement) return;
    statusElement.textContent = message;
    statusElement.style.color = error ? "#fda4af" : "#94a3b8";
}

function setSavedCouple(coupleId, inviteCode) {
    localStorage.setItem("lovalove_coupleId", coupleId);
    localStorage.setItem("lovalove_coupleCode", inviteCode);
    window.LovaCouple = { coupleId, inviteCode };
    if (codeElement) {
        codeElement.textContent = inviteCode;
        codeElement.classList.remove("hidden");
    }
    copyCodeButton?.classList.remove("hidden");
}

async function copyCoupleCode() {
    const code = codeElement?.textContent || "";
    if (!code) return;
    try {
        await navigator.clipboard.writeText(code);
    } catch (error) {
        const helper = document.createElement("textarea");
        helper.value = code;
        helper.style.position = "fixed";
        helper.style.opacity = "0";
        document.body.appendChild(helper);
        helper.select();
        document.execCommand("copy");
        helper.remove();
    }
    if (copyCodeButton) {
        copyCodeButton.textContent = "Kode Tersalin";
        setTimeout(() => { copyCodeButton.textContent = "Salin Kode Pasangan"; }, 1600);
    }
}

copyCodeButton?.addEventListener("click", copyCoupleCode);

function saveCoupleOnProfile(coupleId, inviteCode) {
    if (!currentUser) return Promise.resolve();
    return update(ref(database, `profiles/${currentUser.uid}`), { coupleId, coupleCode: inviteCode });
}

function currentProfile() {
    const personal = window.LovaProfilePersonal || {};
    return {
        name: personal.name || localStorage.getItem("lovalove_p1") || "Player 1",
        photoUrl: personal.photoUrl || localStorage.getItem("lovalove_photo_p1") || localStorage.getItem("lovalove_photo") || ""
    };
}

async function readUserProfile(uid) {
    if (!uid) return null;
    try {
        const userSnapshot = await get(ref(database, `users/${uid}`));
        let legacySnapshot = null;
        try {
            legacySnapshot = await get(ref(database, `profiles/${uid}`));
        } catch (error) {
            legacySnapshot = null;
        }
        const profile = userSnapshot.val() || {};
        const legacy = legacySnapshot?.val() || {};
        return {
            uid,
            name: profile.name || legacy.name1 || "Player",
            photo: profile.photoUrl || legacy.photo1 || "",
            email: profile.email || legacy.email || "Email tidak tersedia"
        };
    } catch (error) {
        return { uid, name: "Player", photo: "" };
    }
}

function listenCouple(coupleId) {
    if (coupleListener) coupleListener();
    coupleListener = onValue(ref(database, `couples/${coupleId}`), async snapshot => {
        const couple = snapshot.val();
        if (!couple) return;
        setSavedCouple(coupleId, couple.inviteCode || "");
        const player2Uid = couple.player2Uid || couple.player2?.uid;
        const connected = Boolean(couple.player1Uid || couple.player1?.uid) && Boolean(player2Uid);
        const profiles = {
            player1: await readUserProfile(couple.player1Uid || couple.player1?.uid),
            player2: await readUserProfile(player2Uid)
        };
        window.LovaCouple = { coupleId, inviteCode: couple.inviteCode || "", ...couple, profiles };
        window.dispatchEvent(new CustomEvent("lovalove:couple-ready", { detail: window.LovaCouple }));
        status(connected ? "Pasangan sudah terhubung. Semua game siap dimainkan." : "Kode tersimpan. Menunggu pasangan bergabung...");
    }, error => status(
        error?.code === "PERMISSION_DENIED"
            ? "Akses hubungan ditolak. Publish Firebase Rules terbaru, lalu refresh halaman."
            : "Status pasangan tidak dapat dimuat. Periksa koneksi Firebase.",
        true
    ));
}

function makeCode() {
    return "LOVE" + Math.random().toString(36).slice(2, 6).toUpperCase();
}

async function restoreSavedCouple(user) {
    if (!user) return;
    const profileSnapshot = await get(ref(database, `profiles/${user.uid}`));
    const savedProfile = profileSnapshot.val() || {};
    const savedId = savedProfile.coupleId || localStorage.getItem("lovalove_coupleId");
    const savedCode = savedProfile.coupleCode || localStorage.getItem("lovalove_coupleCode") || "";
    if (!savedId) return;
    await update(ref(database, `users/${user.uid}`), { coupleId: savedId });
    setSavedCouple(savedId, savedCode);
    listenCouple(savedId);
}

onAuthStateChanged(auth, async user => {
    currentUser = user;
    if (user) {
        try {
            await restoreSavedCouple(user);
        } catch (error) {
            status("Status pasangan belum bisa dimuat. Periksa koneksi Firebase.", true);
        }
    }
});

document.getElementById("createCoupleBtn")?.addEventListener("click", async () => {
    if (!currentUser) return status("Login terlebih dahulu untuk membuat pasangan.", true);
    const existingId = localStorage.getItem("lovalove_coupleId");
    if (existingId) return status("Akun ini sudah terhubung dengan pasangan.", true);
    const coupleId = `couple_${currentUser.uid}`;
    const inviteCode = makeCode();
    const profile = currentProfile();
    try {
        await update(ref(database), {
            [`couples/${coupleId}`]: { inviteCode, player1Uid: currentUser.uid, status: "waiting", createdAt: Date.now() },
            [`inviteCodes/${inviteCode}`]: { coupleId, ownerUid: currentUser.uid },
            [`users/${currentUser.uid}/coupleId`]: coupleId
        });
        setSavedCouple(coupleId, inviteCode);
        await saveCoupleOnProfile(coupleId, inviteCode);
        listenCouple(coupleId);
        status("Kode pasangan dibuat. Bagikan kode ini kepada pasangan.");
    } catch (error) {
        status("Kode pasangan gagal dibuat. Periksa Firebase Rules.", true);
    }
});

document.getElementById("joinCoupleBtn")?.addEventListener("click", () => {
    joinArea?.classList.remove("hidden");
    status("Masukkan kode pasangan dari pasanganmu.");
});

document.getElementById("joinCoupleConfirmBtn")?.addEventListener("click", async () => {
    if (!currentUser) return status("Login terlebih dahulu untuk bergabung.", true);
    const inviteCode = document.getElementById("coupleCodeInput").value.trim().toUpperCase();
    if (!inviteCode) return status("Masukkan kode pasangan.", true);
    try {
        const codeSnapshot = await get(ref(database, `inviteCodes/${inviteCode}`));
        if (!codeSnapshot.exists()) return status("Kode pasangan tidak ditemukan.", true);
        const coupleId = codeSnapshot.val().coupleId;
        await update(ref(database), {
            [`couples/${coupleId}/player2Uid`]: currentUser.uid,
            [`couples/${coupleId}/status`]: "connected",
            [`couples/${coupleId}/joinedAt`]: Date.now(),
            [`users/${currentUser.uid}/coupleId`]: coupleId
        });
        setSavedCouple(coupleId, inviteCode);
        await saveCoupleOnProfile(coupleId, inviteCode);
        listenCouple(coupleId);
        joinArea.classList.add("hidden");
        status("Berhasil terhubung dengan pasangan.");
    } catch (error) {
        status("Gagal bergabung. Periksa kode dan Firebase Rules.", true);
    }
});

window.LovaCouple = window.LovaCouple || {};
