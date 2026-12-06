/* ============================================================================
   LOVALOVE AIRCONSOLE ENGINE
   - Connects 1 Main Screen (TV / Laptop) with 2 Phone Controllers (controller.html)
   - Primary transport: Firebase Realtime Database (airconsole/{code})
   - Fallback transport: BroadcastChannel + localStorage (instant same-browser test)
============================================================================ */
import { getApp, getApps, initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { getDatabase, ref, set, update, get, onValue, onDisconnect } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-database.js";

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

function waitForAuthUser(timeoutMs = 1500) {
    if (auth.currentUser) return Promise.resolve(auth.currentUser);
    return new Promise((resolve) => {
        let done = false;
        const finish = (u) => {
            if (done) return;
            done = true;
            try { unsub(); } catch (_) {}
            resolve(u || null);
        };
        const timer = setTimeout(() => finish(auth.currentUser), timeoutMs);
        const unsub = onAuthStateChanged(auth, (u) => {
            clearTimeout(timer);
            finish(u);
        });
    });
}

async function generateUniqueCode(ownerKey) {
    for (let attempt = 0; attempt < 8; attempt++) {
        const candidate = String(Math.floor(100000 + Math.random() * 900000));
        try {
            const snap = await get(ref(database, `airconsole/${candidate}`));
            const val = snap.val();
            if (!val || val.ownerKey === ownerKey) return candidate;
        } catch (_) {
            return candidate;
        }
    }
    return String(Math.floor(100000 + Math.random() * 900000));
}

export async function resolveBoundAirConsoleCode() {
    try {
        const user = await waitForAuthUser();
        if (user && !user.isAnonymous) {
            let coupleId = localStorage.getItem("lovalove_coupleId") || "";
            if (!coupleId) {
                try {
                    const uSnap = await get(ref(database, `users/${user.uid}/coupleId`));
                    if (uSnap.exists() && uSnap.val()) {
                        coupleId = String(uSnap.val());
                        localStorage.setItem("lovalove_coupleId", coupleId);
                    }
                } catch (_) {}
            }

            if (coupleId) {
                try {
                    const cRef = ref(database, `couples/${coupleId}/airconsoleCode`);
                    const cSnap = await get(cRef);
                    let code = String(cSnap.val() || "").replace(/\D/g, "").slice(0, 6);
                    if (code.length !== 6) {
                        code = await generateUniqueCode(coupleId);
                        await set(cRef, code);
                    }
                    localStorage.setItem(SAVED_CODE_KEY, code);
                    return { code, ownerKey: coupleId, boundTo: "couple" };
                } catch (_) {}
            }

            try {
                const uCodeRef = ref(database, `users/${user.uid}/airconsoleCode`);
                const uCodeSnap = await get(uCodeRef);
                let code = String(uCodeSnap.val() || "").replace(/\D/g, "").slice(0, 6);
                if (code.length !== 6) {
                    code = await generateUniqueCode(user.uid);
                    await set(uCodeRef, code);
                }
                localStorage.setItem(SAVED_CODE_KEY, code);
                return { code, ownerKey: user.uid, boundTo: "user" };
            } catch (_) {}
        }
    } catch (_) {}

    return { code: getPersistentAirConsoleCode(), ownerKey: "local", boundTo: "local" };
}

const LOCAL_PREFIX = "lovalove_airconsole_room_";
const SAVED_CODE_KEY = "lovalove_airconsole_code";
const SAVED_ACTIVE_KEY = "lovalove_airconsole_active";
const bc = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel("lovalove_airconsole_v1") : null;

export function getPersistentAirConsoleCode() {
    let code = "";
    try {
        code = (localStorage.getItem(SAVED_CODE_KEY) || "").replace(/\D/g, "").slice(0, 6);
        if (code.length !== 6) {
            code = String(Math.floor(100000 + Math.random() * 900000));
            localStorage.setItem(SAVED_CODE_KEY, code);
        }
    } catch (_) {
        code = String(Math.floor(100000 + Math.random() * 900000));
    }
    return code;
}

export function isAirConsoleSessionActive() {
    try {
        const params = new URLSearchParams(window.location.search);
        return params.get("airconsole") === "1" || sessionStorage.getItem(SAVED_ACTIVE_KEY) === "1";
    } catch (_) {
        return false;
    }
}

export function setAirConsoleSessionActive(flag) {
    try {
        if (flag) sessionStorage.setItem(SAVED_ACTIVE_KEY, "1");
        else sessionStorage.removeItem(SAVED_ACTIVE_KEY);
    } catch (_) {}
}

function readLocalRoom(code) {
    try {
        const raw = localStorage.getItem(LOCAL_PREFIX + code);
        return raw ? JSON.parse(raw) : null;
    } catch (_) {
        return null;
    }
}

function writeLocalRoom(code, data) {
    try {
        localStorage.setItem(LOCAL_PREFIX + code, JSON.stringify(data));
        bc?.postMessage({ type: "room-update", code, data });
    } catch (_) {}
}

function mergeLocalRoom(code, patch) {
    const cur = readLocalRoom(code) || {};
    const next = { ...cur, ...patch };
    if (patch.players && cur.players) next.players = { ...cur.players, ...patch.players };
    if (patch.state && cur.state) next.state = { ...cur.state, ...patch.state };
    writeLocalRoom(code, next);
    return next;
}

/* ============================================================================
   HOST (MAIN SCREEN: TV / LAPTOP)
============================================================================ */
async function resolveCoupleProfileNames(ownerKey) {
    let p1 = (localStorage.getItem("lovalove_p1") || "").trim();
    let p2 = (localStorage.getItem("lovalove_p2") || "").trim();
    try {
        const lp = window.LovaCouple?.profiles;
        if (lp?.player1?.name) p1 = lp.player1.name;
        if (lp?.player2?.name) p2 = lp.player2.name;
    } catch (_) {}
    if ((!p1 || !p2) && ownerKey && ownerKey.startsWith("couple_")) {
        try {
            const cSnap = await get(ref(database, `couples/${ownerKey}`));
            const c = cSnap.val();
            if (c) {
                const [u1, u2] = await Promise.all([
                    c.player1Uid ? get(ref(database, `users/${c.player1Uid}/name`)).catch(() => null) : null,
                    c.player2Uid ? get(ref(database, `users/${c.player2Uid}/name`)).catch(() => null) : null
                ]);
                if (u1?.exists() && u1.val()) p1 = String(u1.val());
                if (u2?.exists() && u2.val()) p2 = String(u2.val());
            }
        } catch (_) {}
    }
    return {
        p1: p1 || "Player 1",
        p2: p2 || "Player 2"
    };
}

export async function fetchAirConsoleProfileNames(code) {
    const cleanCode = String(code || "").replace(/\D/g, "").slice(0, 6);
    if (cleanCode.length !== 6) return null;
    try {
        const snap = await get(ref(database, `airconsole/${cleanCode}/profileNames`));
        if (snap.exists() && snap.val()) return snap.val();
    } catch (_) {}
    const local = readLocalRoom(cleanCode);
    return local?.profileNames || null;
}

export async function createAirConsoleHost({ game, initialState = {}, preservePlayers = false, onPlayersChange, onCommand, onModeChange }) {
    const resolved = await resolveBoundAirConsoleCode();
    const code = resolved.code;
    const ownerKey = resolved.ownerKey;
    const profileNames = await resolveCoupleProfileNames(ownerKey);
    const roomRef = ref(database, `airconsole/${code}`);
    let useLocalFallback = false;
    let unsubFirebase = null;
    let lastCommandId = 0;

    let existingRoom = null;
    if (preservePlayers) {
        try {
            const snap = await get(roomRef);
            if (snap.exists()) existingRoom = snap.val();
        } catch (_) {}
        if (!existingRoom) existingRoom = readLocalRoom(code);
    }

    const preservedPlayers = (preservePlayers && existingRoom?.players)
        ? existingRoom.players
        : {
            p1: { name: "", connected: false },
            p2: { name: "", connected: false }
        };

    const initialRoom = {
        code,
        ownerKey,
        profileNames,
        game,
        status: (preservePlayers && existingRoom?.status === "playing") ? "playing" : "lobby",
        hostSlot: existingRoom?.hostSlot || "",
        createdAt: existingRoom?.createdAt || Date.now(),
        players: preservedPlayers,
        state: initialState,
        command: null
    };

    try {
        if (preservePlayers && existingRoom) {
            await update(roomRef, { game, profileNames, status: initialRoom.status, state: initialState, command: null });
        } else {
            await set(roomRef, initialRoom);
        }
    } catch (err) {
        useLocalFallback = true;
        writeLocalRoom(code, initialRoom);
        if (onModeChange) onModeChange("local-fallback", err);
    }

    if (preservePlayers && existingRoom) {
        writeLocalRoom(code, initialRoom);
    }

    function handleRoomSnapshot(data) {
        if (!data) return;
        if (onPlayersChange) onPlayersChange(data.players || {}, data);
        if (data.command && data.command.id && data.command.id !== lastCommandId) {
            lastCommandId = data.command.id;
            if (onCommand) onCommand(data.command, data);
        }
    }

    if (!useLocalFallback) {
        if (onModeChange) onModeChange("firebase");
        unsubFirebase = onValue(roomRef, (snap) => {
            handleRoomSnapshot(snap.val());
        }, (err) => {
            useLocalFallback = true;
            writeLocalRoom(code, initialRoom);
            if (onModeChange) onModeChange("local-fallback", err);
        });
    } else if (preservePlayers && existingRoom) {
        setTimeout(() => handleRoomSnapshot(initialRoom), 30);
    }

    // Always also listen to BroadcastChannel/storage for instant same-browser testing
    const onBcMessage = (ev) => {
        if (ev.data?.type === "room-update" && ev.data.code === code) {
            handleRoomSnapshot(ev.data.data);
        }
    };
    const onStorage = (ev) => {
        if (ev.key === LOCAL_PREFIX + code && ev.newValue) {
            try { handleRoomSnapshot(JSON.parse(ev.newValue)); } catch (_) {}
        }
    };
    bc?.addEventListener("message", onBcMessage);
    window.addEventListener("storage", onStorage);

    async function publishState(state, status) {
        const patch = { state };
        if (status) patch.status = status;
        if (useLocalFallback) {
            mergeLocalRoom(code, patch);
            return;
        }
        try {
            await update(roomRef, patch);
        } catch (_) {
            mergeLocalRoom(code, patch);
        }
    }

    function destroy() {
        if (typeof unsubFirebase === "function") unsubFirebase();
        bc?.removeEventListener("message", onBcMessage);
        window.removeEventListener("storage", onStorage);
    }

    const controllerUrl = new URL("controller.html", window.location.href);
    controllerUrl.searchParams.set("code", code);

    return {
        code,
        controllerUrl: controllerUrl.toString(),
        isLocalFallback: () => useLocalFallback,
        publishState,
        destroy
    };
}

/* ============================================================================
   CONTROLLER (PHONE)
============================================================================ */
export async function joinAirConsoleController({ code, slot, name, onRoomUpdate, onError }) {
    const cleanCode = String(code || "").replace(/\D/g, "").slice(0, 6);
    if (cleanCode.length !== 6) {
        if (onError) onError("Masukkan 6 digit kode room dari layar utama.");
        return null;
    }

    const roomRef = ref(database, `airconsole/${cleanCode}`);
    let useLocalFallback = false;
    let roomData = null;

    try {
        const snap = await get(roomRef);
        if (snap.exists()) {
            roomData = snap.val();
        } else {
            const local = readLocalRoom(cleanCode);
            if (local) {
                useLocalFallback = true;
                roomData = local;
            } else {
                if (onError) onError("Kode room tidak ditemukan. Pastikan layar utama sudah membuka Console Mode.");
                return null;
            }
        }
    } catch (err) {
        const local = readLocalRoom(cleanCode);
        if (local) {
            useLocalFallback = true;
            roomData = local;
        } else {
            if (onError) onError("Gagal terhubung ke Firebase. Pastikan Firebase Rules mengizinkan path 'airconsole'.");
            return null;
        }
    }

    const chosenSlot = slot === "p2" ? "p2" : "p1";
    let deviceId = "";
    try {
        deviceId = sessionStorage.getItem("lovalove_ac_device_id") || "";
        if (!deviceId) {
            deviceId = "dev_" + Math.random().toString(36).slice(2, 10) + "_" + Date.now();
            sessionStorage.setItem("lovalove_ac_device_id", deviceId);
        }
    } catch (_) {
        deviceId = "dev_" + Date.now();
    }

    const existingSlotData = roomData?.players?.[chosenSlot];
    if (existingSlotData?.connected && existingSlotData.deviceId && existingSlotData.deviceId !== deviceId) {
        if (onError) onError(`Slot ${chosenSlot === "p1" ? "Player 1" : "Player 2"} sudah dipakai HP lain. Pilih slot satunya!`);
        return null;
    }

    const playerPayload = {
        name: (name || (chosenSlot === "p1" ? "Player 1" : "Player 2")).trim(),
        connected: true,
        deviceId,
        joinedAt: Date.now()
    };

    const existingHost = roomData.hostSlot;
    const hostPatch = !existingHost ? { hostSlot: chosenSlot } : {};

    let unsubFirebase = null;
    if (useLocalFallback) {
        const updated = mergeLocalRoom(cleanCode, { ...hostPatch, players: { [chosenSlot]: playerPayload } });
        if (onRoomUpdate) onRoomUpdate(updated);
    } else {
        const playerRef = ref(database, `airconsole/${cleanCode}/players/${chosenSlot}`);
        await set(playerRef, playerPayload);
        if (!existingHost) {
            try { await update(roomRef, { hostSlot: chosenSlot }); } catch (_) {}
        }
        try { onDisconnect(playerRef).update({ connected: false }); } catch (_) {}
        unsubFirebase = onValue(roomRef, (snap) => {
            const val = snap.val();
            if (val && onRoomUpdate) onRoomUpdate(val);
        });
    }

    const onBcMessage = (ev) => {
        if (ev.data?.type === "room-update" && ev.data.code === cleanCode && onRoomUpdate) {
            onRoomUpdate(ev.data.data);
        }
    };
    const onStorage = (ev) => {
        if (ev.key === LOCAL_PREFIX + cleanCode && ev.newValue && onRoomUpdate) {
            try { onRoomUpdate(JSON.parse(ev.newValue)); } catch (_) {}
        }
    };
    bc?.addEventListener("message", onBcMessage);
    window.addEventListener("storage", onStorage);

    async function sendCommand(type, payload = {}) {
        const command = {
            id: Date.now() + Math.floor(Math.random() * 1000),
            from: chosenSlot,
            type,
            payload
        };
        if (useLocalFallback) {
            mergeLocalRoom(cleanCode, { command });
            return;
        }
        try {
            await set(ref(database, `airconsole/${cleanCode}/command`), command);
        } catch (_) {
            mergeLocalRoom(cleanCode, { command });
        }
    }

    async function disconnect() {
        if (typeof unsubFirebase === "function") unsubFirebase();
        bc?.removeEventListener("message", onBcMessage);
        window.removeEventListener("storage", onStorage);
        if (useLocalFallback) {
            mergeLocalRoom(cleanCode, { players: { [chosenSlot]: { ...playerPayload, connected: false } } });
        } else {
            try { await update(ref(database, `airconsole/${cleanCode}/players/${chosenSlot}`), { connected: false }); } catch (_) {}
        }
    }

    return {
        code: cleanCode,
        slot: chosenSlot,
        game: roomData.game || "tictac",
        sendCommand,
        disconnect
    };
}
