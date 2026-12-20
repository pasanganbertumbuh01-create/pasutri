/* ============================================================================
   LOVALOVE UNIVERSAL AIRCONSOLE HOST HELPER
   - Mounts "MODE AIRCONSOLE (TV + HP)" button on any game's opening/mode screen
   - Renders unified Cozy 3D QR + 6-digit Code + Live P1/P2 Slot Lobby Modal
   - Locks hostSlot to the first player who joins (enforces host-only controls)
   - Auto-starts game when both P1 & P2 connect and syncs dynamic pad buttons
============================================================================ */
import { createAirConsoleHost, isAirConsoleSessionActive, setAirConsoleSessionActive } from "./lovalove-airconsole.js";

function injectHostStyles() {
    if (document.getElementById("llAirConsoleHostStyles")) return;
    const style = document.createElement("style");
    style.id = "llAirConsoleHostStyles";
    style.textContent = `
        .ll-ac-launch-btn {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 8px;
            padding: 12px 22px;
            border-radius: 999px;
            border: 2.5px solid #ffe4a3;
            background: linear-gradient(180deg, #ffb838 0%, #f07b18 55%, #d64928 100%) !important;
            color: #ffffff !important;
            font-family: 'Fredoka', sans-serif !important;
            font-size: 0.92rem !important;
            font-weight: 700 !important;
            letter-spacing: 0.04em;
            cursor: pointer;
            box-shadow: 0 5px 0 #993014, 0 12px 24px rgba(214, 73, 40, 0.3) !important;
            transition: transform 0.14s ease !important;
        }
        .ll-ac-launch-btn:hover { transform: translateY(-2px); }
        .ll-ac-launch-btn:active { transform: translateY(2px); }
        .ac-lobby-grid {
            display: grid;
            grid-template-columns: 168px 1fr;
            gap: 16px;
            align-items: center;
            text-align: left;
            margin: 12px 0 16px;
        }
        .ac-qr-box {
            background: #fff;
            border: 2px solid #f5bfd6;
            border-radius: 18px;
            padding: 10px;
            text-align: center;
            box-shadow: 0 4px 0 #e5a3bf;
        }
        .ac-qr-box img { width: 140px; height: 140px; display: block; margin: 0 auto 4px; border-radius: 10px; }
        .ac-code-big {
            font-family: 'Fredoka', sans-serif;
            font-size: 2rem;
            font-weight: 700;
            letter-spacing: 0.24em;
            color: #b81256;
            background: #fff1f7;
            border: 2px dashed #e86ca0;
            border-radius: 16px;
            padding: 10px 14px;
            text-align: center;
            margin-bottom: 10px;
        }
        .ac-slots-row { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
        .ac-slot-card {
            padding: 9px 10px;
            border-radius: 13px;
            border: 2px solid #f4bfd6;
            background: #fff;
            font-size: 0.76rem;
            font-weight: 700;
            color: #8a1647;
        }
        .ac-slot-card.connected { border-color: #7ee2b8; background: #ecfff5; color: #0f764b; }
        .ac-floating-pill {
            position: fixed;
            top: 10px;
            left: 50%;
            transform: translateX(-50%);
            z-index: 12000;
            display: none;
            align-items: center;
            gap: 10px;
            padding: 5px 14px;
            border-radius: 999px;
            background: linear-gradient(180deg, #fff6df, #ffe9b3);
            border: 2px solid #f5c97a;
            color: #6b3800;
            font-family: 'Fredoka', sans-serif;
            font-size: 0.76rem;
            font-weight: 700;
            box-shadow: 0 4px 14px rgba(107, 56, 0, 0.18);
            white-space: nowrap;
        }
        .ac-floating-pill.active { display: inline-flex; }
        .ac-exit-btn {
            border: 0;
            border-radius: 999px;
            padding: 3px 10px;
            background: #e82575;
            color: #fff;
            font-family: 'Fredoka', sans-serif;
            font-size: 0.72rem;
            font-weight: 700;
            cursor: pointer;
            pointer-events: auto !important;
        }
        body.ll-airconsole-watch-only * {
            pointer-events: none !important;
        }
        body.ll-airconsole-watch-only #llAcLivePill,
        body.ll-airconsole-watch-only #llAcLivePill *,
        body.ll-airconsole-watch-only #llAirConsoleModal,
        body.ll-airconsole-watch-only #llAirConsoleModal * {
            pointer-events: auto !important;
        }
        @media (max-width: 600px) {
            .ac-lobby-grid { grid-template-columns: 1fr; text-align: center; }
        }
    `;
    document.head.appendChild(style);
}

