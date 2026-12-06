import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { getDatabase, get, ref, set, onValue, update } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-database.js";

const config = { apiKey: "AIzaSyBmZQyouE1AtMVZZEJTD3tYPcBmDEOeaZc", authDomain: "lovalove-f6a9a.firebaseapp.com", databaseURL: "https://lovalove-f6a9a-default-rtdb.asia-southeast1.firebasedatabase.app", projectId: "lovalove-f6a9a", storageBucket: "lovalove-f6a9a.firebasestorage.app", messagingSenderId: "421900810930", appId: "1:421900810930:web:0ce874fd2d60f8865767ab" };
const app = initializeApp(config);
const auth = getAuth(app);
const database = getDatabase(app);
let user = null;
let coupleListener = null;

async function profile(uid) {
    if (!uid) return { uid: "", name: "Player", photo: "" };
    try {
        const snapshot = await get(ref(database, `users/${uid}`));
        const data = snapshot.val() || {};
        return { uid, name: data.name || "Player", photo: data.photoUrl || "" };
    } catch (error) {
        return { uid, name: "Player", photo: "" };
    }
}

function status(message) {
    window.dispatchEvent(new CustomEvent("lovalove:labirin-status", { detail: message }));
}

async function connectCouple() {
    if (!user) return status("Login terlebih dahulu untuk bermain live.");
    const localId = localStorage.getItem("lovalove_coupleId");
    let coupleId = localId;
    if (!coupleId) {
        const saved = await get(ref(database, `profiles/${user.uid}`));
        coupleId = saved.val()?.coupleId || "";
    }
    if (!coupleId) return status("Hubungkan akun pasangan terlebih dahulu.");
    if (coupleListener) coupleListener();
    coupleListener = onValue(ref(database, `couples/${coupleId}`), async snapshot => {
        const couple = snapshot.val() || {};
        const player1Uid = couple.player1Uid || couple.player1?.uid;
        const player2Uid = couple.player2Uid || couple.player2?.uid;
        if (!player1Uid || !player2Uid) return status("Pasangan belum terhubung sepenuhnya.");
        const [player1, player2] = await Promise.all([profile(player1Uid), profile(player2Uid)]);
        const cached = couple.memberProfiles || {};
        const profiles = { player1: cached[player1Uid] || player1, player2: cached[player2Uid] || player2 };
        await update(ref(database, `couples/${coupleId}/memberProfiles/${user.uid}`), {
            uid: user.uid,
            name: window.LovaProfilePersonal?.name || localStorage.getItem("lovalove_p1") || profiles[user.uid === player1Uid ? "player1" : "player2"].name,
            photo: window.LovaProfilePersonal?.photoUrl || localStorage.getItem("lovalove_photo_p1") || profiles[user.uid === player1Uid ? "player1" : "player2"].photo
        });
        const stateSnapshot = await get(ref(database, `couples/${coupleId}/games/labirin/state`));
        window.LabirinLive = {
            coupleId,
            uid: user.uid,
            role: user.uid === player1Uid ? "player1" : "player2",
            publish(state) { return set(ref(database, `couples/${coupleId}/games/labirin/state`), state); }
        };
        window.dispatchEvent(new CustomEvent("lovalove:labirin-profiles-ready", {
            detail: { profiles, role: window.LabirinLive.role, state: stateSnapshot.val() || null }
        }));
        status("Pasangan terhubung. Game live siap dimainkan.");
    }, () => status("Tidak bisa membaca pasangan. Periksa Firebase Rules."));
}

onAuthStateChanged(auth, current => {
    user = current;
    if (user) window.LovaFirebase = { user, database };
});
window.addEventListener("lovalove:labirin-couple-request", connectCouple);
