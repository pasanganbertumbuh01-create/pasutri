/* ============================================================================
   LOVALOVE COZY ARCADE — BGM MUSIC PLAYER + VISUAL FX + WEB AUDIO SFX
   - Plays asset/music/Ready_for_the_Punchline.mp3 on loop across Lobby & all 13 games
   - Seamless playback resume across page transitions (sessionStorage)
   - Floating 3D Gold Music Orb on every page (or syncs with [data-ll-sfx-btn])
   - Floating pastel hearts & sparkles + tactile click sparkle bursts + cozy SFX
   100% non-invasive — zero impact on gameplay, settings, or game state.
============================================================================ */
(function () {
  if (window.__lovaloveFxInit) return;
  window.__lovaloveFxInit = true;

  /* ---------- STATE ---------- */
  let sfxCtx = null;
  let audioEnabled = localStorage.getItem('lovalove_sfx') !== 'off';

  /* ---------- BACKGROUND MUSIC ---------- */
  const isControllerPage = /(?:^|\/)(?:controller\.html|console(?:\/(?:index\.html)?)?)$/i.test(window.location.pathname || '');
  const isBookPage =
    (document.body && document.body.dataset && document.body.dataset.llGame === 'book') ||
    /(?:^|\/)book\.html$/i.test(window.location.pathname || '');
  const bgmSrc = isBookPage ? '/asset/music/song_book.mp3' : '/asset/music/Ready_for_the_Punchline.mp3';
  const bgmStorageKey = isBookPage ? 'lovalove_bgm_time_book' : 'lovalove_bgm_time';
  const bgm = new Audio(bgmSrc);
  bgm.loop = true;
  bgm.volume = 0.34;
  bgm.preload = isControllerPage ? 'none' : 'auto';

  let bgmStarted = false;

  function restoreBgmTime() {
    if (isControllerPage) return;
    try {
      const saved = parseFloat(sessionStorage.getItem(bgmStorageKey) || '0');
      if (saved > 0 && isFinite(saved)) {
        bgm.currentTime = saved;
      }
    } catch (_) {}
  }

  function saveBgmTime() {
    if (isControllerPage) return;
    try {
      if (!bgm.paused && isFinite(bgm.currentTime)) {
        sessionStorage.setItem(bgmStorageKey, String(bgm.currentTime));
      }
    } catch (_) {}
  }

  bgm.addEventListener('loadedmetadata', restoreBgmTime, { once: true });
  window.addEventListener('beforeunload', saveBgmTime);
  setInterval(saveBgmTime, 1500);

  function stopBgmCompletely() {
    saveBgmTime();
    bgm.pause();
    bgm.muted = true;
    bgmStarted = false;
    if (sfxCtx && sfxCtx.state === 'running') {
      try { sfxCtx.suspend(); } catch (_) {}
    }
  }

  function tryStartBgm() {
    if (isControllerPage || !audioEnabled || document.hidden) return;
    bgm.muted = false;
    if (!bgm.paused) { bgmStarted = true; return; }
    const p = bgm.play();
    if (p && typeof p.then === 'function') {
      p.then(function () {
        if (!audioEnabled || document.hidden) {
          bgm.pause();
          bgmStarted = false;
          return;
        }
        bgmStarted = true;
        syncAllButtons();
      }).catch(function () {});
    }
  }

  // Pause BGM when tab is hidden/minimized; resume only if audio is enabled
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) {
      saveBgmTime();
      bgm.pause();
    } else if (audioEnabled && !isControllerPage) {
      tryStartBgm();
    }
  });

  // Sync mute/unmute across all open tabs immediately
  window.addEventListener('storage', function (ev) {
    if (ev.key !== 'lovalove_sfx') return;
    audioEnabled = ev.newValue !== 'off';
    if (audioEnabled) {
      if (sfxCtx && sfxCtx.state === 'suspended') {
        try { sfxCtx.resume(); } catch (_) {}
      }
      tryStartBgm();
    } else {
      stopBgmCompletely();
    }
    syncAllButtons();
  });

  /* ---------- WEB AUDIO COZY SFX ENGINE ---------- */
  function getCtx() {
    if (!audioEnabled) return null;
    try {
      if (!sfxCtx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        sfxCtx = new AC();
      }
      if (sfxCtx.state === 'suspended') sfxCtx.resume();
      return sfxCtx;
    } catch (_) { return null; }
  }

  function playTone(freq, duration, type, volume, endFreq) {
    const ctx = getCtx();
    if (!ctx) return;
    const trigger = function () {
      try {
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type || 'sine';
        osc.frequency.setValueAtTime(freq, now);
        if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, now + duration);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(volume || 0.085, now + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + duration + 0.02);
      } catch (_) {}
    };
    if (ctx.state === 'suspended') {
      ctx.resume().then(trigger).catch(function () {});
    } else {
      trigger();
    }
  }

  function syncAudioBtn(btn) {
    if (!btn) return;
    btn.setAttribute('aria-pressed', audioEnabled ? 'true' : 'false');
    btn.classList.toggle('is-muted', !audioEnabled);
    if (btn.classList.contains('ll-hud-orb') || btn.classList.contains('ll-music-fab')) {
      btn.innerHTML = audioEnabled
        ? '<i class="fa-solid fa-music"></i>'
        : '<i class="fa-solid fa-volume-xmark"></i>';
      btn.title = audioEnabled ? 'Matikan Musik & Suara' : 'Nyalakan Musik & Suara';
    } else {
      btn.innerHTML = audioEnabled
        ? '<i class="fa-solid fa-music"></i><span>Musik</span>'
        : '<i class="fa-solid fa-volume-xmark"></i><span>Senyap</span>';
    }
  }

  function syncAllButtons() {
    document.querySelectorAll('[data-ll-sfx-btn]').forEach(syncAudioBtn);
  }

  const sfx = {
    pop: function () {
      playTone(520, 0.085, 'sine', 0.115, 790);
      setTimeout(function () { playTone(1040, 0.055, 'triangle', 0.05, 1180); }, 22);
    },
    settings: function () {
      playTone(460, 0.07, 'triangle', 0.11, 680);
      setTimeout(function () { playTone(720, 0.09, 'sine', 0.095, 920); }, 45);
    },
    info: function () {
      playTone(620, 0.08, 'sine', 0.11, 880);
      setTimeout(function () { playTone(987.77, 0.12, 'sine', 0.09); }, 55);
    },
    softTap: function () {
      playTone(640, 0.06, 'triangle', 0.095, 840);
    },
    close: function () {
      playTone(500, 0.085, 'sine', 0.085, 340);
    },
    shuffle: function () {
      [440, 587.33, 783.99].forEach(function (f, idx) {
        setTimeout(function () { playTone(f, 0.075, 'triangle', 0.08, f * 1.06); }, idx * 42);
      });
    },
    pageFlip: function () {
      playTone(390, 0.075, 'sine', 0.075, 620);
      setTimeout(function () { playTone(660, 0.06, 'triangle', 0.045, 760); }, 35);
    },
    step: function () {
      playTone(440, 0.085, 'triangle', 0.095, 640);
    },
    dice: function () {
      [0, 65, 130, 195, 270].forEach(function (delay, idx) {
        setTimeout(function () {
          playTone(280 + idx * 55 + Math.random() * 40, 0.06, 'triangle', 0.085, 190);
        }, delay);
      });
    },
    chime: function () {
      playTone(587.33, 0.13, 'sine', 0.095);
      setTimeout(function () { playTone(880, 0.2, 'sine', 0.095); }, 82);
    },
    isEnabled: function () { return audioEnabled; },
    toggle: function () {
      audioEnabled = !audioEnabled;
      localStorage.setItem('lovalove_sfx', audioEnabled ? 'on' : 'off');
      if (audioEnabled) {
        if (sfxCtx && sfxCtx.state === 'suspended') {
          try { sfxCtx.resume(); } catch (_) {}
        }
        tryStartBgm();
        sfx.chime();
      } else {
        stopBgmCompletely();
      }
      syncAllButtons();
      return audioEnabled;
    },
    bgm: bgm
  };

  window.LovaLoveSFX = sfx;

  /* ---------- AMBIENT FLOATING HEARTS + FLOATING MUSIC FAB ---------- */
  const style = document.createElement('style');
  style.textContent = `
    .ll-fx-stage {
      position: fixed;
      inset: 0;
      overflow: hidden;
      pointer-events: none;
      z-index: 0;
    }
    .ll-fx-heart {
      position: absolute;
      bottom: -40px;
      user-select: none;
      pointer-events: none;
      opacity: 0;
      will-change: transform, opacity;
      animation: llRise linear infinite;
      filter: drop-shadow(0 4px 8px rgba(240, 47, 126, 0.25));
    }
    @keyframes llRise {
      0%   { transform: translateY(0) translateX(0) scale(0.75) rotate(0deg); opacity: 0; }
      15%  { opacity: var(--ll-op, 0.55); }
      80%  { opacity: var(--ll-op, 0.45); }
      100% { transform: translateY(-112vh) translateX(var(--ll-drift, 28px)) scale(1.15) rotate(var(--ll-rot, 25deg)); opacity: 0; }
    }
    .ll-fx-burst {
      position: fixed;
      pointer-events: none;
      z-index: 99999;
      font-size: 14px;
      line-height: 1;
      user-select: none;
      will-change: transform, opacity;
      animation: llBurst 650ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
    }
    @keyframes llBurst {
      0%   { transform: translate(-50%, -50%) scale(0.4); opacity: 1; }
      100% { transform: translate(calc(-50% + var(--bx)), calc(-50% + var(--by))) scale(1.15) rotate(var(--br)); opacity: 0; }
    }
    .ll-music-fab {
      position: fixed;
      right: 18px;
      bottom: 18px;
      z-index: 9990;
      width: 50px;
      height: 50px;
      border-radius: 50%;
      border: 3px solid #ffffff;
      background: linear-gradient(180deg, #ffe066 0%, #f59e0b 65%, #d97706 100%);
      color: #ffffff;
      font-size: 1.05rem;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      box-shadow: 0 5px 0 #9a4f04, 0 12px 26px rgba(217, 119, 6, 0.4);
      transition: transform 0.2s cubic-bezier(0.34, 1.56, 0.64, 1), filter 0.2s ease;
    }
    .ll-music-fab:hover {
      transform: translateY(-3px) scale(1.07);
    }
    .ll-music-fab.is-muted {
      background: linear-gradient(180deg, #b8aeb8 0%, #7d7480 100%);
      box-shadow: 0 5px 0 #4d4650, 0 10px 20px rgba(0, 0, 0, 0.25);
    }
    @media (prefers-reduced-motion: reduce) {
      .ll-fx-stage, .ll-fx-burst { display: none !important; }
    }
  `;
  document.head.appendChild(style);

  function mountAmbient() {
    if (!document.body || document.querySelector('.ll-fx-stage')) return;
    const stage = document.createElement('div');
    stage.className = 'll-fx-stage';
    stage.setAttribute('aria-hidden', 'true');

    const svgShapes = [
      '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>',
      '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor"><path d="M12 2l2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8z"/></svg>',
      '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor"><path d="M12 3l1.9 5.7L20 10.6l-6.1 1.9L12 18.2l-1.9-5.7L4 10.6l6.1-1.9z"/></svg>'
    ];
    const colors = ['#ff6da8', '#ffffff', '#ff9ec7', '#ffd166', '#f43b84', '#ffc2dc'];
    const count = 16;

    for (let i = 0; i < count; i++) {
      const el = document.createElement('span');
      el.className = 'll-fx-heart';
      el.innerHTML = svgShapes[i % svgShapes.length];
      el.style.left = (4 + (i * 6.1) % 92) + 'vw';
      el.style.fontSize = (13 + (i % 4) * 5) + 'px';
      el.style.color = colors[i % colors.length];
      el.style.setProperty('--ll-op', (0.28 + (i % 3) * 0.14).toFixed(2));
      el.style.setProperty('--ll-drift', ((i % 2 === 0 ? 1 : -1) * (18 + (i % 4) * 12)) + 'px');
      el.style.setProperty('--ll-rot', ((i % 2 === 0 ? 1 : -1) * (15 + (i % 3) * 14)) + 'deg');
      el.style.animationDuration = (11 + (i % 6) * 2.5) + 's';
      el.style.animationDelay = (-1 * ((i * 1.9) % 14)).toFixed(1) + 's';
      stage.appendChild(el);
    }

    document.body.prepend(stage);

    // Inject global Mandatory Landscape Rotate Guard on every page (if not already present)
    if (!document.querySelector('.ll-rotate-guard') && !document.getElementById('rotateOverlay')) {
      const guard = document.createElement('div');
      guard.className = 'll-rotate-guard';
      guard.setAttribute('aria-live', 'polite');
      guard.innerHTML =
        '<div class="ll-rotate-card">' +
          '<div class="ll-rotate-phone" aria-hidden="true"><i class="fa-solid fa-mobile-screen-button"></i></div>' +
          '<div class="ll-rotate-kicker">MODE LANDSCAPE</div>' +
          '<h2>Putar Layar HP-mu!</h2>' +
          '<p>Ubah posisi HP menjadi mendatar (landscape) agar seluruh tampilan <b>LovaLove Games</b> luas, rapi, dan sama seperti versi Desktop.</p>' +
          '<button type="button" class="ll-rotate-btn"><i class="fa-solid fa-expand"></i> Aktifkan Fullscreen Landscape</button>' +
        '</div>';
      const fsBtn = guard.querySelector('.ll-rotate-btn');
      if (fsBtn) {
        fsBtn.addEventListener('click', function () {
          try {
            if (document.documentElement.requestFullscreen) {
              document.documentElement.requestFullscreen().catch(function () {});
            }
            if (screen.orientation && screen.orientation.lock) {
              screen.orientation.lock('landscape').catch(function () {});
            }
          } catch (_) {}
        });
      }
      document.body.prepend(guard);
    }

    // Mount unified LovePolly-style Corner HUD (⚙️ Pengaturan + 🎵 Musik) + Settings Popup on all games (except monopoli which has its own)
    const gameId = document.body.getAttribute('data-ll-game');
    if (gameId && gameId !== 'monopoli' && !document.querySelector('.ll-global-hud')) {
      const howBtn = document.querySelector('#helpBtn, #openingHowBtn, #openingRulesBtn, #openingHowToBtn, #coverRulesBtn, #rulesButton, #howToPlay, #howToBtn');
      const saveBtn = document.querySelector('#saveProgressBtn, #saveGameBtn, #saveBtn');
      const resetBtn = document.querySelector('#resetProgressBtn, #resetGameBtn, #resetBtn');
      const wordListEl = gameId === 'labirin' ? document.querySelector('.word-list-container') : null;
      const boardCtrlEl = gameId === 'labirin' ? document.querySelector('.board-controls') : null;
      const changePhotoBtn = gameId === 'puzzle' ? document.querySelector('.btn-change-photo') : null;
      const angkaNewGameBtn = gameId === 'angka' ? document.querySelector('#newGameButton') : null;
      const angkaShuffleBtn = gameId === 'angka' ? document.querySelector('#shuffleButton') : null;

      // Wrap Cari Kata's live word list in a modal backdrop so clicking 💡 opens it cleanly
      let wordModal = null;
      if (wordListEl) {
        wordModal = document.createElement('div');
        wordModal.className = 'll-global-settings-overlay ll-wordlist-modal';
        wordModal.id = 'llWordListModal';
        const card = document.createElement('div');
        card.className = 'll-global-settings-box ll-wordlist-box';
        card.innerHTML =
          '<div class="dice-modal-kicker">PETUNJUK KATA</div>' +
          '<h3><i class="fa-solid fa-lightbulb"></i> Daftar Kata Romantis</h3>' +
          '<div class="ll-wordlist-slot"></div>' +
          '<button type="button" class="mini-action ll-settings-close" data-ll-close-words>Tutup</button>';
        card.querySelector('.ll-wordlist-slot').appendChild(wordListEl);
        wordModal.appendChild(card);
        document.body.appendChild(wordModal);
        wordModal.addEventListener('click', function (ev) {
          if (ev.target === wordModal) wordModal.classList.remove('active');
        });
        card.querySelector('[data-ll-close-words]').addEventListener('click', function () {
          wordModal.classList.remove('active');
        });
      }

      // Wrap Cari Kata's live board category selector (../5) in a modal opened by the ❤️ orb under 🎵
      let catModal = null;
      if (boardCtrlEl) {
        catModal = document.createElement('div');
        catModal.className = 'll-global-settings-overlay ll-cat-modal';
        catModal.id = 'llCategoryModal';
        const catCard = document.createElement('div');
        catCard.className = 'll-global-settings-box ll-cat-box';
        catCard.innerHTML =
          '<div class="dice-modal-kicker">KATEGORI PAPAN</div>' +
          '<h3><i class="fa-solid fa-heart"></i> Pilih Kategori Kata</h3>' +
          '<div class="ll-cat-active-pill" id="llCatActivePill">Sedang dibuka: <b id="llCatActiveName">-</b></div>' +
          '<div class="ll-cat-slot"></div>' +
          '<button type="button" class="mini-action ll-settings-close" data-ll-close-cat>Tutup</button>';
        catCard.querySelector('.ll-cat-slot').appendChild(boardCtrlEl);
        catModal.appendChild(catCard);
        document.body.appendChild(catModal);

        const syncCatLabel = function () {
          const bl = document.getElementById('boardLabel');
          const out = document.getElementById('llCatActiveName');
          if (bl && out) out.textContent = bl.textContent.trim();
        };
        syncCatLabel();
        const blEl = document.getElementById('boardLabel');
        if (blEl && window.MutationObserver) {
          new MutationObserver(syncCatLabel).observe(blEl, { childList: true, characterData: true, subtree: true });
        }
        catModal.__syncCatLabel = syncCatLabel;

        catModal.addEventListener('click', function (ev) {
          if (ev.target === catModal) catModal.classList.remove('active');
        });
        catCard.querySelector('[data-ll-close-cat]').addEventListener('click', function () {
          catModal.classList.remove('active');
        });
      }

      // Tic-Tac-Toe Board Level Selector Modal (3x3, 5x5, 7x7) opened by orb below 🎵
      let tictacLevelModal = null;
      if (gameId === 'tictac') {
        tictacLevelModal = document.createElement('div');
        tictacLevelModal.className = 'll-global-settings-overlay ll-tictac-level-modal';
        tictacLevelModal.id = 'llTicTacLevelModal';
        const lvCard = document.createElement('div');
        lvCard.className = 'll-global-settings-box ll-tictac-level-box';
        lvCard.innerHTML =
          '<div class="dice-modal-kicker">LEVEL PAPAN</div>' +
          '<h3><i class="fa-solid fa-table-cells"></i> Pilih Ukuran Papan</h3>' +
          '<div class="ll-level-grid">' +
            '<button type="button" class="ll-set-btn ll-set-green" data-ll-tt-size="3"><i class="fa-solid fa-border-all"></i><span>3 × 3</span><small>Cepat</small></button>' +
            '<button type="button" class="ll-set-btn ll-set-gold" data-ll-tt-size="5"><i class="fa-solid fa-table-cells"></i><span>5 × 5</span><small>Seru</small></button>' +
            '<button type="button" class="ll-set-btn ll-set-pink" data-ll-tt-size="7"><i class="fa-solid fa-grip"></i><span>7 × 7</span><small>Master</small></button>' +
            '<button type="button" class="ll-set-btn ll-set-blue" data-ll-tt-size="9"><i class="fa-solid fa-chess-board"></i><span>9 × 9</span><small>Ekstrem</small></button>' +
          '</div>' +
          '<button type="button" class="mini-action ll-settings-close" data-ll-close-lv>Tutup</button>';
        tictacLevelModal.appendChild(lvCard);
        document.body.appendChild(tictacLevelModal);

        const syncActiveLevel = function () {
          const cur = typeof window.getTicTacBoardSize === 'function' ? window.getTicTacBoardSize() : 7;
          lvCard.querySelectorAll('[data-ll-tt-size]').forEach(function (b) {
            b.classList.toggle('is-active-level', Number(b.getAttribute('data-ll-tt-size')) === cur);
          });
        };
        tictacLevelModal.__syncActiveLevel = syncActiveLevel;

        lvCard.querySelectorAll('[data-ll-tt-size]').forEach(function (b) {
          b.addEventListener('click', function () {
            const sz = Number(b.getAttribute('data-ll-tt-size'));
            if (typeof window.setTicTacBoardSize === 'function') window.setTicTacBoardSize(sz);
            syncActiveLevel();
            tictacLevelModal.classList.remove('active');
          });
        });
        tictacLevelModal.addEventListener('click', function (ev) {
          if (ev.target === tictacLevelModal) tictacLevelModal.classList.remove('active');
        });
        lvCard.querySelector('[data-ll-close-lv]').addEventListener('click', function () {
          tictacLevelModal.classList.remove('active');
        });
      }

      const hud = document.createElement('header');
      hud.className = 'll-game-hud ll-hud-vertical ll-global-hud';
      hud.setAttribute('aria-label', 'Navigasi Game');
      hud.innerHTML =
        '<button type="button" class="ll-hud-orb ll-orb-blue" id="llGlobalSettingsBtn" title="Pengaturan" aria-label="Pengaturan"><i class="fa-solid fa-gear"></i></button>' +
        (gameId !== 'book' ? '<button type="button" class="ll-hud-orb ll-orb-gold" data-ll-sfx-btn aria-pressed="true" title="Musik"><i class="fa-solid fa-music"></i></button>' : '') +
        (catModal ? '<button type="button" class="ll-hud-orb ll-orb-pink" id="llCategoryOrbBtn" title="Kategori Cari Kata (../5)" aria-label="Kategori Cari Kata"><i class="fa-solid fa-heart"></i></button>' : '') +
        (changePhotoBtn ? '<button type="button" class="ll-hud-orb ll-orb-pink" id="llChangePhotoOrbBtn" title="Ubah Foto Puzzle" aria-label="Ubah Foto Puzzle"><i class="fa-solid fa-images"></i></button>' : '') +
        (tictacLevelModal ? '<button type="button" class="ll-hud-orb ll-orb-pink" id="llTicTacLevelOrbBtn" title="Pilih Level Papan (3x3 / 5x5 / 7x7)" aria-label="Pilih Level Papan"><i class="fa-solid fa-table-cells"></i></button>' : '') +
        (angkaNewGameBtn ? '<button type="button" class="ll-hud-orb ll-orb-pink" id="llAngkaNewGameOrbBtn" title="Game Baru" aria-label="Game Baru"><i class="fa-solid fa-gamepad"></i></button>' : '') +
        (angkaShuffleBtn ? '<button type="button" class="ll-hud-orb ll-orb-gold" id="llAngkaShuffleOrbBtn" title="Acak Posisi Angka" aria-label="Acak Posisi Angka"><i class="fa-solid fa-shuffle"></i></button>' : '') +
        (gameId === 'gambar' ? '<button type="button" class="ll-hud-orb ll-orb-pink" id="llGambarShuffleOrbBtn" title="Acak Gambar" aria-label="Acak Gambar"><i class="fa-solid fa-shuffle"></i></button>' : '') +
        (gameId === 'book' ? '<button type="button" class="ll-hud-orb ll-orb-pink ll-book-reader-orb" id="llBookCloseReaderOrbBtn" title="Tutup Book" aria-label="Tutup Book"><i class="fa-solid fa-arrow-left"></i></button>' : '') +
        (gameId === 'book' ? '<button type="button" class="ll-hud-orb ll-orb-gold ll-book-reader-orb" id="llBookPdfOrbBtn" title="Unduh PDF" aria-label="Unduh PDF"><i class="fa-solid fa-file-pdf"></i></button>' : '') +
        (gameId === 'book' ? '<button type="button" class="ll-hud-orb ll-orb-green ll-book-reader-orb" id="llBookWaOrbBtn" title="Bagikan ke WhatsApp" aria-label="Bagikan ke WhatsApp"><i class="fa-brands fa-whatsapp"></i></button>' : '');
      document.body.appendChild(hud);

      if (gameId === 'book') {
        const cOrb = hud.querySelector('#llBookCloseReaderOrbBtn');
        const pOrb = hud.querySelector('#llBookPdfOrbBtn');
        const wOrb = hud.querySelector('#llBookWaOrbBtn');
        if (cOrb) cOrb.addEventListener('click', function () { if (typeof window.closeReader === 'function') window.closeReader(); });
        if (pOrb) pOrb.addEventListener('click', function () { if (typeof window.downloadPDF === 'function') window.downloadPDF(); });
        if (wOrb) wOrb.addEventListener('click', function () { if (typeof window.shareWhatsApp === 'function') window.shareWhatsApp(); });
      }

      if (angkaNewGameBtn) {
        const ngOrb = hud.querySelector('#llAngkaNewGameOrbBtn');
        if (ngOrb) {
          ngOrb.addEventListener('click', function () {
            angkaNewGameBtn.click();
          });
        }
      }

      if (gameId === 'gambar') {
        const gShOrb = hud.querySelector('#llGambarShuffleOrbBtn');
        if (gShOrb) {
          gShOrb.addEventListener('click', function () {
            if (typeof window.shuffleDrawingImage === 'function') {
              window.shuffleDrawingImage();
            }
          });
        }
      }

      if (angkaShuffleBtn) {
        const shOrb = hud.querySelector('#llAngkaShuffleOrbBtn');
        if (shOrb) {
          shOrb.addEventListener('click', function () {
            angkaShuffleBtn.click();
          });
        }
      }

      if (tictacLevelModal) {
        const lvOrb = hud.querySelector('#llTicTacLevelOrbBtn');
        if (lvOrb) {
          lvOrb.addEventListener('click', function () {
            if (tictacLevelModal.__syncActiveLevel) tictacLevelModal.__syncActiveLevel();
            tictacLevelModal.classList.add('active');
          });
        }
      }

      if (changePhotoBtn) {
        const photoOrb = hud.querySelector('#llChangePhotoOrbBtn');
        if (photoOrb) {
          photoOrb.addEventListener('click', function () {
            changePhotoBtn.click();
          });
        }
      }

      if (catModal) {
        const catOrb = hud.querySelector('#llCategoryOrbBtn');
        if (catOrb) {
          catOrb.addEventListener('click', function () {
            if (catModal.__syncCatLabel) catModal.__syncCatLabel();
            catModal.classList.add('active');
          });
        }
      }

      const modal = document.createElement('div');
      modal.className = 'll-global-settings-overlay';
      modal.id = 'llGlobalSettingsModal';
      const canSave = Boolean(saveBtn || (window.LovaGameStorage && typeof window.LovaGameStorage.save === 'function'));
      const canReset = Boolean(resetBtn || (window.LovaGameStorage && typeof window.LovaGameStorage.reset === 'function'));
      modal.innerHTML =
        '<div class="ll-settings-box ll-global-settings-box">' +
          '<div class="dice-modal-kicker">PENGATURAN</div>' +
          '<h3><i class="fa-solid fa-gear"></i> Menu Game</h3>' +
          '<div class="ll-settings-grid">' +
            (gameId === 'book' ? '<button type="button" class="ll-set-btn ll-set-pink" data-ll-act="book-new"><i class="fa-solid fa-book-medical"></i><span>Book Baru</span></button>' : '') +
            (gameId === 'book' ? '<button type="button" class="ll-set-btn ll-set-amber" data-ll-act="book-lib"><i class="fa-solid fa-book-open"></i><span>Perpustakaan</span></button>' : '') +
            (wordModal ? '<button type="button" class="ll-set-btn ll-set-amber" data-ll-act="words"><i class="fa-solid fa-lightbulb"></i><span>Daftar Kata</span></button>' : '') +
            (howBtn ? '<button type="button" class="ll-set-btn ll-set-pink" data-ll-act="how"><i class="fa-solid fa-circle-question"></i><span>Cara Main</span></button>' : '') +
            (canSave ? '<button type="button" class="ll-set-btn ll-set-green" data-ll-act="save"><i class="fa-solid fa-floppy-disk"></i><span>Simpan</span></button>' : '') +
            (canReset ? '<button type="button" class="ll-set-btn ll-set-rose" data-ll-act="reset"><i class="fa-solid fa-rotate-left"></i><span>Reset</span></button>' : '') +
            '<button type="button" class="ll-set-btn ll-set-gold" data-ll-sfx-btn aria-pressed="true"><i class="fa-solid fa-music"></i><span>Musik</span></button>' +
            '<a href="index.html" class="ll-set-btn ll-set-blue"><i class="fa-solid fa-house"></i><span>Home</span></a>' +
          '</div>' +
          '<button type="button" class="mini-action ll-settings-close" data-ll-act="close">Tutup</button>' +
        '</div>';
      document.body.appendChild(modal);

      function showGlobalToast(msg) {
        let t = document.getElementById('llGlobalToast');
        if (!t) {
          t = document.createElement('div');
          t.id = 'llGlobalToast';
          t.style.cssText = 'position:fixed;bottom:24px;left:50%;transform:translateX(-50%) translateY(16px);z-index:99999;padding:10px 18px;border-radius:999px;background:linear-gradient(180deg,#52183a,#2f0c21);color:#fff;font-family:"Fredoka","Plus Jakarta Sans",sans-serif;font-size:0.86rem;font-weight:600;border:2px solid #ff9ec7;box-shadow:0 10px 26px rgba(45,10,30,0.38);opacity:0;pointer-events:none;transition:opacity 0.25s ease,transform 0.25s ease;';
          document.body.appendChild(t);
        }
        t.textContent = msg;
        t.style.opacity = '1';
        t.style.transform = 'translateX(-50%) translateY(0)';
        clearTimeout(t._timer);
        t._timer = setTimeout(function () {
          t.style.opacity = '0';
          t.style.transform = 'translateX(-50%) translateY(16px)';
        }, 2200);
      }

      const openBtn = hud.querySelector('#llGlobalSettingsBtn');
      if (openBtn) {
        openBtn.addEventListener('click', function () {
          modal.classList.add('active');
        });
      }
      modal.addEventListener('click', function (ev) {
        if (ev.target === modal) modal.classList.remove('active');
      });
      modal.querySelectorAll('[data-ll-act]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          const act = btn.getAttribute('data-ll-act');
          modal.classList.remove('active');
          if (act === 'book-new' && typeof window.createBook === 'function') window.createBook();
          if (act === 'book-lib' && typeof window.backToLibrary === 'function') window.backToLibrary();
          if (act === 'words' && wordModal) wordModal.classList.add('active');
          if (act === 'how' && howBtn) howBtn.click();
          if (act === 'save') {
            if (window.LovaGameStorage && typeof window.LovaGameStorage.save === 'function') {
              window.LovaGameStorage.save();
              sfx.chime();
              showGlobalToast('Progress permainan ini tersimpan!');
            } else if (saveBtn) {
              saveBtn.click();
            }
          }
          if (act === 'reset') {
            if (window.LovaGameStorage && typeof window.LovaGameStorage.reset === 'function') {
              window.LovaGameStorage.reset();
            } else if (resetBtn) {
              resetBtn.click();
            }
          }
        });
      });
    }

    // If the page doesn't already have an inline HUD audio button (e.g. Lobby index.html), add floating 3D Music Orb
    if (!document.querySelector('[data-ll-sfx-btn]')) {
      const fab = document.createElement('button');
      fab.type = 'button';
      fab.className = 'll-music-fab';
      fab.setAttribute('data-ll-sfx-btn', '');
      fab.setAttribute('aria-label', 'Musik Latar');
      document.body.appendChild(fab);
    }

    document.querySelectorAll('[data-ll-sfx-btn]').forEach(function (btn) {
      syncAudioBtn(btn);
      btn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        sfx.toggle();
      });
    });

    // Try autoplay immediately (works if user already interacted on previous page)
    tryStartBgm();
  }

  const INTERACTIVE_SELECTOR = [
    'button',
    'a',
    'summary',
    'label',
    '[role="button"]',
    '[onclick]',
    '.ll-clickable-dice',
    '.ll-deal-mini',
    '#utSavedCard',
    '.cell',
    '.letter-cell',
    '.grid-cell',
    '.jar-container',
    '.number-cell',
    '.blank-cell',
    '.mode-card',
    '.play-button',
    '.game-card',
    '.platform',
    '.book-card',
    '.cat-pill',
    '.theme-card',
    '.theme-swatch',
    '.step-item',
    '.puzzle-piece',
    '.choice-card',
    '.option'
  ].join(', ');

  let lastSfxAt = 0;
  function playSmartClickSfx(target) {
    const now = Date.now();
    if (now - lastSfxAt < 45) return;
    lastSfxAt = now;

    if (target.hasAttribute('data-ll-sfx-btn')) return;

    const id = (target.id || '').toLowerCase();
    const cls = typeof target.className === 'string' ? target.className.toLowerCase() : '';

    if (id === 'rollbtn' || cls.includes('ll-clickable-dice')) {
      sfx.dice();
    } else if (id === 'stepbtn' || cls.includes('ll-player-step-btn')) {
      sfx.step();
    } else if (
      id === 'llglobalsettingsbtn' || id.includes('setting') ||
      cls.includes('ll-orb-blue') || cls.includes('ll-set-btn') ||
      (target.title && target.title.toLowerCase().includes('pengaturan'))
    ) {
      sfx.settings();
    } else if (
      id.includes('howto') || id.includes('rules') || id.includes('guide') || id.includes('caramain') ||
      cls.includes('ll-splash-rules-btn') || cls.includes('rules-btn') || cls.includes('howto-btn') ||
      (target.textContent && /cara\s*(ber)?main|panduan/i.test(target.textContent))
    ) {
      sfx.info();
    } else if (id.includes('shuffle') || id.includes('spin') || cls.includes('shuffle')) {
      sfx.shuffle();
    } else if (
      id.includes('close') || id.includes('cancel') || id.includes('back') ||
      cls.includes('close') || cls.includes('cancel') || cls.includes('ll-splash-back')
    ) {
      sfx.close();
    } else if (
      id === 'nextturnbtn' || id === 'startgamebtn' || id === 'profilestartbtn' ||
      id === 'startbtn' || id === 'donebtn' || id === 'nextbtn' ||
      target.type === 'submit' ||
      cls.includes('btn-action') || cls.includes('hero-play') || cls.includes('play-button') ||
      cls.includes('game-card') || cls.includes('mode-card') || cls.includes('nav-cta') ||
      cls.includes('start-btn') || cls.includes('ll-pg-close') || cls.includes('ll-couple-btn-primary')
    ) {
      sfx.chime();
    } else if (
      target.tagName === 'SUMMARY' || cls.includes('tab-btn') || cls.includes('platform') ||
      cls.includes('cat-pill') || cls.includes('step-item') || cls.includes('cell') ||
      cls.includes('navlinks') || (target.parentElement && target.parentElement.classList.contains('navlinks'))
    ) {
      sfx.softTap();
    } else if (cls.includes('page-nav') || id.includes('prev') || id.includes('nextpage')) {
      sfx.pageFlip();
    } else {
      sfx.pop();
    }
  }

  document.addEventListener('pointerdown', function (e) {
    if (!bgmStarted && audioEnabled) {
      tryStartBgm();
    }

    const target = e.target && e.target.closest ? e.target.closest(INTERACTIVE_SELECTOR) : null;
    if (!target || target.disabled || target.getAttribute('aria-disabled') === 'true') return;
    // Skip labels that just wrap text inputs unless they look like clickable buttons/uploads
    if (target.tagName === 'LABEL' && !target.querySelector('input[type="file"], input[type="checkbox"], input[type="radio"]') && !target.className.match(/btn|upload|chip|pill/i)) {
      return;
    }

    playSmartClickSfx(target);

    const burstSvgs = [
      '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>',
      '<svg viewBox="0 0 24 24" width="1em" height="1em" fill="currentColor"><path d="M12 2l2.4 7.2L22 12l-7.6 2.8L12 22l-2.4-7.2L2 12l7.6-2.8z"/></svg>'
    ];
    const palette = ['#ff4d94', '#ff9ec7', '#ffd166', '#ffffff'];
    for (let i = 0; i < 6; i++) {
      const p = document.createElement('span');
      p.className = 'll-fx-burst';
      p.innerHTML = burstSvgs[i % burstSvgs.length];
      p.style.left = e.clientX + 'px';
      p.style.top = e.clientY + 'px';
      p.style.color = palette[i % palette.length];
      const angle = (Math.PI * 2 * i) / 6 + (Math.random() * 0.4 - 0.2);
      const dist = 26 + Math.random() * 24;
      p.style.setProperty('--bx', Math.cos(angle) * dist + 'px');
      p.style.setProperty('--by', Math.sin(angle) * dist - 10 + 'px');
      p.style.setProperty('--br', (Math.random() * 50 - 25) + 'deg');
      document.body.appendChild(p);
      setTimeout(function () { p.remove(); }, 680);
    }
  }, { capture: true, passive: true });

  document.addEventListener('change', function (e) {
    const el = e.target;
    if (!el) return;
    if (el.tagName === 'SELECT' || el.type === 'checkbox' || el.type === 'radio' || el.type === 'file') {
      sfx.softTap();
    }
  }, { passive: true });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountAmbient);
  } else {
    mountAmbient();
  }

  /* ---------- PWA SERVICE WORKER REGISTRATION (CLEAN STANDALONE WEB APP) ---------- */
  if ('serviceWorker' in navigator && /^https?:$/.test(window.location.protocol)) {
    window.addEventListener('load', function () {
      if (isControllerPage) {
        navigator.serviceWorker.register('/console/sw.js', { scope: '/console/' }).catch(function () {});
      } else {
        navigator.serviceWorker.register('/sw.js').catch(function () {});
      }
    });
  }
})();
