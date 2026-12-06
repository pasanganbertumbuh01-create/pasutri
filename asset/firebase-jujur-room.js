import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { getDatabase, get, ref, set, update, onValue } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-database.js";

const firebaseConfig = { apiKey: "AIzaSyBmZQyouE1AtMVZZEJTD3tYPcBmDEOeaZc", authDomain: "lovalove-f6a9a.firebaseapp.com", databaseURL: "https://lovalove-f6a9a-default-rtdb.asia-southeast1.firebasedatabase.app", projectId: "lovalove-f6a9a", storageBucket: "lovalove-f6a9a.firebasestorage.app", messagingSenderId: "421900810930", appId: "1:421900810930:web:0ce874fd2d60f8865767ab" };
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const database = getDatabase(app);
const setup = document.getElementById("roomSetup");
const actions = document.getElementById("roomActions");
const joinArea = document.getElementById("roomJoinArea");
const codeElement = document.getElementById("roomCode");
const copyRoomCodeButton = document.getElementById("copyRoomCodeBtn");
const statusElement = document.getElementById("roomStatus");
const backButton = document.getElementById("roomBackBtn");
let user = null;
let roomId = "";
let pendingRoomMode = "";
let roomReadyEmitted = false;
let profilesEmitted = false;
let coupleGameListener = null;
let authReadyResolve;
const authReady = new Promise(resolve => { authReadyResolve = resolve; });
const status = text => { if (statusElement) statusElement.textContent = text; };
const profile = () => ({ name: window.LovaProfilePersonal?.name || localStorage.getItem("lovalove_p1") || "Player 1", photo: window.LovaProfilePersonal?.photoUrl || localStorage.getItem("lovalove_photo_p1") || "" });
const makeCode = () => Math.random().toString(36).slice(2, 8).toUpperCase();
async function readUserProfile(uid) {
	if (!uid) return null;
	try {
		const snapshot = await get(ref(database, `users/${uid}`));
		const personal = snapshot.val() || {};
		return { uid, name: personal.name || "Player", photo: personal.photoUrl || "" };
	} catch (error) {
		return { uid, name: "Player", photo: "" };
	}
}
function localAccountProfile() {
	const personal = window.LovaProfilePersonal || {};
	return {
		uid: user.uid,
		name: personal.name || localStorage.getItem("lovalove_p1") || "Player 1",
		photo: personal.photoUrl || localStorage.getItem("lovalove_photo_p1") || ""
	};
}
async function copyRoomCode() {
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
	if (copyRoomCodeButton) {
		copyRoomCodeButton.textContent = "Kode Tersalin";
		setTimeout(() => { copyRoomCodeButton.textContent = "Salin Kode Room"; }, 1600);
	}
}
copyRoomCodeButton?.addEventListener("click", copyRoomCode);
function showPage(join) { actions.classList.add("hidden"); backButton.classList.remove("hidden"); joinArea.classList.toggle("hidden", !join); document.getElementById("roomTitle").textContent = join ? "Gabung Room Online" : "Buat Room Online"; }
function resetPage() { actions.classList.remove("hidden"); backButton.classList.add("hidden"); joinArea.classList.add("hidden"); codeElement.classList.add("hidden"); copyRoomCodeButton?.classList.add("hidden"); status(""); document.getElementById("roomTitle").textContent = "Pilih cara bermain"; }
function ready(room) {
	window.JujurRoomRole = room?.player1?.uid && user ? (room.player1.uid === user.uid ? "host" : "guest") : "";
	window.dispatchEvent(new CustomEvent("lovalove:jujur-room-ready", { detail: { roomId, room } }));
}
function listenCoupleGame(coupleId) {
	roomId = `couple:${coupleId}`;
	if (coupleGameListener) coupleGameListener();
	coupleGameListener = onValue(ref(database, `couples/${coupleId}`), async snapshot => {
		const couple = snapshot.val();
		const player1Uid = couple?.player1Uid || couple?.player1?.uid;
		const player2Uid = couple?.player2Uid || couple?.player2?.uid;
		if (!player1Uid || !player2Uid) return status("Pasangan belum terhubung sepenuhnya.");
		await update(ref(database, `couples/${coupleId}/memberProfiles/${user.uid}`), localAccountProfile());
		const cachedProfiles = couple.memberProfiles || {};
		const [loadedPlayer1, loadedPlayer2] = await Promise.all([readUserProfile(player1Uid), readUserProfile(player2Uid)]);
		const player1 = cachedProfiles[player1Uid] || loadedPlayer1;
		const player2 = cachedProfiles[player2Uid] || loadedPlayer2;
		window.JujurRoomRole = user?.uid === player1Uid ? "host" : "guest";
		const profiles = {
			player1: player1 || { uid: player1Uid, name: "Player 1", photo: "" },
			player2: player2 || { uid: player2Uid, name: "Player 2", photo: "" }
		};
		window.dispatchEvent(new CustomEvent("lovalove:jujur-room-profiles-ready", { detail: { profiles, role: window.JujurRoomRole, state: couple.games?.jujur?.state || null, room: { mode: "online", player1: profiles.player1, player2: profiles.player2 } } }));
		if (couple.games?.jujur?.state) window.dispatchEvent(new CustomEvent("lovalove:jujur-room-state", { detail: couple.games.jujur.state }));
	}, () => status("Tidak bisa membaca koneksi pasangan. Periksa Firebase Rules."));
}
function listen(id) { roomId = id; roomReadyEmitted = false; profilesEmitted = false; status("Menghubungkan ke room..."); onValue(ref(database, `rooms/${id}`), snap => { const room = snap.val(); if (!room) return status("Room tidak ditemukan."); if (room.player1 && room.player2) { window.JujurRoomRole = user && room.player1.uid === user.uid ? "host" : "guest"; status(room.profiles ? "Profil pemain sudah dipilih." : "Dua pemain terhubung."); if (room.profiles && !profilesEmitted) { profilesEmitted = true; window.dispatchEvent(new CustomEvent("lovalove:jujur-room-profiles-ready", { detail: { profiles: room.profiles, room } })); } else if (!room.profiles && !roomReadyEmitted) { roomReadyEmitted = true; ready(room); } } else { codeElement.textContent = id; codeElement.classList.remove("hidden"); copyRoomCodeButton?.classList.remove("hidden"); status(`Room ${id} aktif. Menunggu pasangan...`); } if (room.state) window.dispatchEvent(new CustomEvent("lovalove:jujur-room-state", { detail: room.state })); }, error => { status("Tidak bisa membaca room. Periksa kode atau Firebase Rules."); }); }
onAuthStateChanged(auth, current => { user = current; authReadyResolve(current); });
document.getElementById("localRoomBtn")?.addEventListener("click", () => { pendingRoomMode = "local"; window.dispatchEvent(new CustomEvent("lovalove:jujur-room-mode", { detail: "local" })); });
document.getElementById("onlineCoupleBtn")?.addEventListener("click", async () => {
	await authReady;
	const coupleId = localStorage.getItem("lovalove_coupleId");
	if (!user) return status("Login terlebih dahulu.");
	if (!coupleId) return status("Hubungkan pasangan terlebih dahulu dari Profil Kami.");
	pendingRoomMode = "online";
	document.getElementById("profileSetup")?.classList.remove("active");
	actions.classList.add("hidden");
	backButton.classList.remove("hidden");
	document.getElementById("roomTitle").textContent = "Online dengan Pasangan";
	status("Menghubungkan ke room pasangan...");
	listenCoupleGame(coupleId);
});
document.getElementById("createRoomBtn")?.addEventListener("click", async () => { showPage(false); pendingRoomMode = "create"; await authReady; if (!user) return status("Login terlebih dahulu untuk membuat room online."); const id = makeCode(); await set(ref(database, `rooms/${id}`), { game: "jujur", mode: "online", status: "waiting", hostUid: user.uid, player1: { ...profile(), uid: user.uid } }); listen(id); });
document.getElementById("joinRoomBtn")?.addEventListener("click", () => { showPage(true); pendingRoomMode = "join"; codeElement.classList.add("hidden"); copyRoomCodeButton?.classList.add("hidden"); status("Masukkan kode room dari Player 1."); });
window.addEventListener("lovalove:jujur-profile-ready", async () => {
	if (pendingRoomMode === "local") { roomId = "local"; ready({ mode: "local" }); return; }
});
document.getElementById("joinRoomConfirmBtn")?.addEventListener("click", async () => { await authReady; if (!user) return status("Login terlebih dahulu untuk bergabung."); const id = document.getElementById("roomCodeInput").value.trim().toUpperCase(); if (!id) return status("Masukkan kode room."); const button = document.getElementById("joinRoomConfirmBtn"); button.disabled = true; status("Memasukkan kamu ke room..."); try { await update(ref(database, `rooms/${id}`), { status: "playing", guestUid: user.uid, player2: { ...profile(), uid: user.uid } }); listen(id); } catch (error) { button.disabled = false; status(error?.code === "PERMISSION_DENIED" ? "Akses ditolak. Periksa Firebase Rules untuk rooms." : "Room tidak ditemukan atau gagal dihubungkan."); } });
backButton?.addEventListener("click", resetPage);
window.JujurRoom = { get id() { return roomId; }, publishState(state) {
	if (!roomId || !user) return;
	if (roomId.startsWith("couple:")) return set(ref(database, `couples/${roomId.slice(7)}/games/jujur/state`), state);
	if (roomId !== "local") return set(ref(database, `rooms/${roomId}/state`), state);
}, assignProfiles(profiles) { if (roomId && !roomId.startsWith("couple:") && roomId !== "local" && user && window.JujurRoomRole === "host") return update(ref(database, `rooms/${roomId}`), { profiles }); } };
