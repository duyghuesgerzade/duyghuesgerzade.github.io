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
  scene.fog = new THREE.Fog(colors.navy, 34, 78);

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
  const clueMarkers = new Map();
  const particles = [];
  const foundClues = new Set();
  const heldKeys = new Set();
  const playerPosition = new THREE.Vector3(0, 0, 7.4);
  const matrixHelper = new THREE.Object3D();
  const bounds = { minX: -17.25, maxX: 17.25, minZ: -22.25, maxZ: 11.25 };
  const clock = new THREE.Clock();
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let player;
  let parts;
  let currentInteraction = null;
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
    (options.parent || scene).add(mesh);
    if (options.blocking) {
      colliders.push({ x, z, halfX: width / 2, halfZ: depth / 2 });
    }
    return mesh;
  };

  const pointLight = (x, y, z, color, intensity, distance) => {
    const light = new THREE.PointLight(color, intensity, distance, 2);
    light.position.set(x, y, z);
    scene.add(light);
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
    scene.add(mesh);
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
    scene.add(mesh);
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

  const addPillar = (x, z) => {
    block(x, 2.4, z, 0.8, 4.8, 0.8, colors.deep);
    block(x, 4.65, z, 0.9, 0.22, 0.9, colors.mid, { emissive: colors.cyan, emissiveIntensity: 0.12 });
    block(x, 0.32, z, 0.88, 0.22, 0.88, colors.blue, { emissive: colors.aqua, emissiveIntensity: 0.08 });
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
      x,
      z,
      action,
      marker: options.marker || null,
      dynamicLabel: options.dynamicLabel || null
    });
  };

  const marker = (id, x, y, z, color = colors.aqua) => {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.userData.baseY = y;
    scene.add(group);
    block(0, 0.42, 0, 0.24, 0.24, 0.24, color, {
      parent: group,
      emissive: color,
      emissiveIntensity: 0.8
    });
    block(0, 0.72, 0, 0.13, 0.13, 0.13, colors.cyan, {
      parent: group,
      emissive: colors.cyan,
      emissiveIntensity: 0.9
    });
    clueMarkers.set(id, group);
    return group;
  };

  const addBook = (x, y, z, color = colors.cyan) => {
    block(x, y, z, 0.42, 0.18, 0.48, colors.light);
    block(x - 0.05, y + 0.09, z, 0.15, 0.21, 0.51, color, { emissive: colors.cyan, emissiveIntensity: 0.12 });
    block(x + 0.09, y + 0.1, z - 0.02, 0.025, 0.13, 0.52, colors.aqua);
  };

  const createDoor = (x, z, orientation, width) => {
    const group = new THREE.Group();
    const height = 3.9;
    const thickness = 0.42;
    let panel;
    if (orientation === "x") {
      group.position.set(x, 0, z - width / 2);
      panel = new THREE.Mesh(
        getGeometry(thickness, height, width),
        getMaterial(colors.deep, { emissive: colors.cyan, emissiveIntensity: 0.035, metalness: 0.28 })
      );
      panel.position.set(0, height / 2, width / 2);
      group.add(panel);
      block(0, height / 2, 0.18, 0.11, height - 0.18, 0.13, colors.cyan, {
        parent: group,
        emissive: colors.aqua,
        emissiveIntensity: 0.4
      });
      block(0, height - 0.2, width / 2, 0.11, 0.11, width - 0.16, colors.cyan, {
        parent: group,
        emissive: colors.aqua,
        emissiveIntensity: 0.35
      });
    } else {
      group.position.set(x - width / 2, 0, z);
      panel = new THREE.Mesh(
        getGeometry(width, height, thickness),
        getMaterial(colors.deep, { emissive: colors.cyan, emissiveIntensity: 0.04, metalness: 0.28 })
      );
      panel.position.set(width / 2, height / 2, 0);
      group.add(panel);
      block(width / 2, height - 0.2, 0, width - 0.16, 0.11, 0.11, colors.cyan, {
        parent: group,
        emissive: colors.aqua,
        emissiveIntensity: 0.35
      });
      block(0.18, height / 2, 0, 0.11, height - 0.18, 0.11, colors.cyan, {
        parent: group,
        emissive: colors.aqua,
        emissiveIntensity: 0.4
      });
    }
    const plate = new THREE.Mesh(
      getGeometry(0.34, 0.52, 0.12),
      getMaterial(colors.aqua, {
        emissive: colors.aqua,
        emissiveIntensity: 0.62
      })
    );
    if (orientation === "x") {
      plate.position.set(-0.25, 1.85, width * 0.68);
    } else {
      plate.position.set(width * 0.68, 1.85, -0.25);
    }
    group.add(plate);
    scene.add(group);
    group.rotation.y = orientation === "x" ? -Math.PI * 0.48 : Math.PI * 0.48;
  };

  const buildLibrary = () => {
    addShelf(-15, -9.4, 4.2, 3.6);
    addShelf(-9.5, -9.4, 3.8, 3.6);
    addShelf(-17, 7.6, 2.5, 3.1);
    addDesk(-12.2, -4.7, 2.15, 1.2, colors.purple);
    addBook(-12.48, 1.01, -4.7, colors.coral);
    addBook(-11.98, 1.2, -4.73, colors.green);
    block(-12.85, 0.98, -4.64, 0.42, 0.08, 0.55, colors.lavender);
    block(-12.85, 1.03, -4.64, 0.32, 0.025, 0.43, colors.light);
    [colors.gold, colors.pink, colors.green].forEach((color, index) => {
      const pencil = block(-11.72 + index * 0.15, 1.18, -4.53, 0.09, 0.52, 0.09, color);
      pencil.rotation.z = (index - 1) * 0.08;
      block(-11.72 + index * 0.15, 1.46, -4.53, 0.09, 0.08, 0.09, colors.light);
    });

    block(-15.3, 2.15, -6.02, 2.15, 1.55, 0.16, colors.purple);
    block(-15.3, 2.15, -6.12, 1.91, 1.31, 0.08, colors.emerald);
    const seven = block(-15.3, 1.87, -6.18, 0.12, 0.58, 0.07, colors.cyan);
    seven.rotation.z = 0.55;
    textPanel(-15.3, 2.62, -6.18, 1.72, 0.3, ["SCHOOL NO. 7"]);

    const schoolMarker = marker("school", -12.2, 1.55, -4.7, colors.pink);
    addInteractable("school", "School books and notebooks", -12.2, -3.2, () => collectClue("school"), {
      marker: schoolMarker,
      dynamicLabel: () => (foundClues.has("school") ? null : "School books and notebooks")
    });

    addDesk(-12.8, 2, 3.8, 1.8);
    block(-12.8, 1.06, 2, 0.34, 0.25, 0.32, colors.cyan, { emissive: colors.aqua, emissiveIntensity: 0.25 });
    block(-17.2, 0.48, -1.2, 0.48, 0.9, 0.48, colors.mid);
  };

  const buildHeadquarters = () => {
    addDesk(0, 1.7, 4.8, 2, colors.blue);
    block(0, 1.1, 0.7, 1.05, 0.34, 0.68, colors.purple, { emissive: colors.cyan, emissiveIntensity: 0.08 });
    block(0, 1.35, 0.7, 0.55, 0.11, 0.33, colors.green, { emissive: colors.green, emissiveIntensity: 0.65 });

    const seatColors = [colors.purple, colors.coral, colors.green, colors.gold, colors.blue];
    let seatIndex = 0;
    for (let x = -4; x <= 4; x += 2) {
      block(x, 0.55, -4.1, 1.1, 1.1, 0.72, seatColors[seatIndex]);
      block(x, 1.18, -4.1, 1.18, 0.14, 0.8, seatIndex % 2 ? colors.lavender : colors.cyan);
      seatIndex += 1;
    }
    block(3.4, 0.28, -5.2, 2.55, 0.3, 0.92, colors.purple);
    block(3.4, 0.92, -5.2, 2.45, 1.02, 0.8, colors.deep);
    block(3.4, 1.48, -5.2, 2.68, 0.14, 0.98, colors.lavender);
    block(3.4, 1.34, -5.63, 2.3, 0.16, 0.1, colors.gold);
    for (let index = 0; index < 14; index += 1) {
      const keyX = 2.38 + index * 0.157;
      block(keyX, 1.62, -5.43, 0.145, 0.12, 0.38, colors.white);
      if (index < 13 && index % 7 !== 2 && index % 7 !== 6) {
        block(keyX + 0.075, 1.72, -5.22, 0.085, 0.12, 0.2, colors.navy);
      }
    }
    block(3.4, 1.78, -4.82, 0.16, 0.48, 0.16, colors.blue);
    block(3.4, 2.03, -4.85, 1.04, 0.62, 0.14, colors.gold);
    block(3.4, 2.03, -4.94, 0.72, 0.38, 0.06, colors.light);
    textPanel(3.4, 2.03, -4.98, 0.65, 0.28, ["SONATA"], "#10324E");
    block(3.4, 0.48, -3.76, 1.35, 0.16, 0.66, colors.deep);
    block(2.87, 0.25, -3.76, 0.12, 0.35, 0.12, colors.mid);
    block(3.93, 0.25, -3.76, 0.12, 0.35, 0.12, colors.mid);
    const pianoMarker = marker("piano", 3.4, 2.38, -5.2);
    addInteractable("piano", "Play the piano", 3.4, -7.2, () => collectClue("piano"), {
      marker: pianoMarker,
      dynamicLabel: () => (foundClues.has("piano") ? null : "Play the piano")
    });

    block(-4.4, 2.65, -11.12, 3.4, 2.2, 0.34, colors.purple, { emissive: colors.cyan, emissiveIntensity: 0.07 });
    block(-4.4, 2.65, -11.32, 3.1, 1.84, 0.08, colors.emerald);
    textPanel(-4.4, 2.65, -11.38, 2.6, 1.2, ["CASE MAP", "INVESTIGATION"]);
    for (let index = 0; index < 6; index += 1) {
      block(-5.55 + index * 0.46, 2.1 + (index % 2) * 0.42, -11.4, 0.18, 0.15, 0.08, index % 2 ? colors.gold : colors.pink, {
        emissive: index % 2 ? colors.gold : colors.pink,
        emissiveIntensity: 0.28
      });
    }
    block(0, 1.65, -10.62, 2.1, 2, 0.28, colors.purple);
    block(0, 1.65, -10.79, 1.82, 1.72, 0.08, colors.light);
    block(0, 2.4, -10.85, 1.48, 0.12, 0.06, colors.gold);
    textPanel(0, 1.91, -10.86, 1.5, 0.76, ["DİM SCORE", "656.5"], "#0B243B");
    const medalSeal = cylinder(-0.63, 1.16, -10.88, 0.16, 0.16, 0.08, colors.gold, 10);
    medalSeal.rotation.x = Math.PI / 2;
    block(-0.63, 0.95, -10.86, 0.12, 0.27, 0.06, colors.coral);

    block(2.15, 0.36, -10.1, 1.05, 0.68, 0.95, colors.purple);
    block(2.15, 0.78, -10.1, 0.75, 0.16, 0.7, colors.gold);
    cylinder(2.15, 1.24, -10.1, 0.36, 0.19, 0.62, colors.gold, 8);
    cylinder(2.15, 0.91, -10.1, 0.1, 0.1, 0.14, colors.gold, 8);
    block(1.82, 1.28, -10.1, 0.11, 0.34, 0.12, colors.gold);
    block(2.48, 1.28, -10.1, 0.11, 0.34, 0.12, colors.gold);
    const examMarker = marker("exam", 0, 2.8, -10.62, colors.gold);
    addInteractable("exam", "Read the DİM certificate", 0, -12.1, () => collectClue("exam"), {
      marker: examMarker,
      dynamicLabel: () => (foundClues.has("exam") ? null : "Read the DİM certificate")
    });

    addDesk(-3.5, 5.2, 2.1, 1.4, colors.purple);
    block(-3.5, 1.35, 5.2, 0.42, 0.44, 0.36, colors.green, { emissive: colors.aqua, emissiveIntensity: 0.28 });
    block(0, 0.8, -8.25, 1.7, 1.6, 0.5, colors.purple);
    block(-0.55, 1.65, -8.25, 0.1, 0.1, 0.1, colors.gold, { emissive: colors.gold, emissiveIntensity: 0.5 });
  };

  const buildComputerRoom = () => {
    [-16, -12, -8].forEach((z, index) => {
      const rackColor = [colors.blue, colors.emerald, colors.purple][index];
      block(15.1, 1.7, z, 2.3, 3.4, 1.15, rackColor);
      for (let shelf = 0; shelf < 3; shelf += 1) {
        block(15.1, 2.55 - shelf * 0.78, z - 0.61, 2.04, 0.12, 0.08, shelf % 2 ? colors.lavender : colors.cyan);
        for (let light = 0; light < 5; light += 1) {
          block(14.38 + light * 0.36, 2.23 - shelf * 0.78, z - 0.66, 0.08, 0.08, 0.06, light % 2 ? colors.green : colors.gold, {
            emissive: light % 2 ? colors.green : colors.gold,
            emissiveIntensity: 0.5
          });
        }
      }
    });

    addDesk(12.4, -2.2, 4.5, 1.65);
    block(12.4, 1.52, -2.55, 1.5, 1.15, 0.28, colors.purple);
    block(12.4, 1.55, -2.72, 1.22, 0.86, 0.08, colors.blue, { emissive: colors.cyan, emissiveIntensity: 0.32 });
    textPanel(12.4, 1.55, -2.77, 0.98, 0.56, ["ADA", "ENGINEERING"], "#F4FAFF");
    block(12.4, 1.02, -1.88, 1.72, 0.12, 0.72, colors.deep);
    for (let row = 0; row < 2; row += 1) {
      for (let key = 0; key < 8; key += 1) {
        block(11.82 + key * 0.165, 1.1, -2.05 + row * 0.18, 0.095, 0.035, 0.08, key % 3 ? colors.cyan : colors.pink);
      }
    }

    block(10.7, 1.02, -2.0, 0.82, 0.1, 0.82, colors.purple);
    const graduationCap = block(10.7, 1.1, -2.0, 0.9, 0.08, 0.9, colors.navy);
    graduationCap.rotation.y = Math.PI / 4;
    block(11.04, 1.04, -1.9, 0.07, 0.43, 0.07, colors.gold);
    addBook(14.0, 1.02, -2.4, colors.green);
    addBook(14.0, 1.24, -2.4, colors.coral);

    const terminalMarker = marker("computer", 12.4, 2.15, -2.55, colors.lavender);
    addInteractable("computer", "ADA university laptop and books", 12.4, -4.25, () => collectClue("computer"), {
      marker: terminalMarker,
      dynamicLabel: () => (foundClues.has("computer") ? null : "ADA university laptop and books")
    });

    addDesk(9.7, 5.2, 3, 1.2, colors.emerald);
    block(9.7, 1.23, 5.2, 0.7, 0.42, 0.52, colors.pink);
    block(9.7, 1.47, 5.2, 0.3, 0.08, 0.28, colors.gold);
    block(15.7, 0.7, 6.7, 1.4, 1.4, 1.4, colors.purple);
  };

  const buildSecretRoom = () => {
    for (let x = -4; x <= 4; x += 2) {
      block(x, 0.65, -21.15, 1.25, 1.3, 0.75, x % 4 ? colors.blue : colors.emerald);
      block(x, 1.43, -21.15, 1.35, 0.16, 0.85, colors.purple);
      block(x, 1.83, -21.15, 0.3, 0.35, 0.22, x % 4 ? colors.cyan : colors.gold, {
        emissive: x % 4 ? colors.aqua : colors.gold,
        emissiveIntensity: 0.38
      });
    }
    block(-5.4, 1.35, -18.5, 1.5, 2.7, 1.15, colors.emerald);
    block(-5.4, 2.2, -19.12, 1.28, 0.12, 0.08, colors.cyan, { emissive: colors.aqua, emissiveIntensity: 0.6 });
    block(-5.4, 1.55, -19.12, 1.28, 0.12, 0.08, colors.pink, { emissive: colors.pink, emissiveIntensity: 0.42 });
    block(5.4, 1.35, -18.5, 1.5, 2.7, 1.15, colors.purple);
    block(5.4, 2.2, -19.12, 1.28, 0.12, 0.08, colors.gold, { emissive: colors.gold, emissiveIntensity: 0.5 });
    block(5.4, 1.55, -19.12, 1.28, 0.12, 0.08, colors.green, { emissive: colors.green, emissiveIntensity: 0.5 });
    pointLight(-4.8, 3.25, -17, colors.cyan, 1.7, 9);
    pointLight(4.8, 3.25, -17, colors.purple, 1.7, 9);

    addDesk(0, -18.3, 3.6, 1.45, colors.green);
    block(0, 1.75, -18.72, 1.65, 1.45, 0.3, colors.purple);
    block(0, 1.76, -18.9, 1.39, 1.16, 0.08, colors.blue, { emissive: colors.cyan, emissiveIntensity: 0.3 });
    textPanel(-0.27, 1.78, -18.96, 0.72, 0.57, ["AI", "SOCAR"]);
    [
      [-0.05, 2.1, colors.green],
      [0.2, 1.91, colors.cyan],
      [0.46, 2.1, colors.pink],
      [0.2, 1.62, colors.gold]
    ].forEach(([x, y, color]) => {
      block(x, y, -18.98, 0.15, 0.15, 0.05, color, { emissive: color, emissiveIntensity: 0.6 });
    });
    block(0, 1.02, -17.48, 1.7, 0.12, 0.66, colors.lavender);
    for (let key = 0; key < 7; key += 1) {
      block(-0.51 + key * 0.17, 1.1, -17.64, 0.09, 0.035, 0.08, key % 2 ? colors.cyan : colors.gold);
    }

    block(3.95, 0.25, -15.1, 2.5, 0.5, 1.25, colors.emerald);
    block(3.25, 1.0, -15.1, 0.2, 1.2, 0.2, colors.purple);
    block(4.65, 1.0, -15.1, 0.2, 1.2, 0.2, colors.purple);
    block(3.95, 1.62, -15.1, 1.85, 0.2, 0.22, colors.gold);
    const pumpBeam = block(3.68, 2.05, -15.1, 2.55, 0.2, 0.3, colors.pink);
    pumpBeam.rotation.z = -0.12;
    block(2.48, 1.79, -15.1, 0.3, 0.78, 0.5, colors.coral);
    block(2.48, 1.31, -15.1, 0.12, 0.7, 0.12, colors.gold);
    cylinder(3.95, 1.64, -15.1, 0.2, 0.2, 0.2, colors.cyan, 8);

    const futureMarker = marker("future", 0, 2.7, -18.5, colors.aqua);
    addInteractable("future", "Inspect the AI and SOCAR workstation", 0, -20.4, () => collectClue("future"), {
      marker: futureMarker,
      dynamicLabel: () => (foundClues.has("future") ? null : "Inspect the AI and SOCAR workstation")
    });

    addDesk(0, -14.4, 3.4, 1.1, colors.blue);
    block(0, 1.34, -14.4, 1.3, 0.7, 0.35, colors.pink);
    for (let index = 0; index < 4; index += 1) {
      block(-0.45 + index * 0.3, 1.42, -14.18, 0.12, 0.12, 0.06, index % 2 ? colors.cyan : colors.aqua, {
        emissive: colors.aqua,
        emissiveIntensity: 0.35
      });
    }
  };

  const buildPlayer = () => {
    player = new THREE.Group();
    player.position.copy(playerPosition);
    player.scale.setScalar(1.25);
    scene.add(player);
    camera.position.set(0, 40, -37.5);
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

  const buildWorld = () => {
    scene.add(new THREE.HemisphereLight(0xb8ccda, colors.deep, 2.15));
    const keyLight = new THREE.DirectionalLight(0xe4f7ff, 2.2);
    keyLight.position.set(-8, 24, 15);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(2048, 2048);
    keyLight.shadow.camera.left = -30;
    keyLight.shadow.camera.right = 30;
    keyLight.shadow.camera.top = 28;
    keyLight.shadow.camera.bottom = -28;
    keyLight.shadow.bias = -0.00025;
    keyLight.shadow.normalBias = 0.025;
    scene.add(keyLight);

    floor(-12, 0, 12, 24, 0x0a2137, 0x10324e);
    floor(0, 0, 12, 24, 0x0b243b, 0x10324e);
    floor(12, 0, 12, 24, 0x0b263e, 0x123752);
    floor(0, -17, 12, 10, 0x0a263f, 0x10405a);

    wallX(-18, -23, 12);
    wallX(18, -23, 12);
    wallZ(12, -18, 18);
    wallZ(-23, -18, 18);
    wallX(-6, -12, -2);
    wallX(-6, 2, 12);
    wallX(6, -12, -2);
    wallX(6, 2, 12);
    wallZ(-12, -6, -1.8);
    wallZ(-12, 1.8, 6);

    [-18, -6, 6, 18].forEach((x) => [-12, 12].forEach((z) => addPillar(x, z)));
    [-12, 12].forEach((z) => addPillar(-6, z));
    [-12, 12].forEach((z) => addPillar(6, z));

    block(-11, 4.54, 0, 0.45, 0.11, 11, colors.cyan, { emissive: colors.aqua, emissiveIntensity: 0.52 });
    block(11, 4.54, 0, 0.45, 0.11, 11, colors.cyan, { emissive: colors.aqua, emissiveIntensity: 0.52 });
    block(0, 4.54, 2, 0.45, 0.11, 9, colors.cyan, { emissive: colors.aqua, emissiveIntensity: 0.52 });
    block(0, 4.54, -18, 0.45, 0.11, 7, colors.cyan, { emissive: colors.aqua, emissiveIntensity: 0.52 });

    createDoor(-6, 0, "x", 3.6);
    createDoor(6, 0, "x", 3.6);
    createDoor(0, -12, "z", 3.6);
    block(-6, 0.11, 0, 3.5, 0.13, 3.5, colors.mid, { emissive: colors.cyan, emissiveIntensity: 0.19 });
    block(6, 0.11, 0, 3.5, 0.13, 3.5, colors.mid, { emissive: colors.cyan, emissiveIntensity: 0.19 });
    block(0, 0.11, -12, 3.5, 0.13, 3.5, colors.mid, { emissive: colors.aqua, emissiveIntensity: 0.14 });

    pointLight(-12, 3.4, -2, colors.cyan, 3.2, 12);
    pointLight(0, 3.4, 1, colors.aqua, 3.5, 13);
    pointLight(12, 3.5, -2, colors.cyan, 3.4, 13);
    pointLight(0, 3.3, -18, colors.aqua, 3.2, 12);
    buildLibrary();
    buildHeadquarters();
    buildComputerRoom();
    buildSecretRoom();

    buildParticles();
    parts = buildPlayer();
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
    element(".clue-counter").setAttribute("aria-label", `${foundClues.size} of 5 clues found`);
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
    const clueMarker = clueMarkers.get(id);
    if (clueMarker) {
      clueMarker.visible = false;
    }
    updateNotebook();
    playEffect("collect");
    animateInteraction();
    showMessage(`${clue.title} added to your notebook.`);
    setNotebookOpen(true);
    if (foundClues.size === clues.length) {
      gamePhase = "solved";
      gameStarted = false;
      heldKeys.clear();
      element("[data-solved-screen]").hidden = false;
      notebook.hidden = true;
      notebookOpen = false;
      notebookToggle.setAttribute("aria-expanded", "false");
      gameState.textContent = "CASE SOLVED";
      playEffect("solve");
    }
  };

  const blockedByUi = () => notebookOpen || gamePhase === "solved";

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
    if (playerPosition.z < -12.25) {
      return "SECRET INVESTIGATION ROOM";
    }
    if (playerPosition.x < -6.25) {
      return "VOXEL LIBRARY";
    }
    if (playerPosition.x > 6.25) {
      return "COMPUTER ROOM";
    }
    return "DETECTIVE HEADQUARTERS";
  };

  const resize = () => {
    const width = Math.max(1, worldHost.clientWidth);
    const height = Math.max(1, worldHost.clientHeight);
    renderer.setSize(width, height, false);
    const aspect = width / height;
    const viewHeight = Math.max(42, 40 / aspect);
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
    clueMarkers.forEach((item) => {
      if (item.visible) {
        item.position.y = item.userData.baseY + (reducedMotion ? 0 : Math.sin(elapsed * 2.2 + item.position.x) * 0.09);
        if (!reducedMotion) {
          item.rotation.y += delta * 0.7;
        }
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
    jumpHeight = 0;
    jumpVelocity = 0;
    notebookOpen = false;
    notebook.hidden = true;
    notebookToggle.hidden = true;
    notebookToggle.setAttribute("aria-expanded", "false");
    solvedScreen.hidden = true;
    missionScreen.hidden = true;
    journeyScreen.hidden = false;
    mobileControls.hidden = true;
    gameState.textContent = "AWAITING INVESTIGATOR";
    playerPosition.set(0, 0, 7.4);
    player.position.copy(playerPosition);
    player.rotation.set(0, 0, 0);
    clueMarkers.forEach((item) => {
      item.visible = true;
    });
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
        if (notebookOpen) {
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
