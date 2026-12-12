const gameShell = document.querySelector("[data-game-shell]");

if (gameShell) {
  const missionOverlay = document.querySelector("[data-mission-overlay]");
  const startButton = document.querySelector("[data-start-game]");
  const soundButtons = document.querySelectorAll("[data-sound-toggle]");
  const soundLabels = document.querySelectorAll("[data-sound-label]");
  const gameStatus = document.querySelector("[data-game-status]");
  const clueCount = document.querySelector("[data-clue-count]");
  const clueDialog = document.querySelector("[data-clue-dialog]");
  const clueTitle = document.querySelector("[data-clue-title]");
  const clueCopy = document.querySelector("[data-clue-copy]");
  const clueNumber = document.querySelector("[data-clue-number]");
  const player = document.querySelector("[data-player]");
  const roomToast = document.querySelector("[data-room-toast]");
  const clueButtons = [...document.querySelectorAll("[data-clue-id]")];
  const clues = {
    school: {
      title: "School days",
      text: "Duyghu studied at Secondary School No. 7 in Nakhchivan. Her educational journey began there."
    },
    piano: {
      title: "A musical note",
      text: "Duyghu has 7 years of piano experience. Music has always been an important part of her life."
    },
    exam: {
      title: "A big achievement",
      text: "Duyghu’s DİM score is 656.5 points. This achievement represents an important step in her educational journey."
    },
    computer: {
      title: "A field of discovery",
      text: "Duyghu is currently studying Computer Engineering at ADA University."
    },
    future: {
      title: "A future in AI",
      text: "Duyghu dreams of becoming an AI Manager and building a successful career at SOCAR."
    }
  };

  const foundClues = new Set();
  const playerPosition = { x: 48, y: 82 };
  let gameStarted = false;
  let toastTimer;
  let soundEnabled = false;
  let soundPreferenceChosen = false;
  let paperSoundPlayed = false;
  let audioContext;
  let masterGain;
  let ambientOscillators = [];
  let ambientTimer;
  let noteIndex = 0;

  const updatePlayerPosition = () => {
    player.style.setProperty("--player-x", `${playerPosition.x}%`);
    player.style.setProperty("--player-y", `${playerPosition.y}%`);
  };

  const showToast = (message) => {
    roomToast.textContent = message;
    roomToast.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => roomToast.classList.remove("is-visible"), 2200);
  };

  const updateProgress = () => {
    clueCount.textContent = String(foundClues.size);

    if (foundClues.size === clueButtons.length) {
      gameStatus.textContent = "Case solved! You discovered all five clues.";
      showToast("Mystery solved, detective!");
    } else {
      gameStatus.textContent = `${foundClues.size} of 5 clues found. Keep exploring the room.`;
    }
  };

  const openClue = (button) => {
    if (!gameStarted) {
      return;
    }

    const clue = clues[button.dataset.clueId];

    if (!clue) {
      return;
    }

    foundClues.add(button.dataset.clueId);
    button.classList.add("is-found");
    button.setAttribute("aria-label", `Inspect ${clue.title} clue, found`);
    updateProgress();
    clueNumber.textContent = `CLUE ${foundClues.size} OF 5`;
    clueTitle.textContent = clue.title;
    clueCopy.textContent = clue.text;
    clueDialog.showModal();
  };

  clueButtons.forEach((button) => {
    button.addEventListener("click", () => openClue(button));
  });

  document.querySelectorAll("[data-close-clue]").forEach((button) => {
    button.addEventListener("click", () => clueDialog.close());
  });

  const movePlayer = (horizontal, vertical) => {
    if (!gameStarted || clueDialog.open) {
      return;
    }

    playerPosition.x = Math.min(93, Math.max(7, playerPosition.x + horizontal));
    playerPosition.y = Math.min(87, Math.max(20, playerPosition.y + vertical));
    updatePlayerPosition();
    roomToast.classList.remove("is-visible");
  };

  const inspectNearbyClue = () => {
    const nearest = clueButtons
      .map((button) => ({
        button,
        distance: Math.hypot(
          playerPosition.x - Number(button.dataset.x),
          playerPosition.y - Number(button.dataset.y)
        )
      }))
      .sort((first, second) => first.distance - second.distance)[0];

    if (nearest && nearest.distance <= 14) {
      openClue(nearest.button);
    } else {
      showToast("Move closer to a clue, then press E.");
    }
  };

  document.addEventListener("keydown", (event) => {
    if (!gameStarted || clueDialog.open) {
      return;
    }

    const key = event.key.toLowerCase();
    const movement = {
      arrowup: [0, -3],
      w: [0, -3],
      arrowdown: [0, 3],
      s: [0, 3],
      arrowleft: [-3, 0],
      a: [-3, 0],
      arrowright: [3, 0],
      d: [3, 0]
    };

    if (movement[key]) {
      event.preventDefault();
      movePlayer(movement[key][0], movement[key][1]);
    } else if (key === "e") {
      inspectNearbyClue();
    }
  });

  document.querySelectorAll("[data-move]").forEach((button) => {
    button.addEventListener("click", () => {
      const moves = {
        up: [0, -5],
        down: [0, 5],
        left: [-5, 0],
        right: [5, 0]
      };
      const movement = moves[button.dataset.move];
      movePlayer(movement[0], movement[1]);
    });
  });

  const getAudioContext = () => {
    const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;

    if (!AudioContextConstructor) {
      soundButtons.forEach((button) => {
        button.disabled = true;
        button.title = "Web Audio is not supported in this browser.";
      });
      gameStatus.textContent = "Sound is unavailable in this browser, but the mystery is ready.";
      return null;
    }

    if (!audioContext) {
      audioContext = new AudioContextConstructor();
      masterGain = audioContext.createGain();
      masterGain.gain.setValueAtTime(0.75, audioContext.currentTime);
      masterGain.connect(audioContext.destination);
    }

    return audioContext;
  };

  const playPaperSound = () => {
    const context = getAudioContext();
    if (!context) {
      return;
    }

    const duration = 0.62;
    const buffer = context.createBuffer(1, Math.floor(context.sampleRate * duration), context.sampleRate);
    const samples = buffer.getChannelData(0);

    for (let index = 0; index < samples.length; index += 1) {
      samples[index] = (Math.random() * 2 - 1) * (1 - index / samples.length);
    }

    const source = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const volume = context.createGain();
    const now = context.currentTime;

    source.buffer = buffer;
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(1250, now);
    filter.Q.setValueAtTime(0.65, now);
    volume.gain.setValueAtTime(0.0001, now);
    volume.gain.linearRampToValueAtTime(0.035, now + 0.1);
    volume.gain.setValueAtTime(0.025, now + 0.28);
    volume.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    source.connect(filter);
    filter.connect(volume);
    volume.connect(masterGain);
    source.start(now);
    source.stop(now + duration);
  };

  const playSoftNote = (frequency, duration = 1.8, level = 0.004) => {
    if (!audioContext || !soundEnabled) {
      return;
    }

    const oscillator = audioContext.createOscillator();
    const volume = audioContext.createGain();
    const now = audioContext.currentTime;

    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(frequency, now);
    volume.gain.setValueAtTime(0.0001, now);
    volume.gain.linearRampToValueAtTime(level, now + 0.22);
    volume.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    oscillator.connect(volume);
    volume.connect(masterGain);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.03);
  };

  const startAmbientMusic = () => {
    if (!audioContext || !soundEnabled || ambientOscillators.length > 0) {
      return;
    }

    const now = audioContext.currentTime;
    [110, 164.81, 220].forEach((frequency, index) => {
      const oscillator = audioContext.createOscillator();
      const volume = audioContext.createGain();
      const level = index === 0 ? 0.006 : 0.003;

      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(frequency, now);
      volume.gain.setValueAtTime(0.0001, now);
      volume.gain.linearRampToValueAtTime(level, now + 1.8);
      oscillator.connect(volume);
      volume.connect(masterGain);
      oscillator.start(now);
      ambientOscillators.push({ oscillator, volume });
    });

    const notes = [329.63, 392, 293.66, 440, 349.23, 392];
    ambientTimer = window.setInterval(() => {
      if (soundEnabled) {
        playSoftNote(notes[noteIndex % notes.length], 2.2, 0.006);
        noteIndex += 1;
      }
    }, 3200);
  };

  const stopAmbientMusic = () => {
    window.clearInterval(ambientTimer);
    ambientTimer = undefined;

    const now = audioContext ? audioContext.currentTime : 0;
    ambientOscillators.forEach(({ oscillator, volume }) => {
      volume.gain.cancelScheduledValues(now);
      volume.gain.setTargetAtTime(0.0001, now, 0.12);
      oscillator.stop(now + 0.55);
    });
    ambientOscillators = [];
  };

  const updateSoundButtons = () => {
    soundButtons.forEach((button) => {
      button.setAttribute("aria-pressed", String(soundEnabled));
      button.setAttribute("aria-label", soundEnabled ? "Turn sound off" : "Turn sound on");
    });
    soundLabels.forEach((label) => {
      label.textContent = soundEnabled ? "Sound on" : "Sound off";
    });
  };

  const enableSound = () => {
    soundPreferenceChosen = true;
    const context = getAudioContext();

    if (!context) {
      return;
    }

    soundEnabled = true;
    updateSoundButtons();
    masterGain.gain.setTargetAtTime(0.75, context.currentTime, 0.025);

    const unfoldPaper = !paperSoundPlayed && !missionOverlay.classList.contains("is-leaving");
    if (unfoldPaper) {
      paperSoundPlayed = true;
      playPaperSound();
      window.setTimeout(startAmbientMusic, 720);
    }

    context.resume().then(() => {
      if (soundEnabled && !unfoldPaper) {
        window.setTimeout(startAmbientMusic, 720);
      }
    }).catch(() => {
      soundEnabled = false;
      if (unfoldPaper) {
        paperSoundPlayed = false;
      }
      updateSoundButtons();
      gameStatus.textContent = "Audio could not start. You can continue the mystery with sound off.";
    });
  };

  const disableSound = () => {
    soundPreferenceChosen = true;
    soundEnabled = false;
    updateSoundButtons();
    stopAmbientMusic();
    masterGain.gain.setTargetAtTime(0.0001, audioContext.currentTime, 0.025);
  };

  soundButtons.forEach((button) => {
    button.addEventListener("click", () => {
      if (soundEnabled) {
        disableSound();
      } else {
        enableSound();
      }
    });
  });

  missionOverlay.addEventListener("keydown", (event) => {
    if (event.key !== "Tab" || missionOverlay.classList.contains("is-leaving")) {
      return;
    }

    const focusableButtons = [...missionOverlay.querySelectorAll("button:not(:disabled)")];
    const firstButton = focusableButtons[0];
    const lastButton = focusableButtons[focusableButtons.length - 1];

    if (event.shiftKey && document.activeElement === firstButton) {
      event.preventDefault();
      lastButton.focus();
    } else if (!event.shiftKey && document.activeElement === lastButton) {
      event.preventDefault();
      firstButton.focus();
    }
  });

  startButton.addEventListener("click", () => {
    if (!soundPreferenceChosen) {
      enableSound();
    }
    if (soundEnabled) {
      playSoftNote(523.25, 0.12, 0.025);
    }

    startButton.disabled = true;
    gameShell.dataset.state = "starting";
    missionOverlay.classList.add("is-leaving");

    window.setTimeout(() => {
      missionOverlay.hidden = true;
      gameShell.dataset.state = "playing";
      gameStarted = true;
      gameStatus.textContent = "0 of 5 clues found. Keep exploring the room.";
      document.querySelector(".game-room").focus({ preventScroll: true });
    }, 620);
  });

  updatePlayerPosition();
  updateSoundButtons();
  startButton.focus({ preventScroll: true });
}
