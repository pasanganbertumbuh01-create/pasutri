import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import { getAuth, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { getDatabase, ref, get, set, update } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-database.js";

const firebaseConfig = {
    apiKey: "AIzaSyBmZQyouE1AtMVZZEJTD3tYPcBmDEOeaZc",
    authDomain: "lovalove-f6a9a.firebaseapp.com",
    databaseURL: "https://lovalove-f6a9a-default-rtdb.asia-southeast1.firebasedatabase.app",
    projectId: "lovalove-f6a9a",
    storageBucket: "lovalove-f6a9a.firebasestorage.app",
    messagingSenderId: "421900810930",
    appId: "1:421900810930:web:0ce874fd2d60f8865767ab",
    measurementId: "G-6L8E1WE0CE"
};

const statusElement = document.getElementById("firebaseStatus");
const profileForm = document.getElementById("profileForm");
const profileFields = {
    name1: document.getElementById("player1"),
    name2: document.getElementById("player2"),
    email: document.getElementById("profileEmail"),
    photo1: document.getElementById("profilePhotoPreview1"),
    photo2: document.getElementById("profilePhotoPreview2")
};

function setStatus(message, isError = false) {
    if (!statusElement) return;
    statusElement.textContent = message;
    statusElement.className = `mt-3 text-center text-xs ${isError ? "text-amber-300" : "text-emerald-300"}`;
}

function applyCloudProfile(profile, includePersonal = false) {
    if (!profile) return;
    if (includePersonal && profile.name1 && profileFields.name1) profileFields.name1.value = profile.name1;
    if (profile.coupleId) localStorage.setItem("lovalove_coupleId", profile.coupleId);
    if (profile.coupleCode) localStorage.setItem("lovalove_coupleCode", profile.coupleCode);
}

async function readProfile(user, database) {
    const snapshot = await get(ref(database, `profiles/${user.uid}`));
    if (snapshot.exists()) applyCloudProfile(snapshot.val());
}

async function readPersonalProfile(user, database) {
    const personalSnapshot = await get(ref(database, `users/${user.uid}`));
    if (personalSnapshot.exists()) {
        const personal = personalSnapshot.val() || {};
        const legacySnapshot = await get(ref(database, `profiles/${user.uid}`));
        const legacy = legacySnapshot.val() || {};
        const fallbackName = personal.name || legacy.name1 || localStorage.getItem("lovalove_p1") || "Player 1";
        const fallbackPartnerName = personal.partnerName || legacy.name2 || localStorage.getItem("lovalove_p2") || "Player 2";
        const fallbackPhoto = personal.photoUrl || legacy.photo1 || localStorage.getItem("lovalove_photo_p1") || localStorage.getItem("lovalove_photo") || "";
        const fallbackPartnerPhoto = personal.partnerPhotoUrl || legacy.photo2 || localStorage.getItem("lovalove_photo_p2") || "";
        if (!personal.name || !personal.photoUrl || !personal.partnerName || !personal.partnerPhotoUrl) {
            await update(ref(database, `users/${user.uid}`), {
                name: fallbackName,
                photoUrl: fallbackPhoto,
                partnerName: fallbackPartnerName,
                partnerPhotoUrl: fallbackPartnerPhoto,
                email: personal.email || user.email || "",
                updatedAt: Date.now()
            });
            personal.name = fallbackName;
            personal.photoUrl = fallbackPhoto;
            personal.partnerName = fallbackPartnerName;
            personal.partnerPhotoUrl = fallbackPartnerPhoto;
        }
        if (personal.name && profileFields.name1) profileFields.name1.value = personal.name;
        if (personal.partnerName && profileFields.name2) profileFields.name2.value = personal.partnerName;
        if (profileFields.email) profileFields.email.textContent = personal.email || user.email || "Akun Firebase";
        if (personal.photoUrl && profileFields.photo1) {
            profileFields.photo1.src = personal.photoUrl;
            profileFields.photo1.classList.add("visible");
        }
        if (personal.name) localStorage.setItem("lovalove_p1", personal.name);
        if (personal.partnerName) localStorage.setItem("lovalove_p2", personal.partnerName);
        if (personal.photoUrl) localStorage.setItem("lovalove_photo_p1", personal.photoUrl);
        if (personal.partnerPhotoUrl) localStorage.setItem("lovalove_photo_p2", personal.partnerPhotoUrl);
        window.LovaProfilePersonal = personal;
        window.dispatchEvent(new CustomEvent("lovalove:personal-profile-loaded", { detail: personal }));
        return true;
    }
    const legacyName = localStorage.getItem("lovalove_p1") || "Player 1";
    const legacyPhoto = localStorage.getItem("lovalove_photo_p1") || localStorage.getItem("lovalove_photo") || "";
    await update(ref(database, `users/${user.uid}`), {
        name: legacyName,
        photoUrl: legacyPhoto,
        partnerName: localStorage.getItem("lovalove_p2") || "Player 2",
        partnerPhotoUrl: localStorage.getItem("lovalove_photo_p2") || "",
        email: user.email || "",
        migratedFrom: "localStorage",
        updatedAt: Date.now()
    });
    if (profileFields.email) profileFields.email.textContent = user.email || "Akun Firebase";
    window.LovaProfilePersonal = {
        name: legacyName,
        photoUrl: legacyPhoto,
        partnerName: localStorage.getItem("lovalove_p2") || "Player 2",
        partnerPhotoUrl: localStorage.getItem("lovalove_photo_p2") || ""
    };
    window.dispatchEvent(new CustomEvent("lovalove:personal-profile-loaded", {
        detail: window.LovaProfilePersonal
    }));
    return false;
}

async function syncProfile(user, database) {
    const personal = {
        name: (profileFields.name1?.value || "").trim(),
        photoUrl: localStorage.getItem("lovalove_photo_p1") || localStorage.getItem("lovalove_photo") || "",
        partnerName: (profileFields.name2?.value || "").trim(),
        partnerPhotoUrl: localStorage.getItem("lovalove_photo_p2") || "",
        email: user.email || "",
        updatedAt: Date.now()
    };
    const profile = {
        coupleId: localStorage.getItem("lovalove_coupleId") || "",
        coupleCode: localStorage.getItem("lovalove_coupleCode") || "",
        updatedAt: Date.now()
    };
    await update(ref(database, `users/${user.uid}`), personal);
    await update(ref(database, `profiles/${user.uid}`), profile);
    window.LovaProfilePersonal = personal;
    setStatus("Profil tersimpan di perangkat dan Firebase.");
}

try {
    const app = initializeApp(firebaseConfig);
    const auth = getAuth(app);
    const database = getDatabase(app);

    onAuthStateChanged(auth, async user => {
        if (!user || user.isAnonymous) {
            setStatus("Silakan login untuk membuka profil dan permainan.", true);
            if (user?.isAnonymous) await signOut(auth);
            window.location.replace("login.html");
            return;
        }
        window.LovaFirebase = { user, database };
        setStatus("Terhubung aman ke Firebase.");
        try {
            await readPersonalProfile(user, database);
            await readProfile(user, database);
        } catch (error) {
            setStatus(
                error?.code === "PERMISSION_DENIED"
                    ? "Profil lokal aktif. Izinkan akses users/{uid} di Firebase Rules."
                    : "Profil lokal aktif. Data cloud belum bisa dibaca.",
                true
            );
        }
    });

    window.addEventListener("lovalove:profile-saved", async () => {
        const user = auth.currentUser;
        if (!user) return;
        try {
            await syncProfile(user, database);
        } catch (error) {
            setStatus(
                error?.code === "PERMISSION_DENIED"
                    ? "Profil tersimpan di perangkat. Tambahkan akses users/{uid} di Firebase Rules."
                    : "Profil tersimpan di perangkat. Firebase belum dapat diperbarui.",
                true
            );
        }
    });
} catch (error) {
    const authSetupRequired = error?.code === "auth/operation-not-allowed";
    setStatus(
        authSetupRequired
            ? "Aktifkan Anonymous sign-in di Firebase Authentication."
            : "Profil lokal aktif. Firebase belum tersambung.",
        true
    );
}
