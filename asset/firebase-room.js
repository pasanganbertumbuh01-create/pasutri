import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { getDatabase, get, ref, set, update, onValue } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-database.js";

const firebaseConfig = {
    apiKey: "AIzaSyBmZQyouE1AtMVZZEJTD3tYPcBmDEOeaZc",
    authDomain: "lovalove-f6a9a.firebaseapp.com",
    databaseURL: "https://lovalove-f6a9a-default-rtdb.asia-southeast1.firebasedatabase.app",
    projectId: "lovalove-f6a9a",
    storageBucket: "lovalove-f6a9a.firebasestorage.app",
    messagingSenderId: "421900810930",
    appId: "1:421900810930:web:0ce874fd2d60f8865767ab"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const database = getDatabase(app);
const roomSetup = document.getElementById("roomSetup");
const roomStatus = document.getElementById("roomStatus");
const roomCodeElement = document.getElementById("roomCode");
const copyRoomCodeButton = document.getElementById("copyRoomCodeBtn");
const roomJoinArea = document.getElementById("roomJoinArea");
const roomActions = document.getElementById("roomActions");
const roomTitle = document.getElementById("roomTitle");
const roomBackButton = document.getElementById("roomBackBtn");
let currentRoomId = "";
let currentUser = null;
let roomListener = null;
let pendingRoomMode = "";
let coupleGameListener = null;
let coupleProfilesReady = false;
let lastTicTacAssignment = "";
let forceCoupleSelection = false;
let authReadyResolve;
const authReady = new Promise(resolve => { authReadyResolve = resolve; });

function status(message) { if (roomStatus) roomStatus.textContent = message; }
function showRoomPage(mode) {
    roomActions?.classList.add("hidden");
    roomBackButton?.classList.remove("hidden");
    if (roomTitle) roomTitle.textContent = mode === "create" ? "Buat Room Online" : "Gabung Room Online";
    if (mode === "create") roomJoinArea?.classList.add("hidden");
    if (mode === "join") roomJoinArea?.classList.remove("hidden");
}
function resetRoomPage() {
    roomActions?.classList.remove("hidden");
    roomBackButton?.classList.add("hidden");
    roomJoinArea?.classList.add("hidden");
    roomCodeElement?.classList.add("hidden");
    copyRoomCodeButton?.classList.add("hidden");
    if (roomTitle) roomTitle.textContent = "Pilih cara bermain";
    status("");
}
function profileData() {
    const selected = window.LovaRoomProfiles || {};
    return {
        name: selected.player1?.name || localStorage.getItem("lovalove_p1") || "Player 1",
        photo: selected.player1?.photo || localStorage.getItem("lovalove_photo_p1") || ""
    };
}
function profileDataTwo() {
    const selected = window.LovaRoomProfiles || {};
    return {
        name: selected.player2?.name || localStorage.getItem("lovalove_p2") || "Player 2",
        photo: selected.player2?.photo || localStorage.getItem("lovalove_photo_p2") || ""
    };
}
function emitReady(room) {
    window.dispatchEvent(new CustomEvent("lovalove:room-ready", { detail: { roomId: currentRoomId, room } }));
}
function listenRoom(roomId) {
    currentRoomId = roomId;
    if (roomListener) roomListener();
    roomListener = onValue(ref(database, `rooms/${roomId}`), snapshot => {
        const room = snapshot.val();
        if (!room) { status("Room tidak ditemukan."); return; }
        if (room.player1 && room.player2) {
            window.LovaRoomRole = currentUser && room.player1.uid === currentUser.uid ? "host" : "guest";
            status("Dua pemain terhubung. Memulai permainan...");
            emitReady(room);
        } else {
            status(`Room ${roomId} dibuat. Menunggu pasangan bergabung...`);
            roomCodeElement.textContent = roomId;
            roomCodeElement.classList.remove("hidden");
            copyRoomCodeButton?.classList.remove("hidden");
        }
        if (room.profiles) window.dispatchEvent(new CustomEvent("lovalove:room-profiles-ready", { detail: { profiles: room.profiles, room } }));
        if (room.state) window.dispatchEvent(new CustomEvent("lovalove:room-state", { detail: room.state }));
    }, () => status("Tidak bisa membaca room. Periksa kode atau Firebase Rules."));
}
function makeCode() { return Math.random().toString(36).slice(2, 8).toUpperCase(); }

async function readCoupleProfile(uid) {
    if (!uid) return null;
    try {
        const snapshot = await get(ref(database, `users/${uid}`));
        const profile = snapshot.val() || {};
        return { uid, name: profile.name || "Player", photo: profile.photoUrl || "" };
    } catch (error) {
        return { uid, name: "Player", photo: "" };
    }
}

function localAccountProfile() {
    const personal = window.LovaProfilePersonal || {};
    return {
        uid: currentUser.uid,
        name: personal.name || localStorage.getItem("lovalove_p1") || "Player",
        photo: personal.photoUrl || localStorage.getItem("lovalove_photo_p1") || ""
    };
}

async function getCoupleId() {
    const localCoupleId = localStorage.getItem("lovalove_coupleId");
    if (localCoupleId) return localCoupleId;
    if (!currentUser) return "";
    const snapshot = await get(ref(database, `profiles/${currentUser.uid}`));
    return snapshot.val()?.coupleId || "";
}

async function listenCoupleGame(coupleId) {
    currentRoomId = `couple:${coupleId}`;
    coupleProfilesReady = false;
    lastTicTacAssignment = "";
    if (coupleGameListener) coupleGameListener();
    coupleGameListener = onValue(ref(database, `couples/${coupleId}`), async snapshot => {
        const couple = snapshot.val() || {};
        const player1Uid = couple.player1Uid || couple.player1?.uid;
        const player2Uid = couple.player2Uid || couple.player2?.uid;
        if (!player1Uid || !player2Uid) {
            status("Pasangan belum terhubung sepenuhnya.");
            return;
        }
        await update(ref(database, `couples/${coupleId}/memberProfiles/${currentUser.uid}`), localAccountProfile());
        const cachedProfiles = couple.memberProfiles || {};
        const [loadedPlayer1, loadedPlayer2] = await Promise.all([
            readCoupleProfile(player1Uid),
            readCoupleProfile(player2Uid)
        ]);
        const player1 = cachedProfiles[player1Uid] || loadedPlayer1 || { uid: player1Uid, name: "Player", photo: "" };
        const player2 = cachedProfiles[player2Uid] || loadedPlayer2 || { uid: player2Uid, name: "Player", photo: "" };
        window.LovaRoomRole = currentUser.uid === player1Uid ? "host" : "guest";
        const room = {
            mode: "online-couple",
            player1: player1 || { uid: player1Uid, name: "Player 1", photo: "" },
            player2: player2 || { uid: player2Uid, name: "Player 2", photo: "" }
        };
        status("Pasangan terhubung. Memulai permainan...");
        const assignedRoles = couple.games?.tictac?.players;
        const validAssignment = assignedRoles?.player1Uid && assignedRoles?.player2Uid
            && assignedRoles.player1Uid !== assignedRoles.player2Uid
            && [player1Uid, player2Uid].includes(assignedRoles.player1Uid)
            && [player1Uid, player2Uid].includes(assignedRoles.player2Uid);
        const hasSavedState = Array.isArray(couple.games?.tictac?.state?.board);
        if (validAssignment) {
            const assignmentKey = `${assignedRoles.player1Uid}:${assignedRoles.player2Uid}`;
            if (forceCoupleSelection && !hasSavedState && window.LovaRoomRole === "host") {
                forceCoupleSelection = false;
                lastTicTacAssignment = "";
                window.dispatchEvent(new CustomEvent("lovalove:room-ready", {
                    detail: {
                        roomId: currentRoomId,
                        room,
                        availableProfiles: { player1: room.player1, player2: room.player2 },
                        existingAssignment: assignedRoles
                    }
                }));
            } else if (assignmentKey !== lastTicTacAssignment) {
                lastTicTacAssignment = assignmentKey;
                const [assignedPlayer1, assignedPlayer2] = await Promise.all([
                    readCoupleProfile(assignedRoles.player1Uid),
                    readCoupleProfile(assignedRoles.player2Uid)
                ]);
                window.dispatchEvent(new CustomEvent("lovalove:room-profiles-ready", {
                    detail: {
                        profiles: {
                            player1: cachedProfiles[assignedRoles.player1Uid] || assignedPlayer1,
                            player2: cachedProfiles[assignedRoles.player2Uid] || assignedPlayer2,
                            startingPlayerUid: assignedRoles.startingPlayerUid
                        },
                        room,
                        state: couple.games?.tictac?.state || null
                    }
                }));
            }
        } else if (!coupleProfilesReady) {
            coupleProfilesReady = true;
            window.dispatchEvent(new CustomEvent("lovalove:room-ready", {
                detail: {
                    roomId: currentRoomId,
                    room,
                    availableProfiles: { player1: room.player1, player2: room.player2 }
                }
            }));
        }
        if (couple.games?.tictac?.state) {
            window.dispatchEvent(new CustomEvent("lovalove:room-state-available", { detail: couple.games.tictac.state }));
        }
    }, () => status("Tidak bisa membaca koneksi pasangan. Periksa Firebase Rules."));
}

async function copyRoomCode() {
    const code = roomCodeElement?.textContent || "";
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
    if (copyRoomCodeButton) {
        copyRoomCodeButton.textContent = "Kode Tersalin";
        setTimeout(() => { copyRoomCodeButton.textContent = "Salin Kode Room"; }, 1600);
    }
}

copyRoomCodeButton?.addEventListener("click", copyRoomCode);

onAuthStateChanged(auth, user => {
    currentUser = user;
    if (user) window.LovaFirebase = { user, database };
    if (!user) status("Login diperlukan untuk mode online.");
    authReadyResolve(user);
});

document.getElementById("localRoomBtn")?.addEventListener("click", () => {
    pendingRoomMode = "local";
    window.dispatchEvent(new CustomEvent("lovalove:room-mode-selected", { detail: "local" }));
});

document.getElementById("coupleRoomBtn")?.addEventListener("click", async () => {
    await authReady;
    if (!currentUser) { status("Login terlebih dahulu untuk bermain online."); return; }
    try {
        const coupleId = await getCoupleId();
        if (!coupleId) { status("Hubungkan akun pasangan terlebih dahulu."); return; }
        roomActions?.classList.add("hidden");
        roomBackButton?.classList.remove("hidden");
        if (roomTitle) roomTitle.textContent = "Online dengan Pasangan";
        pendingRoomMode = "couple";
        forceCoupleSelection = true;
        await listenCoupleGame(coupleId);
    } catch (error) {
        status("Koneksi pasangan belum bisa dimuat. Periksa Firebase Rules.");
    }
});

document.getElementById("createRoomBtn")?.addEventListener("click", () => {
    showRoomPage("create");
    pendingRoomMode = "create";
    createRoom();
});

async function createRoom() {
    await authReady;
    if (!currentUser) { status("Login terlebih dahulu untuk membuat room online."); return; }
    try {
        const code = makeCode();
        const player = profileData();
        await set(ref(database, `rooms/${code}`), { game: "tictac", mode: "online", status: "waiting", hostUid: currentUser.uid, player1: { ...player, uid: currentUser.uid }, state: null });
        roomJoinArea.classList.add("hidden");
        copyRoomCodeButton?.classList.remove("hidden");
        status(`Bagikan kode ${code} kepada pasangan.`);
        listenRoom(code);
    } catch (error) {
        status("Room gagal dibuat. Periksa Firebase Rules untuk rooms.");
    }
}

document.getElementById("joinRoomBtn")?.addEventListener("click", () => {
    showRoomPage("join");
    pendingRoomMode = "join";
    roomCodeElement.classList.add("hidden");
    copyRoomCodeButton?.classList.add("hidden");
    status("Masukkan kode room dari Player 1.");
});

roomBackButton?.addEventListener("click", resetRoomPage);

window.addEventListener("lovalove:room-profile-ready", () => {
    if (pendingRoomMode === "local") {
        currentRoomId = "local";
        emitReady({ mode: "local", player1: profileData(), player2: profileDataTwo() });
    }
});

document.getElementById("joinRoomConfirmBtn")?.addEventListener("click", async () => {
    await authReady;
    if (!currentUser) { status("Login terlebih dahulu untuk bergabung."); return; }
    const code = document.getElementById("roomCodeInput").value.trim().toUpperCase();
    if (!code) { status("Masukkan kode room."); return; }
    const button = document.getElementById("joinRoomConfirmBtn");
    button.disabled = true;
    status("Memasukkan kamu ke room...");
    try {
        const player = profileData();
        await update(ref(database, `rooms/${code}`), { status: "playing", guestUid: currentUser.uid, player2: { ...player, uid: currentUser.uid } });
        listenRoom(code);
    } catch (error) {
        button.disabled = false;
        status(error?.code === "PERMISSION_DENIED" ? "Akses ditolak. Periksa Firebase Rules untuk rooms." : "Room tidak ditemukan atau gagal dihubungkan.");
    }
});

window.LovaRoom = {
    get id() { return currentRoomId; },
    get isOnline() { return currentRoomId !== "local" && Boolean(currentRoomId); },
    publishState(state) {
        if (!currentRoomId || currentRoomId === "local" || !currentUser) return;
        if (currentRoomId.startsWith("couple:")) {
            return set(ref(database, `couples/${currentRoomId.slice(7)}/games/tictac/state`), state);
        }
        return set(ref(database, `rooms/${currentRoomId}/state`), state);
    },
    assignProfiles(profiles) {
        if (!currentRoomId || currentRoomId === "local" || !currentUser || window.LovaRoomRole !== "host") return;
        if (currentRoomId.startsWith("couple:")) {
            return set(ref(database, `couples/${currentRoomId.slice(7)}/games/tictac/players`), {
                player1Uid: profiles.player1.uid,
                player2Uid: profiles.player2.uid,
                startingPlayerUid: profiles.startingPlayerUid || profiles.player1.uid
            });
        }
        return update(ref(database, `rooms/${currentRoomId}`), { profiles });
    }
};
