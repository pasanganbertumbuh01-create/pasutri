(function () {
    "use strict";

    const KEYS = {
        name1: "lovalove_p1",
        name2: "lovalove_p2",
        photo1: "lovalove_photo_p1",
        photo2: "lovalove_photo_p2"
    };

    const profile = {
        name1: localStorage.getItem(KEYS.name1) || "Player 1",
        name2: localStorage.getItem(KEYS.name2) || "Player 2",
        photo1: localStorage.getItem(KEYS.photo1) || localStorage.getItem("lovalove_photo") || "",
        photo2: localStorage.getItem(KEYS.photo2) || ""
    };

    const style = document.createElement("style");
    style.textContent = `
        .lovalove-profile-avatar {
            width: 42px;
            height: 42px;
            flex: 0 0 42px;
            object-fit: cover;
            border-radius: 50%;
            border: 2px solid rgba(243,166,184,.75);
            box-shadow: 0 5px 14px rgba(0,0,0,.24);
        }
        .lovalove-profile-field-avatar {
            display: block;
            width: 48px;
            height: 48px;
            object-fit: cover;
            border-radius: 14px;
            margin-bottom: 8px;
            border: 1px solid rgba(243,166,184,.5);
        }
    `;
    document.head.appendChild(style);

    function readPng(file) {
        return new Promise(function (resolve, reject) {
            if (!file) {
                resolve("");
                return;
            }
            if (file.type !== "image/png") {
                reject(new Error("Gunakan file PNG untuk foto pemain."));
                return;
            }
            const reader = new FileReader();
            reader.onload = function () { resolve(reader.result); };
            reader.onerror = reject;
            reader.readAsDataURL(file);
        });
    }

    function setNames(selectors, names) {
        const elements = document.querySelectorAll(selectors);
        elements.forEach(function (element, index) {
            if (index < 2) element.textContent = names[index];
        });
    }

    function setImages(selectors, photos) {
        const elements = document.querySelectorAll(selectors);
        elements.forEach(function (element, index) {
            if (index < 2 && photos[index]) element.src = photos[index];
        });
    }

    function addAvatar(container, photo, name, fieldStyle) {
        if (!container || !photo || container.querySelector("img")) return;
        const image = document.createElement("img");
        image.src = photo;
        image.alt = "Foto " + name;
        image.className = fieldStyle ? "lovalove-profile-field-avatar" : "lovalove-profile-avatar";
        container.insertBefore(image, container.firstChild);
    }

    function applyProfile() {
        const names = [profile.name1, profile.name2];
        const photos = [profile.photo1, profile.photo2];
        const savedStatus = document.getElementById("statusCustom");
        if (savedStatus && localStorage.getItem(KEYS.name1) && localStorage.getItem(KEYS.name2)) {
            savedStatus.textContent = "Profil tersimpan. Semua game siap dimainkan.";
            savedStatus.className = "text-xs text-emerald-400 font-medium";
        }

        setNames(".score-name, .board-name, .player-title, .player-info h4", names);
        setImages(".player-avatar, .avatar-img, .center-photo-circle img", photos);

        const ticTacNames = document.querySelectorAll(".player-name");
        ticTacNames.forEach(function (element, index) {
            if (index < 2) element.textContent = names[index] + (index === 0 ? " X" : " O");
        });

        const storyNames = document.querySelectorAll("#playerCard1 .player-name, #playerCard2 .player-name");
        storyNames.forEach(function (element, index) {
            if (index < 2) element.textContent = names[index];
        });

        const inputPairs = [["#p1", profile.name1], ["#p2", profile.name2], ["#player1", profile.name1], ["#player2", profile.name2], ["#name1Input", profile.name1], ["#name2Input", profile.name2]];
        inputPairs.forEach(function (pair) {
            const input = document.querySelector(pair[0]);
            if (input) input.value = pair[1];
        });

        const startPlayer = document.getElementById("startingPlayer");
        if (startPlayer) startPlayer.textContent = profile.name1;

        const turnPlayer = document.getElementById("timerPlayer");
        if (turnPlayer) turnPlayer.textContent = profile.name1;

        const scoreOne = document.getElementById("playerOneScore");
        const scoreTwo = document.getElementById("playerTwoScore");
        if (scoreOne) scoreOne.textContent = profile.name1 + ": 0 poin";
        if (scoreTwo) scoreTwo.textContent = profile.name2 + ": 0 poin";

        const claimOne = document.getElementById("claimPlayerOneBtn");
        const claimTwo = document.getElementById("claimPlayerTwoBtn");
        if (claimOne) claimOne.textContent = profile.name1 + " Klaim";
        if (claimTwo) claimTwo.textContent = profile.name2 + " Klaim";

        const scoreCards = document.querySelectorAll(".score-card");
        scoreCards.forEach(function (card, index) {
            addAvatar(card, photos[index], names[index], false);
        });

        const playerCards = document.querySelectorAll(".player-card");
        playerCards.forEach(function (card, index) {
            addAvatar(card, photos[index], names[index], false);
        });

        const playerFields = document.querySelectorAll(".field");
        playerFields.forEach(function (field, index) {
            addAvatar(field, photos[index], names[index], true);
        });

        const wordScores = document.querySelectorAll(".player-one-score, .player-two-score");
        wordScores.forEach(function (element, index) {
            addAvatar(element, photos[index], names[index], false);
        });

        const snakeAvatars = document.querySelectorAll(".avatar");
        snakeAvatars.forEach(function (avatar, index) {
            if (photos[index]) {
                avatar.style.backgroundImage = "url('" + photos[index] + "')";
                avatar.style.backgroundSize = "cover";
                avatar.style.backgroundPosition = "center";
                avatar.innerHTML = "";
            }
        });

        setupSnakeProfileChoices();
    }

    function setupSnakeProfileChoices() {
        const select1 = document.getElementById("name1Select");
        const select2 = document.getElementById("name2Select");
        if (!select1 || !select2) return;

        const profiles = [
            { id: "1", name: profile.name1, photo: profile.photo1 },
            { id: "2", name: profile.name2, photo: profile.photo2 }
        ];

        [select1, select2].forEach(function (select, index) {
            const currentValue = select.value || String(index + 1);
            select.innerHTML = "";
            profiles.forEach(function (item) {
                const option = document.createElement("option");
                option.value = item.id;
                option.textContent = item.name;
                select.appendChild(option);
            });
            select.value = profiles.some(item => item.id === currentValue)
                ? currentValue
                : String(index + 1);
        });

        const updatePreview = function (select, preview) {
            const selected = profiles.find(item => item.id === select.value);
            if (!selected || !preview) return;
            preview.src = selected.photo || "";
            preview.alt = "Foto " + selected.name;
            preview.style.display = selected.photo ? "block" : "none";
        };

        const preview1 = document.getElementById("profilePreview1") || document.getElementById("ticProfilePreview1");
        const preview2 = document.getElementById("profilePreview2") || document.getElementById("ticProfilePreview2");
        updatePreview(select1, preview1);
        updatePreview(select2, preview2);
        select1.onchange = function () { updatePreview(select1, preview1); };
        select2.onchange = function () { updatePreview(select2, preview2); };
    }

    function bindProfileForm() {
        const form = document.getElementById("profileForm");
        if (!form) return;
        form.addEventListener("submit", async function (event) {
            event.preventDefault();
            const name1 = document.getElementById("player1").value.trim();
            const name2 = document.getElementById("player2").value.trim();
            const status = document.getElementById("statusCustom");
            if (!name1 || !name2) {
                status.textContent = "Isi nama kedua pemain terlebih dahulu.";
                return;
            }
            try {
                const photo1 = await readPng(document.getElementById("playerPhoto1").files[0]);
                const photo2 = await readPng(document.getElementById("playerPhoto2").files[0]);
                localStorage.setItem(KEYS.name1, name1);
                localStorage.setItem(KEYS.name2, name2);
                if (photo1) localStorage.setItem(KEYS.photo1, photo1);
                if (photo2) localStorage.setItem(KEYS.photo2, photo2);
                profile.name1 = name1;
                profile.name2 = name2;
                profile.photo1 = photo1 || profile.photo1;
                profile.photo2 = photo2 || profile.photo2;
                status.textContent = "Profil tersimpan. Semua game siap dimainkan.";
                applyProfile();
                window.dispatchEvent(new CustomEvent("lovalove:profile-saved"));
            } catch (error) {
                status.textContent = error.message;
            }
        });
    }

    profile.getPlayer = function (slot) {
        const selected = slot === "2" ? profile.name2 : profile.name1;
        const photo = slot === "2" ? profile.photo2 : profile.photo1;
        return { name: selected, photo: photo };
    };
    window.addEventListener("lovalove:personal-profile-loaded", function (event) {
        const personal = event.detail || {};
        if (personal.name) profile.name1 = personal.name;
        if (personal.partnerName) profile.name2 = personal.partnerName;
        if (personal.photoUrl) profile.photo1 = personal.photoUrl;
        if (personal.partnerPhotoUrl) profile.photo2 = personal.partnerPhotoUrl;
        applyProfile();
    });
    window.LovaProfile = profile;
    bindProfileForm();
    applyProfile();
})();