export function mountAirConsoleHost({
    game,
    title = "LovaLove Game",
    buttonContainerSelector,
    getState,
    onStart,
    onAction,
    onSave,
    onReset,
    pollMs = 450
}) {
    injectHostStyles();

    // Create unified AirConsole Lobby Modal
    const modal = document.createElement("div");
    modal.id = "llAirConsoleModal";
    modal.className = "ll-profile-guide-overlay";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("aria-hidden", "true");
    modal.innerHTML = `
        <div class="ll-profile-guide-card ll-couple-card" style="width:min(600px,calc(100vw - 28px));">
            <div class="ll-pg-kicker"><i class="fa-solid fa-mobile-screen-button"></i> CONSOLE MODE · ${title.toUpperCase()}</div>
            <h2>Sambungkan HP sebagai Controller</h2>
            <p class="ll-pg-sub">Scan QR Code atau buka di HP masing-masing lalu masukkan kode di bawah.</p>
            <div class="ac-lobby-grid">
                <div class="ac-qr-box">
                    <img id="llAcQrImg" alt="QR Code Controller HP">
                    <small style="font-size:0.7rem;font-weight:700;color:#8a1647;">Scan dari HP</small>
                </div>
                <div>
                    <div class="ac-code-big" id="llAcCode">------</div>
                    <div class="ac-slots-row">
                        <div class="ac-slot-card" id="llAcP1Slot">
                            <div><i class="fa-solid fa-xmark"></i> Player 1</div>
                            <small id="llAcP1Text">Menunggu HP...</small>
                        </div>
                        <div class="ac-slot-card" id="llAcP2Slot">
                            <div><i class="fa-solid fa-heart"></i> Player 2</div>
                            <small id="llAcP2Text">Menunggu HP...</small>
                        </div>
                    </div>
                </div>
            </div>
            <p id="llAcNote" style="font-size:0.75rem;font-weight:600;color:#7d3a5a;margin:0 0 14px;"></p>
            <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">
                <a id="llAcOpenPadBtn" href="/console/" target="_blank" rel="noopener" class="ll-couple-btn-primary" style="text-decoration:none;display:inline-flex;align-items:center;gap:6px;"><i class="fa-solid fa-download"></i> Buka / Unduh App Controller</a>
                <button type="button" id="llAcCopyBtn" class="ll-couple-btn-secondary"><i class="fa-regular fa-copy"></i> Salin Link Controller</button>
                <button type="button" id="llAcCloseBtn" class="ll-pg-close" style="padding:10px 20px;font-size:0.84rem;"><i class="fa-solid fa-arrow-left"></i> Kembali</button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);

    // Floating status pill during live AirConsole play
    const pill = document.createElement("div");
    pill.id = "llAcLivePill";
    pill.className = "ac-floating-pill";
    pill.innerHTML = `<i class="fa-solid fa-tv"></i><span>CONSOLE MODE · <b id="llAcPillCode">------</b></span><span id="llAcPillP1">P1</span><span id="llAcPillP2">P2</span><button type="button" id="llAcFsBtn" class="ac-exit-btn" style="background:#2485f5;" title="Layar Penuh"><i class="fa-solid fa-expand"></i></button><button type="button" id="llAcExitBtn" class="ac-exit-btn">Keluar</button>`;
    document.body.appendChild(pill);

    function enterHostFullscreen() {
        try {
            if (!document.fullscreenElement && !document.webkitFullscreenElement) {
                const el = document.documentElement;
                const req = el.requestFullscreen || el.webkitRequestFullscreen;
                if (req) Promise.resolve(req.call(el)).catch(() => {});
            }
        } catch (_) {}
    }
    pill.querySelector("#llAcFsBtn")?.addEventListener("click", enterHostFullscreen);

    let host = null;
    let active = false;
    let started = false;
    let hostSlot = "";
    let lastHash = "";
    let syncInterval = null;

    function exitAirConsole() {
        setAirConsoleSessionActive(false);
        document.body.classList.remove("ll-airconsole-watch-only");
        modal.classList.remove("active");
        modal.setAttribute("aria-hidden", "true");
        pill.classList.remove("active");
        active = false;
        started = false;
        if (syncInterval) { clearInterval(syncInterval); syncInterval = null; }
        if (host) { host.destroy(); host = null; }
    }
    pill.querySelector("#llAcExitBtn").addEventListener("click", exitAirConsole);

    function buildStatePayload() {
        const custom = typeof getState === "function" ? (getState() || {}) : {};
        return {
            layout: "pad",
            game,
            title,
            ...custom
        };
    }

    function pushStateNow(force = false) {
        if (!host || !active) return;
        const payload = buildStatePayload();
        const hash = JSON.stringify(payload);
        if (!force && hash === lastHash) return;
        lastHash = hash;
        host.publishState(payload, started ? "playing" : "lobby");
    }

    function updatePlayers(players = {}, room = null) {
        const p1 = players.p1 || {};
        const p2 = players.p2 || {};
        if (!hostSlot) {
            if (room?.hostSlot === "p1" || room?.hostSlot === "p2") hostSlot = room.hostSlot;
            else if (p1.connected && !p2.connected) hostSlot = "p1";
            else if (p2.connected && !p1.connected) hostSlot = "p2";
            else if (p1.joinedAt && p2.joinedAt) hostSlot = p1.joinedAt <= p2.joinedAt ? "p1" : "p2";
        }

        modal.querySelector("#llAcP1Slot").classList.toggle("connected", Boolean(p1.connected));
        modal.querySelector("#llAcP2Slot").classList.toggle("connected", Boolean(p2.connected));
        modal.querySelector("#llAcP1Text").textContent = p1.connected ? `${p1.name || "Player 1"} · Masuk ✓` : "Menunggu HP...";
        modal.querySelector("#llAcP2Text").textContent = p2.connected ? `${p2.name || "Player 2"} · Masuk ✓` : "Menunggu HP...";
        pill.querySelector("#llAcPillP1").textContent = `P1: ${p1.connected ? (p1.name || "P1") + " ✓" : "-"}`;
        pill.querySelector("#llAcPillP2").textContent = `P2: ${p2.connected ? (p2.name || "P2") + " ✓" : "-"}`;

        if (p1.connected && p2.connected && active && !started) {
            started = true;
            setAirConsoleSessionActive(true);
            document.body.classList.add("ll-airconsole-watch-only");
            enterHostFullscreen();
            modal.classList.remove("active");
            modal.setAttribute("aria-hidden", "true");
            pill.classList.add("active");
            if (typeof onStart === "function") onStart({ p1, p2, hostSlot });
            setTimeout(() => pushStateNow(true), 120);
        }
    }

    function handleCommand(cmd, room) {
        if (!cmd || !cmd.type) return;
        const from = cmd.from === "p2" ? "p2" : "p1";
        const resolvedHost = hostSlot || room?.hostSlot || "p1";
        const isHost = from === resolvedHost;

        if (cmd.type === "start") {
            const p1 = room?.players?.p1 || {};
            const p2 = room?.players?.p2 || {};
            if (!isHost || !p1.connected || !p2.connected) return;
            if (!started) {
                started = true;
                setAirConsoleSessionActive(true);
                document.body.classList.add("ll-airconsole-watch-only");
                enterHostFullscreen();
                modal.classList.remove("active");
                modal.setAttribute("aria-hidden", "true");
                pill.classList.add("active");
                if (typeof onStart === "function") onStart({ p1, p2, hostSlot: resolvedHost });
            }
            setTimeout(() => pushStateNow(true), 120);
            return;
        }
        if (cmd.type === "save") {
            if (typeof onSave === "function") onSave();
            else if (window.LovaGameStorage?.save) window.LovaGameStorage.save();
            return;
        }
        if (cmd.type === "reset") {
            if (!isHost) return;
            if (typeof onReset === "function") onReset();
            setTimeout(() => pushStateNow(true), 150);
            return;
        }
        if (cmd.type === "home") {
            if (!isHost) return;
            setAirConsoleSessionActive(true);
            window.location.href = "index.html?airconsole=1";
            return;
        }
        if (cmd.type === "open_game") {
            if (!isHost) return;
            const target = String(cmd.payload?.url || "").trim();
            if (target && /^[a-z0-9_-]+\.html$/i.test(target)) {
                setAirConsoleSessionActive(true);
                window.location.href = `${target}?airconsole=1`;
            }
            return;
        }
        if (cmd.type === "action") {
            if (cmd.payload?.hostOnly && !isHost) return;
            if (typeof onAction === "function") {
                onAction(cmd.payload?.id, { from, isHost, payload: cmd.payload });
            }
            setTimeout(() => pushStateNow(true), 120);
        }
    }

    async function openAirConsole(autoResume = false) {
        if (!autoResume) {
            modal.classList.add("active");
            modal.setAttribute("aria-hidden", "false");
            modal.querySelector("#llAcCode").textContent = "......";
            modal.querySelector("#llAcNote").textContent = "Menyiapkan room Console Mode...";
        }

        if (host) host.destroy();
        if (syncInterval) clearInterval(syncInterval);
        active = true;
        started = autoResume;
        hostSlot = "";
        lastHash = "";
        setAirConsoleSessionActive(true);

        if (autoResume) {
            document.body.classList.add("ll-airconsole-watch-only");
            pill.classList.add("active");
            if (typeof onStart === "function") onStart({ p1: {}, p2: {}, hostSlot: "p1" });
        }

        host = await createAirConsoleHost({
            game,
            preservePlayers: autoResume,
            initialState: buildStatePayload(),
            onPlayersChange: updatePlayers,
            onCommand: handleCommand,
            onModeChange: () => {
                modal.querySelector("#llAcNote").textContent = "";
            }
        });

        modal.querySelector("#llAcCode").textContent = host.code;
        pill.querySelector("#llAcPillCode").textContent = host.code;
        modal.querySelector("#llAcQrImg").src = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(host.controllerUrl)}`;
        const openPadBtn = modal.querySelector("#llAcOpenPadBtn");
        if (openPadBtn) openPadBtn.href = host.controllerUrl;

        if (autoResume) {
            setTimeout(() => pushStateNow(true), 180);
        }
        syncInterval = setInterval(() => pushStateNow(false), pollMs);
    }

    modal.querySelector("#llAcCopyBtn").addEventListener("click", async () => {
        if (!host) return;
        try { await navigator.clipboard.writeText(host.controllerUrl); } catch (_) {}
        const btn = modal.querySelector("#llAcCopyBtn");
        btn.innerHTML = '<i class="fa-solid fa-check"></i> Link Tersalin!';
        setTimeout(() => { btn.innerHTML = '<i class="fa-regular fa-copy"></i> Salin Link'; }, 1500);
    });

    modal.querySelector("#llAcCloseBtn").addEventListener("click", exitAirConsole);

    // Mount launch button into target container + auto-resume if launched via AirConsole
    function attachButton() {
        const container =
            (buttonContainerSelector && document.querySelector(buttonContainerSelector)) ||
            document.querySelector(".room-actions, .mode-actions, .ll-intro-actions, .opening-actions, .splash-actions");
        if (container && !container.querySelector(".ll-ac-launch-btn")) {
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "ll-ac-launch-btn";
            btn.innerHTML = '<i class="fa-solid fa-mobile-screen-button"></i> CONSOLE MODE (TV + HP)';
            btn.addEventListener("click", () => { enterHostFullscreen(); openAirConsole(false); });
            container.appendChild(btn);
        }
        if (isAirConsoleSessionActive()) {
            openAirConsole(true);
        }
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", attachButton);
    } else {
        attachButton();
    }

    return {
        open: openAirConsole,
        sync: () => pushStateNow(true),
        isActive: () => active
    };
}
