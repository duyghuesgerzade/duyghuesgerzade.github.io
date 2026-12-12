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
  const puzzlePanel = element("[data-puzzle-panel]");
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

  const camera = new THREE.PerspectiveCamera(59, 1, 0.1, 120);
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
  const doors = [];
  const interactables = [];
  const clueMarkers = new Map();
  const particles = [];
  const foundClues = new Set();
  const heldKeys = new Set();
  const playerPosition = new THREE.Vector3(0, 0, 7.4);
  const cameraTarget = new THREE.Vector3();
  const desiredCameraPosition = new THREE.Vector3();
  const matrixHelper = new THREE.Object3D();
  const bounds = { minX: -17.25, maxX: 17.25, minZ: -22.25, maxZ: 11.25 };
  const clock = new THREE.Clock();
  const playerRadius = 0.34;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let player;
  let parts;
  let currentInteraction = null;
  let gameStarted = false;
  let notebookOpen = false;
  let gamePhase = "journey";
  let hasAccessKey = false;
  let hasUnlockedPassage = false;
  let chestOpened = false;
  let keyRevealed = false;
  let elapsed = 0;
  let actionTime = 1;
  let messageTimeout;
  let chestLid;
  let keyModel;
  let keyBeacon;
  let musicEnabled = true;
  let audioContext;
  let masterGain;
  let musicTimer;
  let musicStep = 0;
  let ambientVoices = [];
  let chestLight;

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
    if (options.collide) {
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
    block(x, 2.45, center, 0.72, 4.9, length, colors.deep, { collide: true });
    block(x, 4.95, center, 0.82, 0.18, length, colors.mid, { emissive: colors.cyan, emissiveIntensity: 0.08 });
    block(x, 0.2, center, 0.78, 0.4, length, colors.blue, { emissive: colors.aqua, emissiveIntensity: 0.025 });
  };

  const wallZ = (z, startX, endX) => {
    const length = endX - startX;
    const center = (startX + endX) / 2;
    block(center, 2.45, z, length, 4.9, 0.72, colors.deep, { collide: true });
    block(center, 4.95, z, length, 0.18, 0.82, colors.mid, { emissive: colors.cyan, emissiveIntensity: 0.08 });
    block(center, 0.2, z, length, 0.4, 0.78, colors.blue, { emissive: colors.aqua, emissiveIntensity: 0.025 });
  };

  const addPillar = (x, z) => {
    block(x, 2.4, z, 0.8, 4.8, 0.8, colors.deep, { collide: true });
    block(x, 4.65, z, 0.9, 0.22, 0.9, colors.mid, { emissive: colors.cyan, emissiveIntensity: 0.12 });
    block(x, 0.32, z, 0.88, 0.22, 0.88, colors.blue, { emissive: colors.aqua, emissiveIntensity: 0.08 });
  };

  const addDesk = (x, z, width, depth, tint = colors.mid) => {
    block(x, 0.83, z, width, 0.24, depth, tint, { collide: true, emissive: colors.cyan, emissiveIntensity: 0.025 });
    block(x - width * 0.38, 0.38, z, 0.18, 0.72, depth * 0.8, colors.deep, { collide: true });
    block(x + width * 0.38, 0.38, z, 0.18, 0.72, depth * 0.8, colors.deep, { collide: true });
    block(x, 0.46, z, width * 0.45, 0.12, depth * 0.7, colors.blue, { collide: true });
  };

  const addShelf = (x, z, width, height) => {
    block(x, height / 2, z, width, height, 0.62, colors.deep, { collide: true });
    for (let y = 0.55; y < height; y += 0.94) {
      block(x, y, z - 0.36, width + 0.14, 0.14, 0.82, colors.mid, { collide: true });
    }
    const bookColors = [colors.cyan, colors.aqua, colors.light, colors.mid, 0x1a5974];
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

  const createDoor = (id, x, z, orientation, width, label, locked = false) => {
    const group = new THREE.Group();
    const height = 3.9;
    const thickness = 0.42;
    let collision;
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
      collision = { x, z, halfX: thickness / 2, halfZ: width / 2 };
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
      collision = { x, z, halfX: width / 2, halfZ: thickness / 2 };
    }
    const plate = new THREE.Mesh(
      getGeometry(0.34, 0.52, 0.12),
      getMaterial(locked ? colors.navy : colors.aqua, {
        emissive: locked ? colors.cyan : colors.aqua,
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
    const door = {
      id,
      label,
      x,
      z,
      group,
      collision,
      orientation,
      open: false,
      locked,
      plate,
      angle: orientation === "x" ? -Math.PI * 0.48 : Math.PI * 0.48,
      setLocked(value) {
        this.locked = value;
        this.plate.material.color.setHex(value ? colors.navy : colors.aqua);
        this.plate.material.emissive.setHex(value ? colors.cyan : colors.aqua);
      }
    };
    doors.push(door);
    return door;
  };

  const addDoorInteraction = (door) => {
    addInteractable(
      door.id,
      door.open ? `Close ${door.label}` : `Open ${door.label}`,
      door.x,
      door.z,
      () => {
        if (door.id === "archive-door" && !hasUnlockedPassage) {
          showMessage("The archive passage is sealed. Find its hidden crystal and examine the DİM record.");
          return;
        }
        if (door.locked) {
          showMessage("The door is locked.");
          return;
        }
        door.open = !door.open;
        playEffect("door");
        animateInteraction();
        showMessage(`${door.label} ${door.open ? "opened" : "closed"}.`);
        if (door.id === "archive-door") {
          gameState.textContent = door.open ? "SECRET PASSAGE OPEN" : "SECRET PASSAGE";
        }
      },
      {
        dynamicLabel: () => (door.id === "archive-door" && !hasUnlockedPassage
          ? "Examine the sealed secret passage"
          : `${door.open ? "Close" : "Open"} ${door.label}`)
      }
    );
  };

  const buildLibrary = () => {
    addShelf(-15, -9.4, 4.2, 3.6);
    addShelf(-9.5, -9.4, 3.8, 3.6);
    addShelf(-17, 7.6, 2.5, 3.1);
    block(-12.2, 0.36, -4.7, 0.9, 0.72, 0.75, colors.deep, { collide: true });
    addBook(-12.2, 0.92, -4.7);
    const schoolMarker = marker("school", -12.2, 1.2, -4.7);
    addInteractable("school", "Examine the school book", -12.2, -4.7, () => collectClue("school"), {
      marker: schoolMarker,
      dynamicLabel: () => (foundClues.has("school") ? null : "Examine the school book")
    });

    addDesk(-12.8, 2, 3.8, 1.8);
    block(-12.8, 1.06, 2, 0.34, 0.25, 0.32, colors.cyan, { emissive: colors.aqua, emissiveIntensity: 0.25 });
    block(-17.2, 0.48, -1.2, 0.48, 0.9, 0.48, colors.mid, { collide: true });

    keyModel = new THREE.Group();
    keyModel.position.set(-16.15, 0, 0.1);
    scene.add(keyModel);
    block(0, 0.8, 0, 0.46, 0.34, 0.46, colors.cyan, {
      parent: keyModel,
      emissive: colors.aqua,
      emissiveIntensity: 1.15,
      metalness: 0.35
    });
    block(0, 1.14, 0, 0.18, 0.18, 0.18, colors.aqua, {
      parent: keyModel,
      emissive: colors.aqua,
      emissiveIntensity: 1.3
    });
    keyModel.visible = false;
    keyBeacon = pointLight(-16.15, 1.2, 0.1, colors.aqua, 0.8, 3.6);
    keyBeacon.visible = false;
    addInteractable("access-key", "Collect the hidden access crystal", -16.15, 0.1, () => {
      if (hasAccessKey) {
        showMessage("The access crystal is already in your inventory.");
        return;
      }
      hasAccessKey = true;
      keyModel.visible = false;
      keyBeacon.visible = false;
      gameState.textContent = "ACCESS CRYSTAL RECOVERED";
      playEffect("collect");
      showMessage("Hidden object found: the archive access crystal is powered.");
    }, {
      marker: keyModel,
      dynamicLabel: () => (hasAccessKey ? null : "Collect the hidden access crystal")
    });
  };

  const buildHeadquarters = () => {
    addDesk(0, 1.7, 4.8, 2);
    block(0, 1.1, 0.7, 1.05, 0.34, 0.68, colors.blue, { collide: true, emissive: colors.cyan, emissiveIntensity: 0.08 });
    block(0, 1.35, 0.7, 0.55, 0.11, 0.33, colors.aqua, { emissive: colors.aqua, emissiveIntensity: 0.65 });

    for (let x = -4; x <= 4; x += 2) {
      block(x, 0.55, -4.1, 1.1, 1.1, 0.72, x % 4 === 0 ? colors.deep : colors.mid, { collide: true });
      block(x, 1.18, -4.1, 1.18, 0.14, 0.8, colors.blue);
    }
    addDesk(3.4, -5.2, 2.4, 1.25, colors.deep);
    block(3.4, 1.3, -5.2, 0.8, 0.35, 0.55, colors.cyan, { emissive: colors.aqua, emissiveIntensity: 0.32 });
    block(3.4, 1.52, -5.2, 0.42, 0.1, 0.34, colors.aqua, { emissive: colors.aqua, emissiveIntensity: 0.75 });
    const pianoMarker = marker("piano", 3.4, 1.65, -5.2);
    addInteractable("piano", "Examine the piano notes", 3.4, -4.05, () => collectClue("piano"), {
      marker: pianoMarker,
      dynamicLabel: () => (foundClues.has("piano") ? null : "Examine the piano notes")
    });

    block(-4.4, 2.65, -11.12, 3.4, 2.2, 0.34, colors.deep, { emissive: colors.cyan, emissiveIntensity: 0.07 });
    block(-4.4, 2.65, -10.91, 3.1, 1.84, 0.08, colors.mid);
    for (let index = 0; index < 6; index += 1) {
      block(-5.55 + index * 0.46, 2.1 + (index % 2) * 0.42, -10.82, 0.18, 0.15, 0.08, index % 2 ? colors.aqua : colors.cyan, {
        emissive: colors.cyan,
        emissiveIntensity: 0.28
      });
    }
    block(0, 1.52, -10.35, 0.95, 1.2, 0.14, colors.light, { emissive: colors.cyan, emissiveIntensity: 0.14 });
    block(0, 1.86, -10.25, 0.53, 0.11, 0.08, colors.aqua, { emissive: colors.aqua, emissiveIntensity: 0.4 });
    block(0, 1.55, -10.25, 0.66, 0.075, 0.08, colors.mid);
    block(0, 1.3, -10.25, 0.54, 0.075, 0.08, colors.mid);
    const examMarker = marker("exam", 0, 2.2, -10.25, colors.cyan);
    addInteractable("exam", "Examine the DİM record", 0, -8.65, () => collectClue("exam"), {
      marker: examMarker,
      dynamicLabel: () => (foundClues.has("exam") ? null : "Examine the DİM record")
    });

    addDesk(-3.5, 5.2, 2.1, 1.4, colors.deep);
    block(-3.5, 1.35, 5.2, 0.42, 0.44, 0.36, colors.cyan, { emissive: colors.aqua, emissiveIntensity: 0.28 });
    block(0, 0.8, -8.25, 1.7, 1.6, 0.5, colors.deep, { collide: true });
    block(-0.55, 1.65, -8.25, 0.1, 0.1, 0.1, colors.cyan, { emissive: colors.aqua, emissiveIntensity: 0.5 });
  };

  const buildComputerRoom = () => {
    [-16, -12, -8].forEach((z, index) => {
      block(15.1, 1.7, z, 2.3, 3.4, 1.15, colors.deep, { collide: true });
      block(15.1, 2.75, z - 0.61, 2.04, 0.12, 0.08, colors.cyan, { emissive: colors.aqua, emissiveIntensity: 0.7 });
      block(15.1, 0.7, z - 0.64, 0.2, 0.2, 0.08, index % 2 ? colors.aqua : colors.cyan, {
        emissive: colors.cyan,
        emissiveIntensity: 0.9
      });
    });

    addDesk(12.4, -2.2, 4.5, 1.65);
    block(12.4, 1.52, -2.55, 1.24, 1.05, 0.28, colors.deep, { collide: true });
    block(12.4, 1.55, -2.37, 0.96, 0.68, 0.09, colors.cyan, { emissive: colors.aqua, emissiveIntensity: 0.44 });
    block(12.4, 1.48, -2.3, 0.5, 0.16, 0.04, colors.white, { emissive: colors.cyan, emissiveIntensity: 0.5 });
    block(12.4, 1.0, -2.2, 0.25, 0.38, 0.22, colors.deep, { collide: true });
    block(12.4, 1.15, -1.1, 0.56, 0.12, 0.38, colors.aqua, { emissive: colors.aqua, emissiveIntensity: 0.4 });
    const terminalMarker = marker("computer", 12.4, 2.15, -2.55);
    addInteractable("computer", "Use the computer terminal", 12.4, -0.55, () => collectClue("computer"), {
      marker: terminalMarker,
      dynamicLabel: () => (foundClues.has("computer") ? null : "Use the computer terminal")
    });

    addDesk(9.7, 5.2, 3, 1.2, colors.deep);
    block(9.7, 1.23, 5.2, 0.7, 0.42, 0.52, colors.mid, { collide: true });
    block(9.7, 1.47, 5.2, 0.3, 0.08, 0.28, colors.aqua, { emissive: colors.aqua, emissiveIntensity: 0.58 });
    block(15.7, 0.7, 6.7, 1.4, 1.4, 1.4, colors.deep, { collide: true });
  };

  const buildSecretRoom = () => {
    for (let x = -4; x <= 4; x += 2) {
      block(x, 0.65, -21.15, 1.25, 1.3, 0.75, colors.deep, { collide: true });
      block(x, 1.43, -21.15, 1.35, 0.16, 0.85, colors.mid);
      block(x, 1.83, -21.15, 0.3, 0.35, 0.22, colors.cyan, { emissive: colors.aqua, emissiveIntensity: 0.38 });
    }
    block(-4.7, 2.2, -17.1, 1.2, 2.8, 0.55, colors.deep, { collide: true });
    block(-4.7, 3.75, -17.1, 1.35, 0.17, 0.75, colors.cyan, { emissive: colors.aqua, emissiveIntensity: 0.46 });
    block(4.7, 2.2, -17.1, 1.2, 2.8, 0.55, colors.deep, { collide: true });
    block(4.7, 3.75, -17.1, 1.35, 0.17, 0.75, colors.cyan, { emissive: colors.aqua, emissiveIntensity: 0.46 });
    pointLight(-4.8, 3.25, -17, colors.cyan, 1.7, 9);
    pointLight(4.8, 3.25, -17, colors.aqua, 1.7, 9);

    block(0, 0.36, -18.3, 2.1, 0.72, 1.7, colors.deep, { collide: true });
    block(0, 0.83, -18.3, 2.28, 0.18, 1.86, colors.mid, { collide: true });
    chestLid = new THREE.Group();
    chestLid.position.set(0, 0.94, -19.08);
    scene.add(chestLid);
    block(0, 0.12, 0.39, 2.2, 0.24, 0.9, colors.blue, {
      parent: chestLid,
      emissive: colors.cyan,
      emissiveIntensity: 0.1
    });
    block(0, 0.14, 0.39, 0.2, 0.27, 0.1, colors.aqua, {
      parent: chestLid,
      emissive: colors.aqua,
      emissiveIntensity: 0.8
    });
    chestLight = pointLight(0, 1.2, -18.4, colors.cyan, 0.4, 4.5);
    const futureMarker = marker("future", 0, 1.5, -18.3, colors.aqua);
    futureMarker.visible = false;
    addInteractable("chest", "Open the investigation chest", 0, -16.7, () => {
      if (chestOpened) {
        showMessage("The investigation chest is empty.");
        return;
      }
      chestOpened = true;
      futureMarker.visible = true;
      chestLight.intensity = 1.65;
      playEffect("chest");
      animateInteraction();
      window.setTimeout(() => collectClue("future"), 430);
    }, { marker: futureMarker });

    addDesk(0, -14.4, 3.4, 1.1, colors.deep);
    block(0, 1.34, -14.4, 1.3, 0.7, 0.35, colors.mid, { collide: true });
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
    scene.add(player);
    camera.position.set(0, 5.2, 15.7);
    camera.lookAt(0, 1.2, 7.2);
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
    block(-0.16, 0.05, -0.36, 0.07, 0.09, 0.035, colors.navy, { parent: head });
    block(0.16, 0.05, -0.36, 0.07, 0.09, 0.035, colors.navy, { parent: head });
    block(0, -0.17, -0.37, 0.13, 0.045, 0.025, colors.cyan, { parent: head });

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

    const libraryDoor = createDoor("library-door", -6, 0, "x", 3.6, "Library door");
    const computerDoor = createDoor("computer-door", 6, 0, "x", 3.6, "Computer room door");
    const archiveDoor = createDoor("archive-door", 0, -12, "z", 3.6, "Secret passage", true);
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

    addDoorInteraction(libraryDoor);
    addDoorInteraction(computerDoor);
    addDoorInteraction(archiveDoor);
    addInteractable("archive-keypad", "Use the archive keypad", 2.15, -10.45, openArchivePuzzle);
    block(2.15, 1.55, -11.5, 0.4, 0.7, 0.16, colors.mid, { emissive: colors.aqua, emissiveIntensity: 0.22 });
    block(2.15, 1.57, -11.39, 0.22, 0.3, 0.05, colors.cyan, { emissive: colors.cyan, emissiveIntensity: 0.85 });
    pointLight(2.15, 1.7, -11.2, colors.cyan, 0.5, 3.2);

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
    } else if (type === "door") {
      playTone(196, 0.55, 0.02, 0, 130.81, "triangle");
      playTone(261.63, 0.35, 0.01, 0.07, 196);
    } else if (type === "chest") {
      playTone(146.83, 0.66, 0.024, 0, 98, "triangle");
      playTone(329.63, 0.4, 0.012, 0.12, 261.63);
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

  const openArchivePuzzle = () => {
    if (!hasAccessKey) {
      showMessage("The archive keypad has no power. Find the hidden access crystal in the library.");
      return;
    }
    if (!foundClues.has("exam")) {
      showMessage("The archive code is written on the DİM record. Examine it first.");
      return;
    }
    element("#archive-code").value = "";
    element("[data-code-feedback]").textContent = "";
    puzzlePanel.hidden = false;
    element("#archive-code").focus({ preventScroll: true });
  };

  const blockedByUi = () => notebookOpen || !puzzlePanel.hidden || gamePhase === "solved";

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
        Math.abs(x - obstacle.x) < obstacle.halfX + playerRadius &&
        Math.abs(z - obstacle.z) < obstacle.halfZ + playerRadius
      ) {
        return true;
      }
    }
    for (const door of doors) {
      if (!door.open &&
        Math.abs(x - door.collision.x) < door.collision.halfX + playerRadius &&
        Math.abs(z - door.collision.z) < door.collision.halfZ + playerRadius) {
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
    let dx = Number(right) - Number(left);
    let dz = Number(back) - Number(forward);
    if (!dx && !dz) {
      return;
    }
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
    let rotation = Math.atan2(-dx, -dz) - player.rotation.y;
    rotation = ((rotation + Math.PI) % (Math.PI * 2)) - Math.PI;
    player.rotation.y += rotation * Math.min(1, delta * 10);
    player.position.x = playerPosition.x;
    player.position.z = playerPosition.z;
    const step = reducedMotion ? 0 : Math.sin(elapsed * 13.5) * 0.48;
    parts.leftLeg.rotation.x = step;
    parts.rightLeg.rotation.x = -step;
    parts.leftArm.rotation.x = -step * 0.62;
    parts.rightArm.rotation.x = step * 0.58;
    parts.body.position.y = reducedMotion ? 0 : Math.sin(elapsed * 12) * 0.035;
  };

  const animateCharacter = (delta) => {
    if (heldKeys.size) {
      return;
    }
    player.position.y = reducedMotion ? 0 : Math.sin(elapsed * 1.7) * 0.025;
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

  const updateCamera = (delta) => {
    const mobile = worldHost.clientWidth < 720;
    const distance = mobile ? 9.5 : 8.3;
    const height = mobile ? 5.4 : 4.65;
    desiredCameraPosition.set(
      playerPosition.x + Math.sin(player.rotation.y) * distance,
      player.position.y + height,
      playerPosition.z + Math.cos(player.rotation.y) * distance
    );
    if (reducedMotion) {
      camera.position.copy(desiredCameraPosition);
    } else {
      camera.position.lerp(desiredCameraPosition, 1 - Math.exp(-delta * 4.6));
    }
    cameraTarget.set(
      playerPosition.x - Math.sin(player.rotation.y) * 0.2,
      player.position.y + 1.24,
      playerPosition.z - Math.cos(player.rotation.y) * 0.2
    );
    camera.lookAt(cameraTarget);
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
    camera.aspect = width / height;
    camera.fov = width < 600 ? 68 : 59;
    camera.updateProjectionMatrix();
    if (gameStarted) {
      mobileControls.hidden = window.matchMedia("(min-width: 761px)").matches;
    }
  };

  const animate = () => {
    requestAnimationFrame(animate);
    const delta = Math.min(clock.getDelta(), 0.045);
    elapsed += delta;
    doors.forEach((door) => {
      const target = door.open ? door.angle : 0;
      if (reducedMotion) {
        door.group.rotation.y = target;
      } else {
        door.group.rotation.y += (target - door.group.rotation.y) * Math.min(1, delta * 5.5);
      }
    });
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
    if (chestLid) {
      const target = chestOpened ? -1.18 : 0;
      if (reducedMotion) {
        chestLid.rotation.x = target;
      } else {
        chestLid.rotation.x += (target - chestLid.rotation.x) * Math.min(1, delta * 4.3);
      }
    }
    if (!keyRevealed && gameStarted && Math.hypot(playerPosition.x + 16.15, playerPosition.z - 0.1) < 4.1) {
      keyRevealed = true;
      keyModel.visible = true;
      keyBeacon.visible = true;
      showMessage("A hidden cyan glint catches your eye near the library shelves.");
    }
    locationName.textContent = regionName();
    refreshPrompt();
    updateCamera(delta);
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
    mobileControls.hidden = window.matchMedia("(min-width: 761px)").matches;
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
    hasAccessKey = false;
    hasUnlockedPassage = false;
    chestOpened = false;
    keyRevealed = false;
    notebookOpen = false;
    notebook.hidden = true;
    notebookToggle.hidden = true;
    notebookToggle.setAttribute("aria-expanded", "false");
    puzzlePanel.hidden = true;
    solvedScreen.hidden = true;
    missionScreen.hidden = true;
    journeyScreen.hidden = false;
    mobileControls.hidden = true;
    gameState.textContent = "AWAITING INVESTIGATOR";
    playerPosition.set(0, 0, 7.4);
    player.position.copy(playerPosition);
    player.rotation.set(0, 0, 0);
    doors.forEach((door) => {
      door.open = false;
      door.group.rotation.y = 0;
      if (door.id === "archive-door") {
        door.setLocked(true);
      }
    });
    keyModel.visible = false;
    keyBeacon.visible = false;
    chestLight.intensity = 0.4;
    clueMarkers.forEach((item) => {
      item.visible = true;
    });
    const futureMarker = clueMarkers.get("future");
    if (futureMarker) {
      futureMarker.visible = false;
    }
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
    element("[data-puzzle-close]").addEventListener("click", () => {
      puzzlePanel.hidden = true;
      element("[data-code-feedback]").textContent = "";
    });
    element("[data-code-form]").addEventListener("submit", (event) => {
      event.preventDefault();
      initializeAudio();
      if (element("#archive-code").value.trim() !== "656") {
        element("[data-code-feedback]").textContent = "Access denied. Recheck the DİM record.";
        playEffect("door");
        return;
      }
      hasUnlockedPassage = true;
      const gate = doors.find((door) => door.id === "archive-door");
      gate.setLocked(false);
      gate.open = true;
      puzzlePanel.hidden = true;
      playEffect("door");
      animateInteraction();
      gameState.textContent = "SECRET PASSAGE UNLOCKED";
      showMessage("Code accepted. The secret passage opens.", 3400);
    });
    window.addEventListener("keydown", (event) => {
      const key = event.key.toLowerCase();
      if (event.target instanceof HTMLElement && event.target.matches("input, textarea")) {
        return;
      }
      if (key === "escape") {
        if (!puzzlePanel.hidden) {
          puzzlePanel.hidden = true;
          heldKeys.clear();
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
