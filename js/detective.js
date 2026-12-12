(function () {
  "use strict";

  const game = document.querySelector("[data-adventure-game]");
  if (!game) {
    return;
  }

  const element = (selector) => document.querySelector(selector);
  const worldHost = element("[data-voxel-world]");
  const worldError = element("[data-world-error]");
  const journeyScreen = element("[data-journey-screen]");
  const missionScreen = element("[data-mission-screen]");
  const solvedScreen = element("[data-solved-screen]");
  const clueScreen = element("[data-clue-screen]");
  const notebook = element("[data-notebook]");
  const notebookToggle = element("[data-notebook-toggle]");
  const mobileControls = element("[data-mobile-controls]");
  const worldMessage = element("[data-world-message]");
  const interactionPrompt = element("[data-interaction-prompt]");
  const gameState = element("[data-game-state] span");
  const audioButton = element("[data-music-toggle]");
  const audioLabel = element("[data-music-label]");
  const clueCount = element("[data-clue-count]");
  const notebookCount = element("[data-notebook-count]");
  const notebookList = element("[data-notebook-list]");
  const locationName = element("[data-location-name]");
  const clueIndex = element("[data-clue-index]");
  const clueTitle = element("[data-clue-title]");
  const clueDescription = element("[data-clue-description]");

  const clues = [
    {
      id: "school",
      title: "School days",
      description: "Duyghu studied at Secondary School No. 7 in Nakhchivan. Her educational journey began there."
    },
    {
      id: "piano",
      title: "A musical note",
      description: "Duyghu has 7 years of piano experience. Music has always been an important part of her life."
    },
    {
      id: "exam",
      title: "A big achievement",
      description: "Duyghu’s DİM score is 656.5 points. This achievement represents an important step in her educational journey."
    },
    {
      id: "computer",
      title: "A field of discovery",
      description: "Duyghu is currently studying Computer Engineering at ADA University."
    },
    {
      id: "future",
      title: "A future in AI",
      description: "Duyghu dreams of becoming an AI Manager and building a successful career at SOCAR."
    }
  ];

  const colors = {
    navy: 0x06182b,
    deep: 0x0b243b,
    blue: 0x10324e,
    mid: 0x16415f,
    cyan: 0x35dceb,
    aqua: 0x00e5d4,
    light: 0xb8ccda,
    white: 0xf4faff,
    purple: 0x8c6bdb,
    lavender: 0xc3b0ff,
    green: 0x43c98b,
    emerald: 0x176b62,
    gold: 0xffc857,
    coral: 0xff7c85,
    pink: 0xff78b8,
    hair: 0x51382f,
    hairLight: 0x704b39,
    skin: 0xb8ccda
  };
  const THREE = window.THREE;
  let renderer;

  const failWorld = (message) => {
    const text = element("[data-world-error-message]");
    if (text) {
      text.textContent = message;
    }
    worldError.hidden = false;
  };

  if (!THREE) {
    failWorld("Three.js could not be loaded. Check your connection and reload the page.");
    return;
  }

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(colors.navy);
  scene.fog = new THREE.Fog(colors.navy, 62, 120);
  let activeSceneGroup = null;

  const camera = new THREE.OrthographicCamera(-20, 20, 20, -20, 0.1, 140);
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    worldHost.appendChild(renderer.domElement);
  } catch (error) {
    console.error("Could not initialize the Three.js renderer.", error);
    failWorld("This browser could not create a WebGL renderer. Try a browser with WebGL enabled.");
    return;
  }

  const geometryCache = new Map();
  const materialCache = new Map();
  const colliders = [];
  const interactables = [];
  const particles = [];
  const foundClues = new Set();
  const viewedClues = new Set();
  const heldKeys = new Set();
  const playerPosition = new THREE.Vector3(0, 0, 0);
  const matrixHelper = new THREE.Object3D();
  const bounds = { minX: -16.1, maxX: 16.1, minZ: -10.7, maxZ: 10.6 };
  const clock = new THREE.Clock();
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let player;
  let parts;
  let currentInteraction = null;
  let activeClue = null;
  let gameStarted = false;
  let notebookOpen = false;
  let gamePhase = "journey";
  let elapsed = 0;
  let actionTime = 1;
  let messageTimeout;
  let jumpHeight = 0;
  let jumpVelocity = 0;
  let musicEnabled = true;
  let audioContext;
  let masterGain;
  let musicTimer;
  let musicStep = 0;
  let ambientVoices = [];

  const getGeometry = (width, height, depth) => {
    const key = `${width}|${height}|${depth}`;
    if (!geometryCache.has(key)) {
      geometryCache.set(key, new THREE.BoxGeometry(width, height, depth));
    }
    return geometryCache.get(key);
  };

  const getMaterial = (color, options = {}) => {
    const emissive = options.emissive || 0;
    const intensity = options.emissiveIntensity || 0;
    const opacity = options.opacity === undefined ? 1 : options.opacity;
    const metalness = options.metalness === undefined ? 0.08 : options.metalness;
    const roughness = options.roughness === undefined ? 0.72 : options.roughness;
    const key = `${color}|${emissive}|${intensity}|${opacity}|${metalness}|${roughness}`;
    if (!materialCache.has(key)) {
      materialCache.set(key, new THREE.MeshStandardMaterial({
        color,
        emissive,
        emissiveIntensity: intensity,
        opacity,
        transparent: opacity < 1,
        metalness,
        roughness
      }));
    }
    return materialCache.get(key);
  };

  const block = (x, y, z, width, height, depth, color, options = {}) => {
    const mesh = new THREE.Mesh(getGeometry(width, height, depth), getMaterial(color, options));
    mesh.position.set(x, y, z);
    mesh.castShadow = options.castShadow !== false;
    mesh.receiveShadow = options.receiveShadow !== false;
    (options.parent || activeSceneGroup || scene).add(mesh);
    if (options.blocking) {
      colliders.push({ x, z, halfX: width / 2, halfZ: depth / 2 });
    }
    return mesh;
  };

  const pointLight = (x, y, z, color, intensity, distance) => {
    const light = new THREE.PointLight(color, intensity, distance, 2);
    light.position.set(x, y, z);
    (activeSceneGroup || scene).add(light);
    return light;
  };

  const cylinder = (x, y, z, radiusTop, radiusBottom, height, color, segments = 8) => {
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments),
      getMaterial(color, { metalness: 0.42, roughness: 0.38 })
    );
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    (activeSceneGroup || scene).add(mesh);
    return mesh;
  };

  const textPanel = (x, y, z, width, height, lines, color = "#F4FAFF") => {
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = 256;
    const context = canvas.getContext("2d");
    if (!context) {
      return;
    }
    context.fillStyle = color;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.font = "700 64px Segoe UI, Arial, sans-serif";
    context.fillText(lines[0], 256, lines.length > 1 ? 92 : 128, 480);
    if (lines[1]) {
      context.font = "600 38px Segoe UI, Arial, sans-serif";
      context.fillText(lines[1], 256, 174, 480);
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      new THREE.MeshBasicMaterial({ map: texture, transparent: true, side: THREE.DoubleSide })
    );
    mesh.position.set(x, y, z);
    mesh.rotation.y = Math.PI;
    if (activeSceneGroup && activeSceneGroup.scale.x < 0) {
      mesh.scale.x = -1;
    }
    (activeSceneGroup || scene).add(mesh);
    return mesh;
  };

  const floor = (centerX, centerZ, width, depth, baseColor, accentColor) => {
    const tiles = new THREE.InstancedMesh(
      getGeometry(0.99, 0.16, 0.99),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.94 }),
      width * depth
    );
    let index = 0;
    for (let x = 0; x < width; x += 1) {
      for (let z = 0; z < depth; z += 1) {
        matrixHelper.position.set(
          centerX + x - (width - 1) / 2,
          -0.08,
          centerZ + z - (depth - 1) / 2
        );
        matrixHelper.updateMatrix();
        tiles.setMatrixAt(index, matrixHelper.matrix);
        tiles.setColorAt(index, new THREE.Color((x + z) % 4 === 0 ? accentColor : baseColor));
        index += 1;
      }
    }
    tiles.instanceMatrix.needsUpdate = true;
    tiles.receiveShadow = true;
    scene.add(tiles);
  };

  const wallX = (x, startZ, endZ) => {
    const length = endZ - startZ;
    const center = (startZ + endZ) / 2;
    block(x, 2.45, center, 0.72, 4.9, length, colors.deep, { blocking: true });
    block(x, 4.95, center, 0.82, 0.18, length, colors.mid, { emissive: colors.cyan, emissiveIntensity: 0.08 });
    block(x, 0.2, center, 0.78, 0.4, length, colors.blue, { emissive: colors.aqua, emissiveIntensity: 0.025 });
  };

  const wallZ = (z, startX, endX) => {
    const length = endX - startX;
    const center = (startX + endX) / 2;
    block(center, 2.45, z, length, 4.9, 0.72, colors.deep, { blocking: true });
    block(center, 4.95, z, length, 0.18, 0.82, colors.mid, { emissive: colors.cyan, emissiveIntensity: 0.08 });
    block(center, 0.2, z, length, 0.4, 0.78, colors.blue, { emissive: colors.aqua, emissiveIntensity: 0.025 });
  };

  const addDesk = (x, z, width, depth, tint = colors.mid) => {
    block(x, 0.83, z, width, 0.24, depth, tint, { emissive: colors.cyan, emissiveIntensity: 0.025 });
    block(x - width * 0.38, 0.38, z, 0.18, 0.72, depth * 0.8, colors.deep);
    block(x + width * 0.38, 0.38, z, 0.18, 0.72, depth * 0.8, colors.deep);
    block(x, 0.46, z, width * 0.45, 0.12, depth * 0.7, colors.blue);
  };

  const addShelf = (x, z, width, height) => {
    block(x, height / 2, z, width, height, 0.62, colors.deep);
    for (let y = 0.55; y < height; y += 0.94) {
      block(x, y, z - 0.36, width + 0.14, 0.14, 0.82, colors.mid);
    }
    const bookColors = [colors.cyan, colors.purple, colors.gold, colors.green, colors.coral];
    for (let row = 0; row < 3; row += 1) {
      for (let index = 0; index < 5; index += 1) {
        block(
          x - width * 0.39 + index * width * 0.18,
          0.94 + row * 0.94,
          z - 0.42,
          0.18,
          0.5 + (index % 2) * 0.16,
          0.22,
          bookColors[(index + row) % bookColors.length],
          { emissive: index % 3 === 0 ? colors.cyan : 0, emissiveIntensity: 0.035 }
        );
      }
    }
  };

  const addInteractable = (id, label, x, z, action, options = {}) => {
    interactables.push({
      id,
      label,
      x: activeSceneGroup && activeSceneGroup.scale.x < 0 ? -x : x,
      z,
      action,
      dynamicLabel: options.dynamicLabel || null
    });
  };

  const addBook = (x, y, z, color = colors.cyan) => {
    block(x, y, z, 0.42, 0.18, 0.48, colors.light);
    block(x - 0.05, y + 0.09, z, 0.15, 0.21, 0.51, color, { emissive: colors.cyan, emissiveIntensity: 0.12 });
    block(x + 0.09, y + 0.1, z - 0.02, 0.025, 0.13, 0.52, colors.aqua);
  };

  const addPlant = (x, z, foliage = colors.green) => {
    block(x, 0.34, z, 0.58, 0.64, 0.58, colors.purple);
    block(x, 0.7, z, 0.66, 0.12, 0.66, colors.lavender);
    block(x, 1.2, z, 0.32, 0.9, 0.32, colors.hairLight);
    block(x, 1.72, z, 0.82, 0.65, 0.78, foliage, { emissive: foliage, emissiveIntensity: 0.05 });
    block(x - 0.38, 1.56, z + 0.12, 0.42, 0.42, 0.4, foliage);
    block(x + 0.35, 1.9, z - 0.1, 0.4, 0.44, 0.42, foliage);
  };

  const addDeskLamp = (x, z, color = colors.gold) => {
    block(x, 1.03, z, 0.13, 0.08, 0.13, colors.deep);
    block(x, 1.47, z, 0.09, 0.82, 0.09, colors.light);
    const arm = block(x + 0.27, 1.82, z, 0.62, 0.09, 0.09, colors.light);
    arm.rotation.z = -0.55;
    block(x + 0.49, 1.63, z, 0.48, 0.28, 0.42, color, {
      emissive: color,
      emissiveIntensity: 0.5
    });
    pointLight(x + 0.4, 1.65, z - 0.2, color, 0.8, 4.5);
  };

  const addWindow = (x, z) => {
    block(x, 3.25, z, 3.2, 1.65, 0.16, colors.deep);
    block(x, 3.25, z - 0.1, 2.88, 1.34, 0.08, colors.blue, {
      emissive: colors.cyan,
      emissiveIntensity: 0.16
    });
    block(x, 3.25, z - 0.16, 0.09, 1.37, 0.06, colors.cyan, { emissive: colors.aqua, emissiveIntensity: 0.28 });
    block(x, 3.25, z - 0.17, 2.94, 0.09, 0.06, colors.cyan, { emissive: colors.aqua, emissiveIntensity: 0.28 });
  };

  const buildPianoStation = () => {
    block(-11, 0.035, 6.3, 9.2, 0.05, 7.1, colors.purple, {
      opacity: 0.28,
      emissive: colors.purple,
      emissiveIntensity: 0.12,
      castShadow: false,
      receiveShadow: false
    });
    addShelf(-15.1, 8.6, 2.2, 2.6);
    block(-11, 0.38, 6.2, 3.55, 0.42, 1.85, colors.deep);
    block(-11, 0.93, 6.1, 3.55, 0.82, 1.72, colors.navy);
    block(-11, 1.38, 6.1, 3.78, 0.16, 1.9, colors.lavender);
    block(-11, 1.49, 5.31, 3.15, 0.1, 0.25, colors.gold);
    for (let key = 0; key < 22; key += 1) {
      const keyX = -12.54 + key * 0.147;
      block(keyX, 1.55, 5.28, 0.136, 0.14, 0.46, colors.white);
      if (key < 21 && key % 7 !== 2 && key % 7 !== 6) {
        block(keyX + 0.072, 1.64, 5.03, 0.078, 0.13, 0.22, colors.navy);
      }
    }
    const openLid = block(-11, 2.12, 6.85, 3.2, 0.12, 1.32, colors.purple);
    openLid.rotation.x = -0.48;
    block(-12.42, 0.43, 6.86, 0.14, 0.82, 0.14, colors.deep);
    block(-9.58, 0.43, 6.86, 0.14, 0.82, 0.14, colors.deep);
    block(-11, 0.48, 3.55, 1.55, 0.18, 0.72, colors.deep);
    block(-11.58, 0.25, 3.55, 0.12, 0.42, 0.12, colors.blue);
    block(-10.42, 0.25, 3.55, 0.12, 0.42, 0.12, colors.blue);
    block(-11, 1.75, 7.25, 0.15, 0.38, 0.12, colors.gold);
    block(-11, 2.02, 7.25, 0.92, 0.58, 0.1, colors.light);
    block(-11, 2.04, 7.18, 0.72, 0.38, 0.04, colors.white);
    addDeskLamp(-13.1, 6.2, colors.gold);
    addPlant(-7.3, 8.8, colors.green);
    pointLight(-11, 3.1, 6, colors.pink, 1.7, 9);
    addInteractable("piano", "Play the piano", -11, 3.92, () => collectClue("piano"), {
      dynamicLabel: () => (foundClues.has("piano") ? null : "Play the piano")
    });
  };

  const buildStudyStation = () => {
    block(0, 0.035, 6.3, 10.1, 0.05, 7.1, colors.blue, {
      opacity: 0.22,
      emissive: colors.cyan,
      emissiveIntensity: 0.08,
      castShadow: false,
      receiveShadow: false
    });
    addPlant(-4.3, 7.5, colors.green);
    addShelf(4.3, 8.8, 2.15, 2.9);
    block(0, 2.5, 9.78, 4.45, 2.4, 0.25, colors.coral, { emissive: colors.gold, emissiveIntensity: 0.08 });
    block(0, 2.5, 9.59, 4.08, 2.05, 0.12, colors.emerald);
    block(-0.82, 2.52, 9.5, 1.1, 0.11, 0.08, colors.light);
    block(0.82, 2.5, 9.5, 0.12, 1.03, 0.08, colors.light);
    block(0, 2.98, 9.5, 2.02, 0.1, 0.08, colors.light);
    block(0, 0.88, 5.52, 5.2, 0.24, 1.82, colors.coral);
    block(-1.88, 0.4, 5.52, 0.2, 0.82, 1.52, colors.deep);
    block(1.88, 0.4, 5.52, 0.2, 0.82, 1.52, colors.deep);
    addBook(-0.8, 1.08, 5.42, colors.pink);
    addBook(-0.36, 1.22, 5.39, colors.cyan);
    addBook(0.12, 1.08, 5.42, colors.green);
    block(1.15, 1.03, 5.34, 0.9, 0.05, 0.62, colors.white);
    block(1.15, 1.07, 5.34, 0.035, 0.02, 0.52, colors.light);
    block(1.15, 1.07, 5.34, 0.76, 0.02, 0.035, colors.light);
    [colors.gold, colors.pink, colors.green].forEach((color, index) => {
      const pencil = block(-1.7 + index * 0.15, 1.22, 5.5, 0.08, 0.48, 0.08, color);
      pencil.rotation.z = (index - 1) * 0.08;
    });
    addDeskLamp(2.05, 5.7, colors.gold);
    block(0, 0.52, 3.82, 1.1, 1.0, 0.66, colors.purple);
    block(0, 1.12, 3.82, 1.2, 0.14, 0.75, colors.lavender);
    addInteractable("school", "School books and notebooks", 0, 3.54, () => collectClue("school"), {
      dynamicLabel: () => (foundClues.has("school") ? null : "School books and notebooks")
    });
    pointLight(0, 3.2, 6.2, colors.cyan, 1.5, 8);
  };

  const buildAchievementStation = () => {
    block(11, 0.035, 6.3, 9.2, 0.05, 7.1, colors.purple, {
      opacity: 0.28,
      emissive: colors.pink,
      emissiveIntensity: 0.1,
      castShadow: false,
      receiveShadow: false
    });
    addShelf(15.1, 8.6, 2.2, 2.6);
    block(9.1, 0.58, 5.75, 1.8, 1.16, 1.34, colors.deep);
    block(9.1, 1.2, 5.75, 1.95, 0.18, 1.46, colors.gold, { emissive: colors.gold, emissiveIntensity: 0.18 });
    cylinder(9.1, 1.98, 5.75, 0.42, 0.23, 0.82, colors.gold, 8);
    cylinder(9.1, 1.54, 5.75, 0.11, 0.11, 0.18, colors.gold, 8);
    block(8.7, 2.03, 5.75, 0.12, 0.52, 0.15, colors.gold);
    block(9.5, 2.03, 5.75, 0.12, 0.52, 0.15, colors.gold);
    block(9.1, 2.45, 5.75, 0.34, 0.16, 0.15, colors.gold);
    block(12.75, 0.58, 6.0, 2.05, 1.16, 1.24, colors.purple);
    block(12.75, 2.35, 8.95, 2.3, 1.7, 0.22, colors.gold);
    block(12.75, 2.35, 8.78, 2.03, 1.42, 0.08, colors.light);
    block(12.75, 2.82, 8.71, 1.35, 0.12, 0.06, colors.blue);
    block(12.75, 2.5, 8.71, 1.45, 0.06, 0.06, colors.coral);
    block(12.75, 2.17, 8.71, 1.28, 0.06, 0.06, colors.cyan);
    cylinder(13.35, 1.9, 8.7, 0.19, 0.19, 0.08, colors.coral, 8);
    block(13.35, 1.57, 8.7, 0.08, 0.45, 0.07, colors.coral);
    block(10.9, 0.45, 8.1, 0.92, 0.9, 0.4, colors.deep);
    block(10.9, 1.05, 8.1, 1.08, 0.16, 0.5, colors.gold);
    cylinder(10.9, 1.54, 8.1, 0.25, 0.18, 0.52, colors.gold, 8);
    block(10.9, 1.54, 8.1, 0.18, 0.58, 0.18, colors.gold);
    const ribbon = block(10.9, 1.45, 8.43, 0.42, 0.24, 0.08, colors.coral);
    ribbon.rotation.z = -0.55;
    block(10.9, 0.28, 3.78, 1.1, 0.5, 0.7, colors.deep);
    addInteractable("exam", "Read the DİM certificate", 11, 3.58, () => collectClue("exam"), {
      dynamicLabel: () => (foundClues.has("exam") ? null : "Read the DİM certificate")
    });
    pointLight(11, 3.2, 6.5, colors.gold, 1.8, 9);
  };

  const buildUniversityStation = () => {
    block(-10, 0.035, -6.3, 12.2, 0.05, 7.1, colors.blue, {
      opacity: 0.24,
      emissive: colors.cyan,
      emissiveIntensity: 0.08,
      castShadow: false,
      receiveShadow: false
    });
    addShelf(-15, -8.7, 2.2, 2.7);
    block(-10, 0.88, -7.45, 5.4, 0.24, 1.8, colors.coral);
    block(-11.88, 0.4, -7.45, 0.2, 0.82, 1.48, colors.deep);
    block(-8.12, 0.4, -7.45, 0.2, 0.82, 1.48, colors.deep);
    block(-10, 1.65, -8.15, 1.75, 1.3, 0.2, colors.purple);
    block(-10, 1.66, -8.3, 1.48, 1.02, 0.08, colors.blue, {
      emissive: colors.cyan,
      emissiveIntensity: 0.45
    });
    textPanel(-10, 1.66, -8.36, 1.1, 0.67, ["ADA", "UNIVERSITY"]);
    block(-10, 1.05, -7.35, 1.98, 0.12, 0.72, colors.deep);
    for (let row = 0; row < 2; row += 1) {
      for (let key = 0; key < 9; key += 1) {
        block(-10.77 + key * 0.19, 1.13, -7.55 + row * 0.18, 0.1, 0.035, 0.08, key % 3 ? colors.cyan : colors.pink);
      }
    }
    block(-12.35, 1.03, -7.1, 0.82, 0.08, 0.82, colors.purple);
    const graduationCap = block(-12.35, 1.12, -7.1, 0.95, 0.1, 0.95, colors.navy);
    graduationCap.rotation.y = Math.PI / 4;
    block(-12.02, 1.07, -7.02, 0.07, 0.42, 0.07, colors.gold);
    addBook(-8.2, 1.02, -7.42, colors.green);
    addBook(-8.2, 1.24, -7.42, colors.coral);
    addDeskLamp(-8.45, -7.25, colors.cyan);
    block(-10, 0.54, -5.38, 1.2, 1.05, 0.7, colors.purple);
    block(-10, 1.15, -5.38, 1.32, 0.14, 0.76, colors.lavender);
    addInteractable("computer", "ADA university laptop and books", -10, -3.75, () => collectClue("computer"), {
      dynamicLabel: () => (foundClues.has("computer") ? null : "ADA university laptop and books")
    });
    pointLight(-10, 3.1, -6.2, colors.cyan, 1.55, 8);
  };

  const buildCareerStation = () => {
    block(10, 0.035, -6.3, 12.2, 0.05, 7.1, colors.emerald, {
      opacity: 0.2,
      emissive: colors.aqua,
      emissiveIntensity: 0.08,
      castShadow: false,
      receiveShadow: false
    });
    addPlant(15.1, -8.6, colors.green);
    block(8.1, 0.88, -7.55, 4.9, 0.24, 1.78, colors.light);
    block(6.38, 0.4, -7.55, 0.18, 0.82, 1.5, colors.deep);
    block(9.82, 0.4, -7.55, 0.18, 0.82, 1.5, colors.deep);
    block(8.1, 1.64, -8.12, 1.72, 1.26, 0.2, colors.purple);
    block(8.1, 1.65, -8.28, 1.46, 1.0, 0.08, colors.blue, {
      emissive: colors.cyan,
      emissiveIntensity: 0.46
    });
    textPanel(8.1, 1.65, -8.34, 1.1, 0.65, ["AI", "SOCAR"]);
    block(8.1, 1.05, -7.4, 1.92, 0.12, 0.7, colors.deep);
    for (let index = 0; index < 8; index += 1) {
      block(7.46 + index * 0.18, 1.13, -7.6, 0.1, 0.035, 0.08, index % 2 ? colors.cyan : colors.gold);
    }
    block(10.25, 0.38, -7.2, 0.5, 0.72, 0.5, colors.purple);
    block(10.25, 0.8, -7.2, 0.65, 0.12, 0.65, colors.gold);
    block(8.1, 0.55, -5.52, 1.35, 1.05, 0.68, colors.blue);
    block(8.1, 1.16, -5.52, 1.46, 0.14, 0.76, colors.cyan);

    block(13.3, 0.26, -6.35, 2.3, 0.48, 1.2, colors.emerald);
    block(12.55, 0.94, -6.35, 0.2, 1.14, 0.2, colors.purple);
    block(14.05, 0.94, -6.35, 0.2, 1.14, 0.2, colors.purple);
    block(13.3, 1.58, -6.35, 1.88, 0.2, 0.24, colors.gold);
    const pumpBeam = block(13.2, 2.02, -6.35, 2.32, 0.2, 0.28, colors.gold);
    pumpBeam.rotation.z = -0.13;
    block(12.11, 1.77, -6.35, 0.28, 0.72, 0.46, colors.coral);
    block(12.11, 1.33, -6.35, 0.12, 0.66, 0.12, colors.gold);
    cylinder(13.3, 1.61, -6.35, 0.2, 0.2, 0.2, colors.cyan, 8);
    addInteractable("future", "Inspect the AI and SOCAR workstation", 10, -3.65, () => collectClue("future"), {
      dynamicLabel: () => (foundClues.has("future") ? null : "Inspect the AI and SOCAR workstation")
    });
    pointLight(10, 3.1, -6.3, colors.aqua, 1.8, 9);
  };

  const buildWorld = () => {
    scene.add(new THREE.HemisphereLight(0xc9e7ff, colors.deep, 2.5));
    const keyLight = new THREE.DirectionalLight(0xe4f7ff, 3.1);
    keyLight.position.set(-11, 25, -18);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.left = -24;
    keyLight.shadow.camera.right = 24;
    keyLight.shadow.camera.top = 20;
    keyLight.shadow.camera.bottom = -20;
    keyLight.shadow.bias = -0.00025;
    keyLight.shadow.normalBias = 0.025;
    scene.add(keyLight);

    floor(0, 0, 34, 24, 0x102e4b, 0x16415f);
    block(0, -0.44, 0, 34.8, 0.7, 24.8, colors.deep);
    wallX(-17, -12, 12);
    wallX(17, -12, 12);
    wallZ(11.8, -17, 17);

    [-11, 0, 11].forEach(addWindow);
    block(-5.8, 1.25, 6.55, 0.46, 2.5, 7.3, colors.deep, { blocking: true });
    block(-5.8, 2.55, 6.55, 0.55, 0.16, 7.5, colors.cyan, { emissive: colors.aqua, emissiveIntensity: 0.62 });
    block(5.8, 1.25, 6.55, 0.46, 2.5, 7.3, colors.deep, { blocking: true });
    block(5.8, 2.55, 6.55, 0.55, 0.16, 7.5, colors.cyan, { emissive: colors.aqua, emissiveIntensity: 0.62 });
    const partitionZ = (z, startX, endX) => {
      const length = endX - startX;
      const center = (startX + endX) / 2;
      block(center, 1.1, z, length, 2.2, 0.42, colors.deep, { blocking: true });
      block(center, 2.25, z, length + 0.12, 0.15, 0.54, colors.cyan, {
        emissive: colors.aqua,
        emissiveIntensity: 0.62
      });
    };
    [[-17, -12.8], [-9.2, -1.7], [1.7, 9.2], [12.8, 17]].forEach(([start, end]) => partitionZ(1.5, start, end));
    block(0, 1.08, -6.225, 0.46, 2.16, 7.95, colors.deep, { blocking: true });
    block(0, 2.2, -6.225, 0.56, 0.15, 8.1, colors.cyan, { emissive: colors.aqua, emissiveIntensity: 0.62 });
    [[-17, -2.1], [2.1, 17]].forEach(([start, end]) => {
      const length = end - start;
      const center = (start + end) / 2;
      block(center, 0.8, -11.8, length, 1.6, 0.42, colors.deep);
      block(center, 1.64, -11.8, length + 0.12, 0.15, 0.54, colors.cyan, {
        emissive: colors.aqua,
        emissiveIntensity: 0.62
      });
    });

    [-17, 17].forEach((x) => {
      block(x, 4.45, 0, 0.5, 0.15, 22.8, colors.cyan, { emissive: colors.aqua, emissiveIntensity: 0.58 });
      block(x, 0.16, 0, 0.5, 0.22, 23.2, colors.cyan, { emissive: colors.aqua, emissiveIntensity: 0.35 });
    });
    block(0, 4.45, 11.8, 33.6, 0.15, 0.5, colors.cyan, { emissive: colors.aqua, emissiveIntensity: 0.58 });
    block(0, 0.15, -11.8, 4.2, 0.2, 0.5, colors.aqua, { emissive: colors.aqua, emissiveIntensity: 0.8 });
    for (let step = 0; step < 4; step += 1) {
      block(0, -0.2 - step * 0.16, -12.5 - step * 0.58, 4.2, 0.18, 0.72, colors.cyan, {
        emissive: colors.aqua,
        emissiveIntensity: 0.55
      });
    }

    pointLight(-11, 4.1, 6.2, colors.pink, 1.6, 10);
    pointLight(0, 4.2, 6.2, colors.cyan, 1.8, 10);
    pointLight(11, 4.1, 6.2, colors.gold, 1.7, 10);
    pointLight(-10, 3.6, -6.3, colors.cyan, 1.55, 9);
    pointLight(10, 3.6, -6.3, colors.aqua, 1.7, 9);

    const buildMirroredStation = (builder) => {
      activeSceneGroup = new THREE.Group();
      activeSceneGroup.scale.x = -1;
      scene.add(activeSceneGroup);
      builder();
      activeSceneGroup = null;
    };

    buildMirroredStation(buildPianoStation);
    buildStudyStation();
    buildMirroredStation(buildAchievementStation);
    buildMirroredStation(buildUniversityStation);
    buildMirroredStation(buildCareerStation);
    buildParticles();
    parts = buildPlayer();
  };

  const buildPlayer = () => {
    player = new THREE.Group();
    player.position.copy(playerPosition);
    player.scale.setScalar(1.25);
    scene.add(player);
    camera.position.set(0, 35, -50);
    camera.lookAt(0, 0, 0);
    const body = new THREE.Group();
    player.add(body);
    block(0, 1.35, 0, 0.88, 1.02, 0.5, 0x0a2035, { parent: body });
    block(0, 1.48, -0.27, 0.14, 0.78, 0.08, colors.cyan, {
      parent: body,
      emissive: colors.aqua,
      emissiveIntensity: 0.16
    });
    block(-0.24, 1.73, -0.29, 0.22, 0.44, 0.08, colors.mid, { parent: body });
    block(0.24, 1.73, -0.29, 0.22, 0.44, 0.08, colors.mid, { parent: body });
    block(0, 1.58, -0.33, 0.1, 0.12, 0.08, colors.aqua, { parent: body, emissive: colors.aqua, emissiveIntensity: 0.55 });

    const head = new THREE.Group();
    head.position.y = 2.16;
    body.add(head);
    block(0, 0, 0, 0.76, 0.76, 0.7, colors.skin, { parent: head });
    block(-0.16, 0.05, -0.37, 0.11, 0.12, 0.065, colors.navy, { parent: head });
    block(0.16, 0.05, -0.37, 0.11, 0.12, 0.065, colors.navy, { parent: head });
    block(0, -0.07, -0.4, 0.12, 0.13, 0.08, colors.mid, { parent: head });
    block(0, -0.22, -0.38, 0.19, 0.045, 0.055, colors.navy, { parent: head });

    const curls = [
      [-0.28, 0.34, 0.02, 0.25, 0.23, 0.75, colors.hair],
      [-0.02, 0.39, 0.02, 0.32, 0.2, 0.76, colors.hairLight],
      [0.24, 0.34, 0.03, 0.26, 0.24, 0.75, colors.hair],
      [-0.4, 0.08, 0.01, 0.18, 0.28, 0.68, colors.hairLight],
      [0.4, 0.08, 0.01, 0.18, 0.28, 0.68, colors.hair],
      [-0.42, -0.18, 0.03, 0.2, 0.24, 0.64, colors.hair],
      [0.42, -0.18, 0.03, 0.2, 0.24, 0.64, colors.hairLight],
      [-0.36, -0.38, 0.05, 0.22, 0.23, 0.58, colors.hairLight],
      [0.35, -0.4, 0.05, 0.23, 0.25, 0.59, colors.hair],
      [-0.5, 0.24, 0.02, 0.15, 0.17, 0.54, colors.hair],
      [0.5, 0.24, 0.02, 0.15, 0.17, 0.54, colors.hairLight]
    ];
    curls.forEach(([x, y, z, width, height, depth, color]) => {
      block(x, y, z, width, height, depth, color, { parent: head });
    });
    block(0, 0.46, 0.08, 0.83, 0.1, 0.82, colors.deep, { parent: head });
    block(0, 0.4, -0.15, 0.87, 0.11, 0.73, colors.aqua, {
      parent: head,
      emissive: colors.aqua,
      emissiveIntensity: 0.13
    });

    const leftArm = new THREE.Group();
    leftArm.position.set(-0.53, 1.74, 0);
    body.add(leftArm);
    block(0, -0.39, 0, 0.27, 0.72, 0.31, colors.mid, { parent: leftArm });
    block(0, -0.78, -0.02, 0.25, 0.2, 0.26, colors.skin, { parent: leftArm });

    const rightArm = new THREE.Group();
    rightArm.position.set(0.53, 1.74, 0);
    body.add(rightArm);
    block(0, -0.39, 0, 0.27, 0.72, 0.31, colors.mid, { parent: rightArm });
    block(0, -0.78, -0.02, 0.25, 0.2, 0.26, colors.skin, { parent: rightArm });
    block(0.08, -0.87, -0.28, 0.56, 0.075, 0.075, colors.cyan, { parent: rightArm, emissive: colors.aqua, emissiveIntensity: 0.65 });
    block(0.08, -0.6, -0.28, 0.56, 0.075, 0.075, colors.cyan, { parent: rightArm, emissive: colors.aqua, emissiveIntensity: 0.65 });
    block(-0.16, -0.74, -0.28, 0.075, 0.27, 0.075, colors.aqua, { parent: rightArm, emissive: colors.aqua, emissiveIntensity: 0.65 });
    block(0.32, -0.74, -0.28, 0.075, 0.27, 0.075, colors.aqua, { parent: rightArm, emissive: colors.aqua, emissiveIntensity: 0.65 });
    block(0.08, -1.06, -0.28, 0.08, 0.34, 0.08, colors.cyan, { parent: rightArm, emissive: colors.aqua, emissiveIntensity: 0.48 });
    block(0.08, -0.91, -0.32, 0.29, 0.29, 0.07, colors.cyan, {
      parent: rightArm,
      opacity: 0.26,
      emissive: colors.cyan,
      emissiveIntensity: 0.5
    });

    const leftLeg = new THREE.Group();
    leftLeg.position.set(-0.23, 0.88, 0);
    body.add(leftLeg);
    block(0, -0.38, 0, 0.32, 0.76, 0.34, colors.navy, { parent: leftLeg });
    block(0, -0.75, -0.08, 0.34, 0.18, 0.48, colors.cyan, { parent: leftLeg });

    const rightLeg = new THREE.Group();
    rightLeg.position.set(0.23, 0.88, 0);
    body.add(rightLeg);
    block(0, -0.38, 0, 0.32, 0.76, 0.34, colors.navy, { parent: rightLeg });
    block(0, -0.75, -0.08, 0.34, 0.18, 0.48, colors.cyan, { parent: rightLeg });

    return { body, head, leftArm, rightArm, leftLeg, rightLeg };
  };

  const buildParticles = () => {
    const tones = [colors.cyan, colors.aqua, colors.mid, colors.light];
    for (let index = 0; index < 46; index += 1) {
      const x = (Math.sin(index * 17.31) * 0.5 + 0.5) * 50 - 25;
      const z = (Math.cos(index * 11.17) * 0.5 + 0.5) * 42 - 20;
      const y = 5.7 + (index % 5) * 1.35;
      const size = 0.08 + (index % 4) * 0.035;
      const color = tones[index % tones.length];
      const cube = block(x, y, z, size, size, size, color, {
        emissive: color,
        emissiveIntensity: index % 3 === 0 ? 0.62 : 0.18,
        castShadow: false,
        receiveShadow: false
      });
      particles.push({ cube, y, phase: index * 0.7, drift: 0.09 + (index % 5) * 0.015 });
    }
  };

  const showMessage = (text, duration = 2600) => {
    worldMessage.textContent = text;
    worldMessage.classList.add("is-visible");
    window.clearTimeout(messageTimeout);
    messageTimeout = window.setTimeout(() => worldMessage.classList.remove("is-visible"), duration);
  };

  const playTone = (frequency, duration = 0.5, level = 0.018, delay = 0, endFrequency = frequency, waveform = "sine") => {
    if (!audioContext || !musicEnabled) {
      return;
    }
    const start = audioContext.currentTime + delay;
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = waveform;
    oscillator.frequency.setValueAtTime(frequency, start);
    if (endFrequency !== frequency) {
      oscillator.frequency.exponentialRampToValueAtTime(endFrequency, start + duration);
    }
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(level, start + Math.min(0.055, duration * 0.2));
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain);
    gain.connect(masterGain);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.025);
  };

  const playEffect = (type) => {
    if (!audioContext || !musicEnabled) {
      return;
    }
    if (type === "transition") {
      playTone(392, 0.32, 0.018, 0, 523.25);
      playTone(587.33, 0.44, 0.012, 0.1, 440);
    } else if (type === "collect") {
      playTone(523.25, 0.38, 0.018, 0, 659.25);
      playTone(783.99, 0.52, 0.012, 0.08, 659.25);
    } else if (type === "solve") {
      [392, 523.25, 659.25].forEach((frequency, index) => {
        playTone(frequency, 1.1, 0.015, index * 0.12);
      });
    }
  };

  const stopMusic = () => {
    window.clearInterval(musicTimer);
    musicTimer = undefined;
    if (!audioContext) {
      return;
    }
    const now = audioContext.currentTime;
    ambientVoices.forEach(({ oscillator, gain }) => {
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(0.0001, now, 0.16);
      oscillator.stop(now + 0.8);
    });
    ambientVoices = [];
  };

  const startMusic = () => {
    if (!audioContext || !musicEnabled || ambientVoices.length) {
      return;
    }
    const now = audioContext.currentTime;
    [55, 82.41, 110, 164.81].forEach((frequency, index) => {
      const oscillator = audioContext.createOscillator();
      const gain = audioContext.createGain();
      oscillator.type = index === 0 ? "triangle" : "sine";
      oscillator.frequency.setValueAtTime(frequency, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(index === 0 ? 0.004 : 0.0026, now + 2.6);
      oscillator.connect(gain);
      gain.connect(masterGain);
      oscillator.start(now);
      ambientVoices.push({ oscillator, gain });
    });
    const notes = [220, 261.63, 196, 293.66, 246.94, 174.61];
    musicTimer = window.setInterval(() => {
      if (musicEnabled) {
        const note = notes[musicStep % notes.length];
        playTone(note, 2.4, 0.0045);
        musicStep += 1;
      }
    }, 3650);
  };

  const initializeAudio = () => {
    const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextConstructor) {
      showMessage("Web Audio is not supported in this browser.");
      return;
    }
    if (!audioContext) {
      audioContext = new AudioContextConstructor();
      masterGain = audioContext.createGain();
      masterGain.gain.setValueAtTime(musicEnabled ? 0.62 : 0.0001, audioContext.currentTime);
      masterGain.connect(audioContext.destination);
    }
    if (audioContext.state === "suspended") {
      audioContext.resume().catch(() => {
        showMessage("Audio could not start. You can continue playing with music off.");
      });
    }
    if (musicEnabled) {
      startMusic();
    }
  };

  const toggleMusic = () => {
    musicEnabled = !musicEnabled;
    audioButton.setAttribute("aria-pressed", String(musicEnabled));
    audioButton.setAttribute("aria-label", musicEnabled ? "Turn music off" : "Turn music on");
    audioLabel.textContent = `MUSIC ${musicEnabled ? "ON" : "OFF"}`;
    if (musicEnabled) {
      initializeAudio();
      if (masterGain) {
        masterGain.gain.setTargetAtTime(0.62, audioContext.currentTime, 0.06);
      }
    } else {
      stopMusic();
      if (masterGain) {
        masterGain.gain.setTargetAtTime(0.0001, audioContext.currentTime, 0.04);
      }
    }
  };

  const updateNotebook = () => {
    notebookList.replaceChildren();
    clues.forEach((clue) => {
      const entry = document.createElement("li");
      const title = document.createElement("h3");
      const description = document.createElement("p");
      const discovered = foundClues.has(clue.id);
      entry.className = `notebook-entry${discovered ? "" : " is-locked"}`;
      title.textContent = discovered ? clue.title : "Undiscovered record";
      description.textContent = discovered
        ? clue.description
        : "Find and examine an object to recover this record.";
      entry.append(title, description);
      notebookList.appendChild(entry);
    });
    clueCount.textContent = String(foundClues.size);
    notebookCount.textContent = String(foundClues.size);
    element(".clue-counter").setAttribute("aria-label", `${foundClues.size} of 5 clues discovered`);
    notebookToggle.textContent = `▤ NOTEBOOK ${foundClues.size}/5`;
  };

  const setNotebookOpen = (open) => {
    notebookOpen = open;
    notebook.hidden = !open;
    notebookToggle.setAttribute("aria-expanded", String(open));
    if (open) {
      updateNotebook();
      element("[data-notebook-close]").focus({ preventScroll: true });
    }
  };

  const animateInteraction = () => {
    actionTime = 0;
  };

  const collectClue = (id) => {
    const clue = clues.find((item) => item.id === id);
    if (!clue || foundClues.has(id)) {
      showMessage("This clue is already recorded in your notebook.");
      return;
    }
    foundClues.add(id);
    updateNotebook();
    playEffect("collect");
    animateInteraction();
    activeClue = clue;
    viewedClues.add(clue.id);
    clueIndex.textContent = `CLUE ${clues.indexOf(clue) + 1} OF ${clues.length} · ${foundClues.size}/${clues.length} DISCOVERED`;
    clueTitle.textContent = clue.title;
    clueDescription.textContent = clue.description;
    clueScreen.hidden = false;
    notebookToggle.disabled = true;
    heldKeys.clear();
    element("[data-clue-close]").focus({ preventScroll: true });
  };

  const completeMission = () => {
    gamePhase = "solved";
    gameStarted = false;
    heldKeys.clear();
    solvedScreen.hidden = false;
    notebook.hidden = true;
    notebookOpen = false;
    notebookToggle.setAttribute("aria-expanded", "false");
    gameState.textContent = "MISSION COMPLETED";
    playEffect("solve");
  };

  const closeCluePanel = () => {
    if (!activeClue) {
      return;
    }
    activeClue = null;
    clueScreen.hidden = true;
    notebookToggle.disabled = false;
    if (foundClues.size === clues.length && viewedClues.size === clues.length) {
      completeMission();
      element("[data-explore-again]").focus({ preventScroll: true });
      return;
    }
    element("[data-touch-interact]").focus({ preventScroll: true });
  };

  const blockedByUi = () => notebookOpen || activeClue !== null || gamePhase === "solved";

  const jump = () => {
    if (gameStarted && !blockedByUi() && jumpHeight === 0) {
      jumpVelocity = 5.8;
    }
  };

  const nearbyInteractable = () => {
    let nearest = null;
    let distance = Infinity;
    interactables.forEach((item) => {
      if (item.dynamicLabel && item.dynamicLabel() === null) {
        return;
      }
      const nextDistance = Math.hypot(playerPosition.x - item.x, playerPosition.z - item.z);
      if (nextDistance < distance) {
        nearest = item;
        distance = nextDistance;
      }
    });
    return distance <= 2.5 ? nearest : null;
  };

  const refreshPrompt = () => {
    if (!gameStarted || blockedByUi()) {
      interactionPrompt.hidden = true;
      currentInteraction = null;
      return;
    }
    currentInteraction = nearbyInteractable();
    if (!currentInteraction) {
      interactionPrompt.hidden = true;
      return;
    }
    const label = currentInteraction.dynamicLabel
      ? currentInteraction.dynamicLabel()
      : currentInteraction.label;
    element("[data-interaction-name]").textContent = label;
    interactionPrompt.hidden = false;
  };

  const interact = () => {
    if (!gameStarted || blockedByUi()) {
      return;
    }
    initializeAudio();
    refreshPrompt();
    if (!currentInteraction) {
      showMessage("Move closer to an object to interact.");
      return;
    }
    animateInteraction();
    currentInteraction.action();
  };

  const blocked = (x, z) => {
    if (x < bounds.minX || x > bounds.maxX || z < bounds.minZ || z > bounds.maxZ) {
      return true;
    }
    for (const obstacle of colliders) {
      if (
        Math.abs(x - obstacle.x) < obstacle.halfX + 0.34 &&
        Math.abs(z - obstacle.z) < obstacle.halfZ + 0.34
      ) {
        return true;
      }
    }
    return false;
  };

  const movePlayer = (delta) => {
    if (!gameStarted || blockedByUi()) {
      return;
    }
    const left = heldKeys.has("a") || heldKeys.has("arrowleft");
    const right = heldKeys.has("d") || heldKeys.has("arrowright");
    const forward = heldKeys.has("w") || heldKeys.has("arrowup");
    const back = heldKeys.has("s") || heldKeys.has("arrowdown");
    // The fixed camera maps world -X to screen-right and world +Z to screen-up.
    let dx = Number(left) - Number(right);
    let dz = Number(forward) - Number(back);
    if (dx || dz) {
      const length = Math.hypot(dx, dz);
      dx /= length;
      dz /= length;
      const speed = 5.1;
      const x = playerPosition.x + dx * speed * delta;
      const z = playerPosition.z + dz * speed * delta;
      if (!blocked(x, playerPosition.z)) {
        playerPosition.x = x;
      }
      if (!blocked(playerPosition.x, z)) {
        playerPosition.z = z;
      }
      const targetRotation = Math.atan2(-dx, -dz);
      const turn = ((targetRotation - player.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
      player.rotation.y += turn * Math.min(1, delta * 10);
      const step = reducedMotion ? 0 : Math.sin(elapsed * 13.5) * 0.48;
      parts.leftLeg.rotation.x = step;
      parts.rightLeg.rotation.x = -step;
      parts.leftArm.rotation.x = -step * 0.62;
      parts.rightArm.rotation.x = step * 0.58;
      parts.body.position.y = reducedMotion ? 0 : Math.sin(elapsed * 12) * 0.035;
    } else {
      parts.leftLeg.rotation.x *= Math.max(0, 1 - delta * 8);
      parts.rightLeg.rotation.x *= Math.max(0, 1 - delta * 8);
      parts.body.position.y *= Math.max(0, 1 - delta * 8);
    }
    jumpVelocity -= 15 * delta;
    jumpHeight = Math.max(0, jumpHeight + jumpVelocity * delta);
    if (jumpHeight === 0) {
      jumpVelocity = 0;
    }
    player.position.x = playerPosition.x;
    player.position.z = playerPosition.z;
    player.position.y = jumpHeight;
  };

  const animateCharacter = (delta) => {
    if (heldKeys.size) {
      return;
    }
    player.position.y = jumpHeight + (reducedMotion || heldKeys.size ? 0 : Math.sin(elapsed * 1.7) * 0.025);
    parts.head.rotation.y = reducedMotion ? 0 : Math.sin(elapsed * 0.9) * 0.03;
    parts.leftLeg.rotation.x *= Math.max(0, 1 - delta * 8);
    parts.rightLeg.rotation.x *= Math.max(0, 1 - delta * 8);
    if (actionTime < 0.72) {
      actionTime += delta;
      parts.rightArm.rotation.x = reducedMotion
        ? -0.95
        : -0.95 * Math.sin(Math.min(1, actionTime / 0.72) * Math.PI);
      if (reducedMotion) {
        actionTime = 1;
      }
    } else {
      parts.leftArm.rotation.x *= Math.max(0, 1 - delta * 8);
      parts.rightArm.rotation.x *= Math.max(0, 1 - delta * 8);
    }
  };

  const regionName = () => {
    if (playerPosition.z > 1.5) {
      if (playerPosition.x < -5.8) {
        return "ACHIEVEMENT GALLERY";
      }
      if (playerPosition.x > 5.8) {
        return "PIANO ROOM";
      }
      return "STUDY AREA";
    }
    if (playerPosition.z < -2.25) {
      return playerPosition.x < 0 ? "FUTURE CAREER" : "UNIVERSITY LIFE";
    }
    return "INVESTIGATION HUB";
  };

  const resize = () => {
    const width = Math.max(1, worldHost.clientWidth);
    const height = Math.max(1, worldHost.clientHeight);
    renderer.setSize(width, height, false);
    const aspect = width / height;
    const viewHeight = Math.max(22, 34 / aspect);
    camera.left = -viewHeight * aspect / 2;
    camera.right = viewHeight * aspect / 2;
    camera.top = viewHeight / 2;
    camera.bottom = -viewHeight / 2;
    camera.updateProjectionMatrix();
  };

  const animate = () => {
    requestAnimationFrame(animate);
    const delta = Math.min(clock.getDelta(), 0.045);
    elapsed += delta;
    movePlayer(delta);
    animateCharacter(delta);
    particles.forEach((particle) => {
      particle.cube.position.y = particle.y + (reducedMotion ? 0 : Math.sin(elapsed * 0.55 + particle.phase) * particle.drift);
      if (!reducedMotion) {
        particle.cube.rotation.y += delta * 0.22;
      }
    });
    locationName.textContent = regionName();
    refreshPrompt();
    renderer.render(scene, camera);
  };

  const transitionScreen = (current, next) => {
    current.classList.add("is-leaving");
    window.setTimeout(() => {
      current.hidden = true;
      current.classList.remove("is-leaving");
      next.hidden = false;
      next.classList.add("is-entering");
      requestAnimationFrame(() => next.classList.remove("is-entering"));
    }, 420);
  };

  const startInvestigation = () => {
    gamePhase = "playing";
    gameStarted = true;
    notebookToggle.hidden = false;
    mobileControls.hidden = false;
    gameState.textContent = "INVESTIGATION ACTIVE";
    initializeAudio();
    playEffect("transition");
    missionScreen.classList.add("is-leaving");
    window.setTimeout(() => {
      missionScreen.hidden = true;
      missionScreen.classList.remove("is-leaving");
    }, 420);
  };

  const resetGame = () => {
    gamePhase = "journey";
    gameStarted = false;
    heldKeys.clear();
    foundClues.clear();
    viewedClues.clear();
    activeClue = null;
    jumpHeight = 0;
    jumpVelocity = 0;
    notebookOpen = false;
    notebook.hidden = true;
    clueScreen.hidden = true;
    notebookToggle.hidden = true;
    notebookToggle.disabled = false;
    notebookToggle.setAttribute("aria-expanded", "false");
    solvedScreen.hidden = true;
    missionScreen.hidden = true;
    journeyScreen.hidden = false;
    mobileControls.hidden = true;
    gameState.textContent = "AWAITING INVESTIGATOR";
    playerPosition.set(0, 0, 0);
    player.position.copy(playerPosition);
    player.rotation.set(0, 0, 0);
    updateNotebook();
  };

  const registerEvents = () => {
    element("[data-journey-next]").addEventListener("click", () => {
      initializeAudio();
      playEffect("transition");
      gamePhase = "mission";
      transitionScreen(journeyScreen, missionScreen);
    });
    element("[data-start-investigation]").addEventListener("click", startInvestigation);
    element("[data-explore-again]").addEventListener("click", () => {
      initializeAudio();
      playEffect("transition");
      resetGame();
    });
    audioButton.addEventListener("click", toggleMusic);
    notebookToggle.addEventListener("click", () => {
      initializeAudio();
      setNotebookOpen(!notebookOpen);
    });
    element("[data-notebook-close]").addEventListener("click", () => {
      setNotebookOpen(false);
      notebookToggle.focus({ preventScroll: true });
    });
    window.addEventListener("keydown", (event) => {
      const key = event.key.toLowerCase();
      if (event.target instanceof HTMLElement && event.target.matches("input, textarea")) {
        return;
      }
      if (event.code === "Space") {
        if (gameStarted && !blockedByUi()) {
          event.preventDefault();
          if (!event.repeat) {
            jump();
          }
        }
        return;
      }
      if (key === "escape") {
        if (activeClue) {
          closeCluePanel();
        } else if (notebookOpen) {
          setNotebookOpen(false);
          notebookToggle.focus({ preventScroll: true });
        }
        return;
      }
      if (!gameStarted || blockedByUi()) {
        return;
      }
      if (key === "e") {
        event.preventDefault();
        interact();
      } else if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(key)) {
        event.preventDefault();
        initializeAudio();
        heldKeys.add(key);
      }
    });
    window.addEventListener("keyup", (event) => heldKeys.delete(event.key.toLowerCase()));
    window.addEventListener("blur", () => heldKeys.clear());
    document.querySelectorAll("[data-move]").forEach((button) => {
      const keyByDirection = { forward: "w", back: "s", left: "a", right: "d" };
      const release = () => heldKeys.delete(keyByDirection[button.dataset.move]);
      button.addEventListener("pointerdown", (event) => {
        event.preventDefault();
        initializeAudio();
        heldKeys.add(keyByDirection[button.dataset.move]);
        button.setPointerCapture(event.pointerId);
      });
      button.addEventListener("pointerup", release);
      button.addEventListener("pointercancel", release);
      button.addEventListener("lostpointercapture", release);
      button.addEventListener("pointerleave", (event) => {
        if (event.buttons === 0) {
          release();
        }
      });
    });
    element("[data-touch-interact]").addEventListener("click", interact);
    element("[data-jump]").addEventListener("click", jump);
    clueScreen.querySelectorAll("[data-clue-close]").forEach((button) => {
      button.addEventListener("click", closeCluePanel);
    });
  };

  buildWorld();
  const resizeObserver = "ResizeObserver" in window ? new ResizeObserver(resize) : null;
  if (resizeObserver) {
    resizeObserver.observe(worldHost);
  } else {
    window.addEventListener("resize", resize);
  }
  updateNotebook();
  audioButton.setAttribute("aria-pressed", "true");
  registerEvents();
  resize();
  animate();
}());
