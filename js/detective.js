(function () {
  "use strict";

  const game = document.querySelector("[data-adventure-game]");
  if (!game) return;

  const canvas = game.querySelector("[data-game-canvas]");
  const ctx = canvas.getContext("2d");
  const viewport = game.querySelector("[data-game-viewport]");
  const welcome = game.querySelector("[data-welcome-screen]");
  const storyPopup = game.querySelector("[data-story-popup]");
  const pauseScreen = game.querySelector("[data-pause-screen]");
  const gameoverScreen = game.querySelector("[data-gameover-screen]");
  const victoryScreen = game.querySelector("[data-victory-screen]");
  const hud = game.querySelector("[data-game-hud]");
  const mobileControls = game.querySelector("[data-mobile-controls]");
  const starCount = game.querySelector("[data-star-count]");
  const coinCount = game.querySelector("[data-coin-count]");
  const coinMax = game.querySelector("[data-coin-max]");
  const hearts = Array.from(game.querySelectorAll("[data-hearts] span"));

  let warningAnchor = welcome.querySelector(".mission-copy");
  [
    "IMPORTANT: YOU MUST COLLECT ALL COINS AND ALL 5 GOLDEN STARS TO WIN THE GAME!",
    "IMPORTANT: YOU MUST COLLECT THE 5 GOLDEN STARS IN THE CORRECT ORDER — ONE BY ONE!"
  ].forEach((text) => {
    const warning = document.createElement("p");
    warning.className = "mission-warning";
    warning.textContent = text;
    warningAnchor.insertAdjacentElement("afterend", warning);
    warningAnchor = warning;
  });

  const worldScale = 2 / 3;
  const sectionLength = 900 * worldScale;
  const sectionStarts = Array.from({ length: 13 }, (_, index) => index * sectionLength);
  const groundGapWidths = [120, 80, 140, 80, 120, 80, 140, 80, 120, 80, 140, 80, 0]
    .map((width) => width * worldScale);
  const worldWidth = sectionStarts.length * sectionLength;
  const gateX = worldWidth - 120;
  const firstPlatformHeights = [370, 320, 350, 330];
  const secondPlatformHeights = [320, 350, 310, 365];
  const bridgePlatformHeights = [390, 385, 400, 385];
  const groundY = 470;
  const gravity = 1500;
  const keys = { left: false, right: false, jump: false };
  let jumpQueued = false;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const player = {
    x: 90,
    y: groundY - 50,
    w: 34,
    h: 50,
    vx: 0,
    vy: 0,
    speed: 300,
    jumpPower: 760,
    grounded: false,
    invulnerable: 0,
    facing: 1,
    anim: 0,
    celebrate: 0,
    landing: 0,
    lastGrounded: false,
    checkpoint: { x: 90, y: groundY - 50 }
  };

  const platforms = [
    ...sectionStarts.map((x, index) => ({
      x,
      y: groundY,
      w: index === sectionStarts.length - 1 ? worldWidth - x : sectionLength - groundGapWidths[index],
      h: 70
    })),
    ...sectionStarts.flatMap((x, index) => [
      { x: x + 300 * worldScale, y: firstPlatformHeights[index % firstPlatformHeights.length], w: 160 * worldScale, h: 24 },
      { x: x + 780 * worldScale, y: secondPlatformHeights[index % secondPlatformHeights.length], w: 150 * worldScale, h: 24 },
      { x: x + 580 * worldScale, y: bridgePlatformHeights[index % bridgePlatformHeights.length], w: 110 * worldScale, h: 20 }
    ])
  ];

  const stars = [
    { x: 700 * worldScale, y: 370, collected: false, title: "EDUCATION", description: "Duyghu studied at School No. 7 in Nakhchivan. Her adventure begins right here.", collectedAt: 0 },
    { x: 3000 * worldScale, y: 270, collected: false, title: "UNIVERSITY LIFE", description: "Duyghu is currently studying Computer Engineering at ADA University.", collectedAt: 0 },
    { x: 5400 * worldScale, y: 370, collected: false, title: "DUYGHU'S HOBBY", description: "Duyghu has been playing the piano for seven years. Music and piano have been an important part of her personal journey.", collectedAt: 0 },
    { x: 7500 * worldScale, y: 260, collected: false, title: "ACHIEVEMENTS", description: "Duyghu achieved a score of 656.5 in the university entrance examination. This achievement represents an important milestone in her educational journey.", collectedAt: 0 },
    { x: 10050 * worldScale, y: 305, collected: false, title: "FUTURE GOALS", description: "Duyghu dreams of becoming an AI Manager at SOCAR. She wants to develop her knowledge and skills in artificial intelligence and build a successful career.", collectedAt: 0 }
  ];

  const coins = sectionStarts.flatMap((x, index) => [
    { x: x + (index === 0 ? 180 : 160) * worldScale, y: 420, collected: false },
    { x: x + 350 * worldScale, y: firstPlatformHeights[index % firstPlatformHeights.length] - 30, collected: false }
  ]);

  const spikes = [
    ...sectionStarts.map((x, section) => ({
      x: x + 320 * worldScale,
      y: 438,
      w: 36 + section * 2,
      h: 32
    })),
    ...[
      [0, 650, 38],
      [2, 620, 42],
      [4, 680, 46],
      [5, 625, 48],
      [7, 690, 52],
      [10, 630, 56],
      [12, 580, 52]
    ].map(([section, offset, width]) => ({
      x: sectionStarts[section] + offset * worldScale,
      y: 438,
      w: width,
      h: 32
    })),
    {
      x: sectionStarts[5] + 450 * worldScale,
      y: 438,
      w: 42,
      h: 32
    }
  ];

  const enemies = [
    [0, 380, 610, 480],
    [1, 420, 740, 560],
    [3, 420, 740, 560],
    [4, 400, 590, 480, 170],
    [6, 420, 740, 560],
    [7, 380, 650, 500],
    [8, 420, 740, 560],
    [9, 420, 740, 560],
    [10, 380, 590, 480],
    [11, 420, 740, 560]
  ].map(([section, minOffset, maxOffset, spawnOffset, patrolSpeed], index) => {
    const start = sectionStarts[section];
    const spawn = start + spawnOffset * worldScale;
    return {
      x: spawn,
      spawn,
      y: 442,
      w: 34,
      h: 28,
      min: start + minOffset * worldScale,
      max: start + maxOffset * worldScale,
      vx: typeof patrolSpeed === "number" ? patrolSpeed : 110 + index * 14,
      dir: index % 2 === 0 ? -1 : 1
    };
  });

  let mode = "welcome";
  let cameraX = 0;
  let lives = 3;
  let collectedStars = 0;
  let completedStories = 0;
  let coinTotal = 0;
  let lastTime = performance.now();
  let elapsed = 0;
  let pauseBeforePopup = false;
  let particles = [];
  let confetti = [];
  let confettiRunning = false;

  function rects(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function rectsTouch(a, b) {
    return a.x <= b.x + b.w && a.x + a.w >= b.x && a.y <= b.y + b.h && a.y + a.h >= b.y;
  }

  function getStarVertices(star, index) {
    const pulse = reducedMotion ? 0 : Math.sin(elapsed * 5 + index) * 3;
    const rotation = reducedMotion ? 0 : Math.sin(elapsed * 2 + index) * 0.08;
    const centerX = star.x + 16;
    const centerY = star.y + 16;
    return Array.from({ length: 10 }, (_, pointIndex) => {
      const radius = pointIndex % 2 === 0 ? 26 + pulse : 11;
      const angle = -Math.PI / 2 + pointIndex * Math.PI / 5 + rotation;
      return {
        x: centerX + Math.cos(angle) * radius,
        y: centerY + Math.sin(angle) * radius
      };
    });
  }

  function pointOnSegment(point, start, end) {
    const cross = (point.y - start.y) * (end.x - start.x) - (point.x - start.x) * (end.y - start.y);
    if (Math.abs(cross) > 1e-8) return false;
    return (
      point.x >= Math.min(start.x, end.x) - 1e-8 &&
      point.x <= Math.max(start.x, end.x) + 1e-8 &&
      point.y >= Math.min(start.y, end.y) - 1e-8 &&
      point.y <= Math.max(start.y, end.y) + 1e-8
    );
  }

  function pointInPolygon(point, polygon) {
    let inside = false;
    for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
      const current = polygon[i];
      const previous = polygon[j];
      if (pointOnSegment(point, previous, current)) return true;
      const crosses = (current.y > point.y) !== (previous.y > point.y);
      if (
        crosses &&
        point.x < ((previous.x - current.x) * (point.y - current.y)) / (previous.y - current.y) + current.x
      ) {
        inside = !inside;
      }
    }
    return inside;
  }

  function segmentsTouch(a, b, c, d) {
    const cross = (start, end, point) =>
      (end.x - start.x) * (point.y - start.y) - (end.y - start.y) * (point.x - start.x);
    const abC = cross(a, b, c);
    const abD = cross(a, b, d);
    const cdA = cross(c, d, a);
    const cdB = cross(c, d, b);
    if (((abC > 0 && abD < 0) || (abC < 0 && abD > 0)) && ((cdA > 0 && cdB < 0) || (cdA < 0 && cdB > 0))) {
      return true;
    }
    return (
      (Math.abs(abC) <= 1e-8 && pointOnSegment(c, a, b)) ||
      (Math.abs(abD) <= 1e-8 && pointOnSegment(d, a, b)) ||
      (Math.abs(cdA) <= 1e-8 && pointOnSegment(a, c, d)) ||
      (Math.abs(cdB) <= 1e-8 && pointOnSegment(b, c, d))
    );
  }

  function rectTouchesPolygon(rect, polygon) {
    const corners = [
      { x: rect.x, y: rect.y },
      { x: rect.x + rect.w, y: rect.y },
      { x: rect.x + rect.w, y: rect.y + rect.h },
      { x: rect.x, y: rect.y + rect.h }
    ];
    if (polygon.some((point) => point.x >= rect.x && point.x <= rect.x + rect.w && point.y >= rect.y && point.y <= rect.y + rect.h)) {
      return true;
    }
    if (corners.some((corner) => pointInPolygon(corner, polygon))) return true;
    for (let i = 0; i < polygon.length; i += 1) {
      const start = polygon[i];
      const end = polygon[(i + 1) % polygon.length];
      for (let j = 0; j < corners.length; j += 1) {
        if (segmentsTouch(start, end, corners[j], corners[(j + 1) % corners.length])) return true;
      }
    }
    return false;
  }

  function resetGame() {
    player.x = 90;
    player.y = groundY - player.h;
    player.vx = 0;
    player.vy = 0;
    player.checkpoint = { x: 90, y: groundY - player.h };
    player.invulnerable = 0;
    player.celebrate = 0;
    player.landing = 0;
    player.lastGrounded = false;
    jumpQueued = false;
    keys.left = false;
    keys.right = false;
    keys.jump = false;
    cameraX = 0;
    lives = 3;
    collectedStars = 0;
    completedStories = 0;
    coinTotal = 0;
    particles = [];
    stars.forEach((star) => { star.collected = false; });
    coins.forEach((coin) => { coin.collected = false; });
    enemies.forEach((enemy, index) => {
      enemy.x = enemy.spawn;
      enemy.dir = index % 2 === 0 ? -1 : 1;
    });
    updateHud();
    storyPopup.hidden = true;
    pauseScreen.hidden = true;
    gameoverScreen.hidden = true;
    victoryScreen.hidden = true;
    confettiRunning = false;
    mode = "playing";
  }

  function updateHud() {
    starCount.textContent = String(collectedStars);
    coinCount.textContent = String(coinTotal);
    coinMax.textContent = String(coins.length);
    hearts.forEach((heart, index) => {
      heart.style.opacity = index < lives ? "1" : "0.18";
      heart.style.filter = index < lives ? "none" : "grayscale(1)";
    });
  }

  function gateIsUnlocked() {
    return collectedStars === stars.length && completedStories === stars.length && coinTotal === coins.length;
  }

  function startPlaying() {
    resetGame();
    welcome.hidden = true;
    hud.hidden = false;
    mobileControls.hidden = false;
  }

  function collectStar(star, index) {
    if (collectedStars !== index || star.collected) return;
    star.collected = true;
    star.collectedAt = elapsed;
    collectedStars += 1;
    player.celebrate = 1.35;
    updateHud();
    createSparkles(star.x + 16, star.y + 16);
    mode = "story";
    keys.left = false;
    keys.right = false;
    game.querySelector("[data-story-kicker]").textContent = `STAR ${collectedStars} OF 5`;
    game.querySelector("[data-story-title]").textContent = star.title;
    game.querySelector("[data-story-description]").textContent = star.description;
    storyPopup.hidden = false;
  }

  function continueStory() {
    storyPopup.hidden = true;
    completedStories = Math.max(completedStories, collectedStars);
    mode = "playing";
    if (collectedStars === 5 && player.grounded) {
      player.checkpoint = { x: player.x, y: player.y };
    }
  }

  function respawnPlayer() {
    player.x = Math.max(0, Math.min(worldWidth - player.w, player.checkpoint.x));
    player.y = player.checkpoint.y;
    player.vx = 0;
    player.vy = 0;
    player.grounded = false;
    player.lastGrounded = false;
    player.landing = 0;
    jumpQueued = false;
    keys.left = false;
    keys.right = false;
    keys.jump = false;
  }

  function loseLife() {
    if (player.invulnerable > 0 || mode !== "playing") return false;
    lives -= 1;
    updateHud();
    if (lives <= 0) {
      mode = "gameover";
      gameoverScreen.hidden = false;
      hud.hidden = false;
      return true;
    }
    player.invulnerable = 4;
    respawnPlayer();
    return true;
  }

  function recoverFromFall() {
    if (player.invulnerable > 0) {
      respawnPlayer();
      return;
    }
    loseLife();
  }

  function updateCheckpoints() {
    const checkpoints = [
      ...sectionStarts.map((start, index) => ({
        x: start + 20,
        y: groundY - player.h,
        trigger: index === 0 ? 0 : start - 80
      })),
      ...spikes.map((spike) => {
        const trigger = spike.x - 260;
        const sectionIndex = Math.floor(spike.x / sectionLength);
        return {
          x: Math.max(sectionStarts[sectionIndex] + 20, trigger),
          y: groundY - player.h,
          trigger
        };
      }),
      ...enemies.map((enemy) => {
        const trigger = enemy.min - 260;
        const sectionIndex = Math.floor(enemy.min / sectionLength);
        return {
          x: Math.max(sectionStarts[sectionIndex] + 20, trigger),
          y: groundY - player.h,
          trigger
        };
      })
    ].sort((a, b) => a.trigger - b.trigger);
    for (const checkpoint of checkpoints) {
      if (player.x >= checkpoint.trigger) {
        player.checkpoint = { x: checkpoint.x, y: checkpoint.y };
      }
    }
  }

  function createSparkles(x, y) {
    for (let i = 0; i < 24; i += 1) {
      particles.push({
        x, y,
        vx: (Math.random() - 0.5) * 220,
        vy: -100 - Math.random() * 180,
        life: 0.8 + Math.random() * 0.5,
        size: 3 + Math.floor(Math.random() * 5)
      });
    }
  }

  function createCoinSparkles(x, y) {
    for (let i = 0; i < 10; i += 1) {
      particles.push({
        x, y,
        vx: (Math.random() - 0.5) * 120,
        vy: -45 - Math.random() * 90,
        life: 0.35 + Math.random() * 0.25,
        size: 2 + Math.floor(Math.random() * 3)
      });
    }
  }

  function updateParticles(delta) {
    particles = particles.filter((particle) => particle.life > 0);
    particles.forEach((particle) => {
      particle.life -= delta;
      particle.vy += 380 * delta;
      particle.x += particle.vx * delta;
      particle.y += particle.vy * delta;
    });
  }

  function updatePlayer(delta) {
    if (mode !== "playing") return;
    if (player.invulnerable > 0) player.invulnerable -= delta;
    if (player.celebrate > 0) player.celebrate -= delta;
    if (player.landing > 0) player.landing -= delta;

    const move = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
    if (move !== 0) {
      const targetVelocity = move * player.speed;
      const acceleration = player.grounded ? 3420 : 2700;
      const velocityChange = Math.max(-acceleration * delta, Math.min(acceleration * delta, targetVelocity - player.vx));
      player.vx += velocityChange;
      player.facing = move;
    } else {
      player.vx *= Math.pow(0.001, delta);
    }

    if (jumpQueued && player.grounded) {
      player.vy = -player.jumpPower;
      player.grounded = false;
      jumpQueued = false;
    }

    player.vy += gravity * delta;
    const previousX = player.x;
    let nextX = Math.max(0, Math.min(worldWidth - player.w, player.x + player.vx * delta));
    const gateIsLocked = !gateIsUnlocked();
    if (gateIsLocked && player.vx > 0 && previousX + player.w <= gateX && nextX + player.w > gateX) {
      nextX = gateX - player.w;
    }
    player.x = nextX;
    player.y += player.vy * delta;
    player.grounded = false;

    for (const platform of platforms) {
      const previousBottom = player.y + player.h - player.vy * delta;
      const nextBottom = player.y + player.h;
      if (
        player.vy >= 0 &&
        player.x + player.w > platform.x + 4 &&
        player.x < platform.x + platform.w - 4 &&
        previousBottom <= platform.y + 8 &&
        nextBottom >= platform.y
      ) {
        player.y = platform.y - player.h;
        player.vy = 0;
        if (!player.lastGrounded) player.landing = 0.18;
        player.grounded = true;
      }
    }

    if (player.y > 560) {
      recoverFromFall();
      return;
    }

    for (const spike of spikes) {
      const hit = { x: spike.x + 5, y: spike.y + 8, w: spike.w - 10, h: spike.h - 8 };
      if (player.grounded && rects(player, hit) && loseLife()) return;
    }

    for (const enemy of enemies) {
      if (player.grounded && rects(player, enemy) && loseLife()) return;
    }

    coins.forEach((coin) => {
      if (!coin.collected && rectsTouch(player, { x: coin.x - 8, y: coin.y - 12, w: 16, h: 24 })) {
        coin.collected = true;
        coinTotal += 1;
        player.celebrate = Math.max(player.celebrate, 0.3);
        updateHud();
        createCoinSparkles(coin.x, coin.y);
      }
    });

    for (let index = 0; index < stars.length && mode === "playing"; index += 1) {
      const star = stars[index];
      if (!star.collected && index === collectedStars && rectTouchesPolygon(player, getStarVertices(star, index))) {
        collectStar(star, index);
      }
    }

    updateCheckpoints();

    if (
      gateIsUnlocked() &&
      player.x + player.w >= gateX - 5
    ) {
      showVictory();
    }

    player.anim += delta * (move !== 0 && player.grounded ? 25.2 : 3);
    player.lastGrounded = player.grounded;
  }

  function updateEnemies(delta) {
    if (mode !== "playing") return;
    enemies.forEach((enemy) => {
      const nextX = enemy.x + enemy.vx * enemy.dir * delta;
      if (nextX < enemy.min) {
        enemy.x = enemy.min;
        enemy.dir = 1;
      } else if (nextX + enemy.w > enemy.max) {
        enemy.x = enemy.max - enemy.w;
        enemy.dir = -1;
      } else {
        enemy.x = nextX;
      }
    });
  }

  function showPause() {
    if (mode === "playing") {
      mode = "paused";
      pauseScreen.hidden = false;
    }
  }

  function resume() {
    pauseScreen.hidden = true;
    mode = "playing";
  }

  function showVictory() {
    mode = "victory";
    victoryScreen.hidden = false;
    mobileControls.hidden = true;
    confettiRunning = true;
    startConfetti();
  }

  function drawSky() {
    const gradient = ctx.createLinearGradient(0, 0, 0, 540);
    gradient.addColorStop(0, "#53aaf1");
    gradient.addColorStop(0.68, "#9ad9f3");
    gradient.addColorStop(1, "#bce7ef");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 960, 540);

    ctx.fillStyle = "rgba(255, 246, 190, 0.8)";
    ctx.beginPath();
    ctx.arc(760 - cameraX * 0.03, 82, 38, 0, Math.PI * 2);
    ctx.fill();

    drawCloud(140 - ((cameraX * 0.12) % 1150), 105);
    drawCloud(520 - ((cameraX * 0.09) % 1100), 72);
    drawCloud(930 - ((cameraX * 0.14) % 1200), 125);

    for (let x = 120; x < worldWidth + 300; x += 720) {
      drawMountain(x - cameraX * 0.18, groundY, 280, 220);
      drawHill(x - 100 - cameraX * 0.27, groundY, 300);
    }
  }

  function drawCloud(x, y) {
    ctx.fillStyle = "rgba(238, 252, 255, 0.92)";
    ctx.fillRect(x, y + 16, 86, 24);
    ctx.fillRect(x + 14, y + 6, 24, 34);
    ctx.fillRect(x + 38, y, 30, 40);
    ctx.fillRect(x + 64, y + 10, 22, 30);
  }

  function drawMountain(x, y, w, h) {
    ctx.fillStyle = "#4f7898";
    ctx.beginPath();
    ctx.moveTo(x - w / 2, y + 6);
    ctx.lineTo(x, y - h);
    ctx.lineTo(x + w / 2, y + 6);
    ctx.fill();
    ctx.fillStyle = "#79a8bd";
    ctx.beginPath();
    ctx.moveTo(x - w / 4, y - h * 0.52);
    ctx.lineTo(x, y - h);
    ctx.lineTo(x + w / 5, y - h * 0.48);
    ctx.fill();
  }

  function drawHill(x, y, w) {
    ctx.fillStyle = "#62a85c";
    ctx.beginPath();
    ctx.moveTo(x - w / 2, y + 90);
    ctx.quadraticCurveTo(x, y - 95, x + w / 2, y + 90);
    ctx.fill();
    ctx.fillStyle = "#79bd68";
    ctx.beginPath();
    ctx.moveTo(x - w / 2 + 20, y + 70);
    ctx.quadraticCurveTo(x + 10, y - 35, x + w / 2 - 20, y + 70);
    ctx.fill();
  }

  function drawPlatforms() {
    platforms.forEach((platform) => {
      const sx = platform.x - cameraX;
      if (sx > 960 || sx + platform.w < 0) return;
      ctx.fillStyle = "#5a3d2b";
      ctx.fillRect(sx, platform.y + 8, platform.w, platform.h - 8);
      ctx.fillStyle = "#315d39";
      ctx.fillRect(sx, platform.y + 12, platform.w, platform.h - 12);
      ctx.fillStyle = "#62b94f";
      ctx.fillRect(sx, platform.y, platform.w, 12);
      ctx.fillStyle = "#87d66d";
      ctx.fillRect(sx, platform.y, platform.w, 5);
      ctx.fillStyle = "#3f8d43";
      for (let x = 8; x < platform.w; x += 28) {
        ctx.fillRect(sx + x, platform.y + 12, 12, 5);
      }
    });
  }

  function drawSpike(spike) {
    const x = spike.x - cameraX;
    ctx.fillStyle = "#aebbc2";
    ctx.beginPath();
    ctx.moveTo(x, spike.y + spike.h);
    ctx.lineTo(x + spike.w / 2, spike.y);
    ctx.lineTo(x + spike.w, spike.y + spike.h);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#647985";
    ctx.beginPath();
    ctx.moveTo(x + spike.w / 2, spike.y);
    ctx.lineTo(x + spike.w, spike.y + spike.h);
    ctx.lineTo(x + spike.w * 0.72, spike.y + spike.h);
    ctx.fill();
  }

  function drawEnemy(enemy) {
    const x = enemy.x - cameraX;
    const wobble = reducedMotion ? 0 : Math.sin(elapsed * 8 + enemy.x * 0.01) * 1.5;
    ctx.save();
    ctx.translate(x, enemy.y + wobble);
    ctx.fillStyle = "#6b3a72";
    ctx.fillRect(0, 0, enemy.w, enemy.h);
    ctx.fillStyle = "#f4b9d2";
    ctx.fillRect(6, 7, 24, 12);
    ctx.fillStyle = "#06182b";
    ctx.fillRect(enemy.dir > 0 ? 22 : 8, 10, 5, 5);
    ctx.fillStyle = "#8e4d9b";
    ctx.fillRect(5, 24, 8, 8);
    ctx.fillRect(23, 24, 8, 8);
    ctx.fillStyle = "#f4faff";
    ctx.fillRect(8 + (Math.sin(elapsed * 5) > 0.7 ? 2 : 0), 11, 3, 3);
    ctx.restore();
  }

  function drawCoin(coin) {
    if (coin.collected) return;
    const x = coin.x - cameraX;
    ctx.fillStyle = "#ffd45a";
    ctx.fillRect(x - 8, coin.y - 12, 16, 24);
    ctx.fillStyle = "#fff3a2";
    ctx.fillRect(x - 3, coin.y - 9, 6, 18);
    ctx.fillStyle = "#b86e20";
    ctx.fillRect(x - 8, coin.y - 12, 3, 24);
  }

  function drawStar(star, index) {
    if (star.collected) return;
    const vertices = getStarVertices(star, index);
    ctx.save();
    ctx.beginPath();
    vertices.forEach((point, pointIndex) => {
      const x = point.x - cameraX;
      if (pointIndex === 0) ctx.moveTo(x, point.y); else ctx.lineTo(x, point.y);
    });
    ctx.closePath();
    ctx.fillStyle = "#ffd45a";
    ctx.shadowColor = "#fff4a3";
    ctx.shadowBlur = 14;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#ffb52e";
    ctx.beginPath();
    ctx.arc(star.x + 16 - cameraX, star.y + 16, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawGate() {
    const x = gateX - cameraX;
    const unlocked = gateIsUnlocked();
    ctx.fillStyle = unlocked ? "#3bc4a7" : "#8a5a64";
    ctx.fillRect(x, groundY - 105, 70, 105);
    ctx.fillStyle = unlocked ? "#d3fff6" : "#d9c3c7";
    ctx.fillRect(x + 10, groundY - 95, 50, 95);
    ctx.fillStyle = unlocked ? "#176c86" : "#06182b";
    ctx.fillRect(x + 22, groundY - 82, 26, 82);
    ctx.fillStyle = "#ffd45a";
    ctx.fillRect(x + 31, groundY - 65, 8, 8);
    if (!unlocked) {
      ctx.fillStyle = "#ffd45a";
      ctx.fillRect(x + 27, groundY - 82, 16, 13);
      ctx.fillStyle = "#704c29";
      ctx.fillRect(x + 32, groundY - 77, 6, 8);
    }
  }

  function drawCharacter() {
    if (player.invulnerable > 0 && Math.floor(player.invulnerable * 12) % 2 === 0) return;
    const x = player.x - cameraX;
    const y = player.y;
    ctx.save();
    if (player.facing < 0) {
      ctx.translate(x + player.w, y);
      ctx.scale(-1, 1);
    } else {
      ctx.translate(x, y);
    }

    const running = player.grounded && Math.abs(player.vx) > 20;
    const step = running ? Math.sin(player.anim) : 0;
    const headBob = running ? Math.abs(step) * 1.5 : (player.celebrate > 0 ? Math.sin(elapsed * 14) * 3 : 0);
    const jumpPose = !player.grounded;
    const blink = Math.sin(elapsed * 0.9) > 0.985;
    const landingSquash = player.landing > 0 ? Math.sin((player.landing / 0.18) * Math.PI) * 0.08 : 0;
    ctx.translate(0, player.h);
    ctx.scale(1, 1 - landingSquash);
    ctx.translate(0, -player.h);
    ctx.translate(0, headBob);

    ctx.fillStyle = "#51382f";
    ctx.fillRect(5, 2, 24, 14);
    ctx.fillRect(2, 8, 8, 20);
    ctx.fillRect(24, 8, 8, 20);
    ctx.fillStyle = "#d2a48a";
    ctx.fillRect(8, 8, 18, 18);
    ctx.fillStyle = "#06182b";
    if (blink) {
      ctx.fillRect(12, 15, 4, 1);
      ctx.fillRect(21, 15, 4, 1);
    } else {
      ctx.fillRect(12, 13, 3, 3);
      ctx.fillRect(21, 13, 3, 3);
    }
    ctx.fillStyle = "#183b50";
    ctx.fillRect(9, 11, 8, 2);
    ctx.fillRect(9, 17, 8, 2);
    ctx.fillRect(9, 11, 2, 8);
    ctx.fillRect(15, 11, 2, 8);
    ctx.fillRect(19, 11, 8, 2);
    ctx.fillRect(19, 17, 8, 2);
    ctx.fillRect(19, 11, 2, 8);
    ctx.fillRect(25, 11, 2, 8);
    ctx.fillRect(17, 13, 2, 2);
    ctx.fillStyle = "#35dceb";
    ctx.fillRect(10, 12, 2, 1);
    ctx.fillRect(20, 12, 2, 1);
    ctx.fillStyle = "#8b3e4c";
    if (player.celebrate > 0) {
      ctx.fillRect(15, 19, 2, 3);
      ctx.fillRect(17, 21, 4, 2);
      ctx.fillRect(21, 19, 2, 3);
    } else {
      ctx.fillRect(15, 20, 8, 2);
    }

    ctx.fillStyle = "#e84c72";
    ctx.fillRect(6, 27, 22, 15);
    ctx.fillStyle = "#35dceb";
    ctx.fillRect(9, 27, 16, 5);
    ctx.fillStyle = "#f4c95d";
    ctx.fillRect(13, 32, 8, 5);

    ctx.fillStyle = "#d2a48a";
    if (player.celebrate > 0) {
      ctx.fillRect(1, 20, 5, 12);
      ctx.fillRect(28, 20, 5, 12);
    } else {
      ctx.fillRect(2, jumpPose ? (player.vy < 0 ? 25 : 31) : 30 + step * 2, 5, 11);
      ctx.fillRect(27, jumpPose ? (player.vy < 0 ? 25 : 31) : 30 - step * 2, 5, 11);
    }

    ctx.fillStyle = "#263a64";
    if (jumpPose) {
      ctx.fillRect(6, 40, 9, 8);
      ctx.fillRect(21, 38, 9, 8);
    } else {
      ctx.fillRect(8, 42 + (step > 0 ? 2 : 0), 7, 8 + (step < 0 ? 2 : 0));
      ctx.fillRect(20, 42 + (step < 0 ? 2 : 0), 7, 8 + (step > 0 ? 2 : 0));
    }
    ctx.fillStyle = "#f4faff";
    ctx.fillRect(6, 48 + (step > 0 ? 2 : 0), 11, 4);
    ctx.fillRect(19, 48 + (step < 0 ? 2 : 0), 11, 4);
    ctx.restore();
  }

  function drawDecorations() {
    const scenery = [];
    for (let x = 175; x < worldWidth; x += 310) {
      scenery.push([x, groundY, "#7d4b32"]);
    }
    scenery.forEach(([x, y, trunk]) => {
      const sx = x - cameraX;
      if (sx < -80 || sx > 1040) return;
      ctx.fillStyle = trunk;
      ctx.fillRect(sx, y - 52, 24, 56);
      ctx.fillStyle = "#2f7d4b";
      ctx.fillRect(sx - 22, y - 82, 68, 38);
      ctx.fillStyle = "#54a85a";
      ctx.fillRect(sx - 10, y - 92, 44, 34);
      ctx.fillStyle = "#7dcc72";
      ctx.fillRect(sx, y - 98, 24, 20);
    });

    for (let x = 40; x < worldWidth; x += 130) {
      const sx = x - cameraX;
      if (sx < -20 || sx > 980) continue;
      ctx.fillStyle = "#4e9d55";
      ctx.fillRect(sx, 458, 4, 12);
      ctx.fillStyle = x % 260 === 40 ? "#f7d56a" : "#ef91b9";
      ctx.fillRect(sx - 4, 454, 12, 8);
    }
  }

  function drawTreeGrounding() {
    ctx.fillStyle = "rgba(12, 31, 35, 0.42)";
    for (let x = 175; x < worldWidth; x += 310) {
      const sx = x - cameraX;
      if (sx < -80 || sx > 1040) continue;
      ctx.fillRect(sx - 8, groundY - 4, 40, 4);
    }
  }

  function drawParticles() {
    particles.forEach((particle) => {
      const x = particle.x - cameraX;
      ctx.fillStyle = "#ffe879";
      ctx.fillRect(x, particle.y, particle.size, particle.size);
    });
  }

  function render() {
    ctx.clearRect(0, 0, 960, 540);
    drawSky();
    drawDecorations();
    drawPlatforms();
    drawTreeGrounding();
    spikes.forEach(drawSpike);
    enemies.forEach(drawEnemy);
    coins.forEach(drawCoin);
    stars.forEach(drawStar);
    drawGate();
    drawCharacter();
    drawParticles();
  }

  function update(delta) {
    elapsed += delta;
    updatePlayer(delta);
    updateEnemies(delta);
    cameraX += ((player.x - 390) - cameraX) * Math.min(1, delta * 4);
    cameraX = Math.max(0, Math.min(worldWidth - 960, cameraX));
  }

  function loop(now) {
    const delta = Math.min((now - lastTime) / 1000, 0.033);
    lastTime = now;
    if (mode === "playing") update(delta);
    if (mode !== "welcome") updateParticles(delta);
    render();
    requestAnimationFrame(loop);
  }

  function startConfetti() {
    const confettiCanvas = game.querySelector("[data-confetti-canvas]");
    const confettiCtx = confettiCanvas.getContext("2d");
    confetti = Array.from({ length: 90 }, () => ({
      x: Math.random() * 960,
      y: Math.random() * -540,
      vx: (Math.random() - 0.5) * 45,
      vy: 80 + Math.random() * 140,
      color: ["#ffd45a", "#35dceb", "#ef91b9", "#77d66b", "#f4faff"][Math.floor(Math.random() * 5)],
      size: 4 + Math.random() * 7
    }));

    function confettiLoop() {
      if (!confettiRunning) return;
      confettiCtx.clearRect(0, 0, 960, 540);
      confetti.forEach((piece) => {
        if (!reducedMotion) {
          piece.x += piece.vx / 60;
          piece.y += piece.vy / 60;
          if (piece.y > 540) piece.y = -20;
        }
        confettiCtx.fillStyle = piece.color;
        confettiCtx.fillRect(piece.x, piece.y, piece.size, piece.size * 0.55);
      });
      requestAnimationFrame(confettiLoop);
    }
    confettiLoop();
  }

  function keyAction(event, pressed) {
    const key = event.key.toLowerCase();
    if (["arrowleft", "arrowright", "arrowup", " ", "a", "d", "w", "escape"].includes(key)) {
      event.preventDefault();
    }
    if (key === "arrowleft" || key === "a") keys.left = pressed;
    if (key === "arrowright" || key === "d") keys.right = pressed;
    if (key === "arrowup" || key === "w" || key === " ") {
      if (pressed && !keys.jump) jumpQueued = true;
      keys.jump = pressed;
    }
    if (key === "escape" && pressed) {
      if (mode === "playing") showPause();
      else if (mode === "paused") resume();
    }
  }

  window.addEventListener("keydown", (event) => keyAction(event, true));
  window.addEventListener("keyup", (event) => keyAction(event, false));

  game.querySelector("[data-play]").addEventListener("click", startPlaying);
  game.querySelector("[data-story-continue]").addEventListener("click", continueStory);
  game.querySelector("[data-pause]").addEventListener("click", showPause);
  game.querySelector("[data-resume]").addEventListener("click", resume);

  game.querySelectorAll("[data-restart]").forEach((button) => {
    button.addEventListener("click", () => {
      confettiRunning = false;
      resetGame();
      victoryScreen.hidden = true;
      gameoverScreen.hidden = true;
      pauseScreen.hidden = true;
      storyPopup.hidden = true;
      hud.hidden = false;
      mobileControls.hidden = false;
      mode = "playing";
    });
  });

  const bindTouch = (selector, property) => {
    const button = game.querySelector(selector);
    if (!button) return;
    const down = (event) => {
      event.preventDefault();
      if (!keys[property] && property === "jump") jumpQueued = true;
      keys[property] = true;
    };
    const up = (event) => {
      event.preventDefault();
      keys[property] = false;
    };
    button.addEventListener("pointerdown", down);
    button.addEventListener("pointerup", up);
    button.addEventListener("pointerleave", up);
    button.addEventListener("pointercancel", up);
  };

  bindTouch("[data-touch-left]", "left");
  bindTouch("[data-touch-right]", "right");
  bindTouch("[data-touch-jump]", "jump");

  window.addEventListener("blur", () => {
    keys.left = false;
    keys.right = false;
    keys.jump = false;
  });

  updateHud();
  requestAnimationFrame(loop);
})();
