import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { getDatabase, get, ref, set, onValue, update } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-database.js";

const config = { apiKey: "AIzaSyBmZQyouE1AtMVZZEJTD3tYPcBmDEOeaZc", authDomain: "lovalove-f6a9a.firebaseapp.com", databaseURL: "https://lovalove-f6a9a-default-rtdb.asia-southeast1.firebasedatabase.app", projectId: "lovalove-f6a9a", storageBucket: "lovalove-f6a9a.firebasestorage.app", messagingSenderId: "421900810930", appId: "1:421900810930:web:0ce874fd2d60f8865767ab" };
const app = initializeApp(config);
const auth = getAuth(app);
const database = getDatabase(app);
let user = null;
let listener = null;
let profilesKey = "";

async function readProfile(uid) {
    try {
        const snapshot = await get(ref(database, `users/${uid}`));
        const profile = snapshot.val() || {};
        return { uid, name: profile.name || "Player", photo: profile.photoUrl || "" };
    } catch (error) {
        return { uid, name: "Player", photo: "" };
    }
}

async function connect() {
    if (!user) return window.dispatchEvent(new CustomEvent("lovalove:belajar-status", { detail: "Login terlebih dahulu untuk bermain live." }));
    let coupleId = localStorage.getItem("lovalove_coupleId");
    if (!coupleId) {
        const profile = await get(ref(database, `profiles/${user.uid}`));
        coupleId = profile.val()?.coupleId || "";
    }
    if (!coupleId) return window.dispatchEvent(new CustomEvent("lovalove:belajar-status", { detail: "Hubungkan akun pasangan terlebih dahulu." }));
    if (listener) listener();
    profilesKey = "";
    listener = onValue(ref(database, `couples/${coupleId}`), async snapshot => {
        const couple = snapshot.val() || {};
        const p1Uid = couple.player1Uid || couple.player1?.uid;
        const p2Uid = couple.player2Uid || couple.player2?.uid;
        if (!p1Uid || !p2Uid) return;
        const [p1, p2] = await Promise.all([readProfile(p1Uid), readProfile(p2Uid)]);
        const cached = couple.memberProfiles || {};
        const profiles = { player1: cached[p1Uid] || p1, player2: cached[p2Uid] || p2 };
        await update(ref(database, `couples/${coupleId}/memberProfiles/${user.uid}`), {
            uid: user.uid,
            name: window.LovaProfilePersonal?.name || profiles[user.uid === p1Uid ? "player1" : "player2"].name,
            photo: window.LovaProfilePersonal?.photoUrl || profiles[user.uid === p1Uid ? "player1" : "player2"].photo
        });
        const state = (await get(ref(database, `couples/${coupleId}/games/belajar/state`))).val();
        window.BelajarLive = {
            coupleId,
            role: user.uid === p1Uid ? "player1" : "player2",
            publish(value) { return set(ref(database, `couples/${coupleId}/games/belajar/state`), value); }
        };
        const nextProfilesKey = `${profiles.player1.uid}:${profiles.player2.uid}`;
        if (nextProfilesKey !== profilesKey) {
            profilesKey = nextProfilesKey;
            window.dispatchEvent(new CustomEvent("lovalove:belajar-profiles-ready", { detail: { profiles, role: window.BelajarLive.role, state: state || null } }));
        } else if (state) {
            window.dispatchEvent(new CustomEvent("lovalove:belajar-state", { detail: state }));
        }
    }, () => window.dispatchEvent(new CustomEvent("lovalove:belajar-status", { detail: "Pasangan belum bisa dimuat. Periksa Firebase Rules." })));
}

onAuthStateChanged(auth, current => { user = current; });
window.addEventListener("lovalove:belajar-couple-request", connect);
