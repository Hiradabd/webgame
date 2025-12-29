import * as THREE from 'three';

// Game configuration (no levels, just story-based)
const gameConfig = {
    enemySpeed: 0.05, // سرعت بیشتر برای دشمنان
    enemyDamage: 8,
    enemyHealth: 100,
    enemyShootCooldown: 2000,
    spawnInterval: 8000
};

let gameStarted = false;
let gameInitialized = false;

// ========== Story System ==========
const storyState = {
    currentChapter: 1,
    currentMission: 1,
    completedMissions: [],
    currentArea: 'city', // city, forest, base, etc.
    npcs: [],
    buildings: []
};

const missions = {
    1: {
        title: 'شروع ماجرا',
        description: 'به شهر برو و با رهبر شهر صحبت کن',
        target: 'talk_to_leader',
        area: 'city'
    },
    2: {
        title: 'تهدید جنگل',
        description: 'دشمنان در جنگل دیده شده‌اند. آن‌ها را نابود کن',
        target: 'kill_enemies_in_forest',
        area: 'forest',
        enemiesToKill: 5
    },
    3: {
        title: 'پایگاه دشمن',
        description: 'به پایگاه دشمن حمله کن و رهبر آن‌ها را شکست بده',
        target: 'kill_boss',
        area: 'base'
    }
};

// ========== Game State ==========
const gameState = {
    score: 0,
    playerHealth: 100,
    maxPlayerHealth: 100,
    ammo: 30,
    reserveAmmo: 500,
    maxAmmo: 30,
    isReloading: false,
    gameOver: false,
    gameWon: false,
    bossSpawned: false,
    enemiesKilled: 0,
    enemiesToKillBeforeBoss: 50,
    storyMode: true,
    lootCollected: 0,
    reserveAmmo: 500
};

// ========== Scene Setup ==========
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x3a3a5e);
scene.fog = new THREE.Fog(0x3a3a5e, 20, 80);

const camera = new THREE.PerspectiveCamera(
    75,
    window.innerWidth / window.innerHeight,
    0.1,
    1000
);

// Zoom settings
const defaultFOV = 75;
const zoomedFOV = 30;
let isZoomed = false;
let currentFOV = defaultFOV;

// Canvas and renderer will be initialized after DOM is ready
let canvas = null;
let renderer = null;

function initRenderer() {
    canvas = document.getElementById('canvas');
    if (!canvas) {
        console.error('Canvas element not found!');
        return false;
    }
    
    renderer = new THREE.WebGLRenderer({
        canvas: canvas,
        antialias: true
    });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    
    // Enable game and movement as soon as renderer is ready
    gameStarted = true;
    
    return true;
}

// ========== Lighting ==========
const ambientLight = new THREE.AmbientLight(0xffffff, 1.2);
scene.add(ambientLight);

const directionalLight = new THREE.DirectionalLight(0xffffff, 1.5);
directionalLight.position.set(10, 20, 10);
directionalLight.castShadow = true;
directionalLight.shadow.mapSize.width = 2048;
directionalLight.shadow.mapSize.height = 2048;
directionalLight.shadow.camera.near = 0.5;
directionalLight.shadow.camera.far = 50;
directionalLight.shadow.camera.left = -20;
directionalLight.shadow.camera.right = 20;
directionalLight.shadow.camera.top = 20;
directionalLight.shadow.camera.bottom = -20;
scene.add(directionalLight);

// ========== Player Setup ==========
let moveForward = false;
let moveBackward = false;
let moveLeft = false;
let moveRight = false;
let canJump = false;
let isRunning = false;
let isCrouching = false;
let isZooming = false;

const player = {
    position: new THREE.Vector3(0, 5, 0),
    velocity: new THREE.Vector3(),
    direction: new THREE.Vector3(),
    speed: 0.08,
    runSpeed: 0.12,
    jumpVelocity: 0.3
};

// Camera setup (first-person) - start outside buildings to avoid collision
camera.position.set(-30, 5, -30);

// ========== Gun Model (First Person View) ==========
const gunGroup = new THREE.Group();
const gunBodyGeometry = new THREE.BoxGeometry(0.3, 0.15, 1.5);
const gunBodyMaterial = new THREE.MeshStandardMaterial({ color: 0x333333 });
const gunBody = new THREE.Mesh(gunBodyGeometry, gunBodyMaterial);

const gunBarrelGeometry = new THREE.CylinderGeometry(0.05, 0.05, 1, 8);
const gunBarrelMaterial = new THREE.MeshStandardMaterial({ color: 0x1a1a1a });
const gunBarrel = new THREE.Mesh(gunBarrelGeometry, gunBarrelMaterial);
gunBarrel.rotation.x = Math.PI / 2;
gunBarrel.position.z = 0.8;

const gunGripGeometry = new THREE.BoxGeometry(0.2, 0.4, 0.3);
const gunGripMaterial = new THREE.MeshStandardMaterial({ color: 0x2a2a2a });
const gunGrip = new THREE.Mesh(gunGripGeometry, gunGripMaterial);
gunGrip.position.y = -0.3;
gunGrip.position.z = 0.3;

gunGroup.add(gunBody);
gunGroup.add(gunBarrel);
gunGroup.add(gunGrip);
gunGroup.position.set(0.4, -0.3, -0.8);
camera.add(gunGroup);
scene.add(camera); // Camera needs to be in scene for gunGroup to render

// Mouse controls
let euler = new THREE.Euler(0, 0, 0, 'YXZ');
let PI_2 = Math.PI / 2;

const onMouseMove = (event) => {
    if (gameState.gameOver || gameState.gameWon) return;
    
    const movementX = event.movementX || event.mozMovementX || event.webkitMovementX || 0;
    const movementY = event.movementY || event.mozMovementY || event.webkitMovementY || 0;

    euler.setFromQuaternion(camera.quaternion);
    euler.y -= movementX * 0.002;
    euler.x -= movementY * 0.002;
    euler.x = Math.max(-PI_2, Math.min(PI_2, euler.x));
    camera.quaternion.setFromEuler(euler);
};

// Mouse move will be handled by setupPointerLock when pointer lock is active

// Pointer lock will be set up after DOM is ready
function setupPointerLock() {
    const canvasElement = document.getElementById('canvas');
    const startMessage = document.getElementById('startMessage');
    
    if (canvasElement) {
        canvasElement.addEventListener('click', () => {
            canvasElement.requestPointerLock();
        });
        
        document.addEventListener('pointerlockchange', () => {
            if (document.pointerLockElement === canvasElement) {
                document.addEventListener('mousemove', onMouseMove);
                // Hide start message when pointer lock is active
                if (startMessage) {
                    startMessage.style.display = 'none';
                }
            } else {
                document.removeEventListener('mousemove', onMouseMove);
                // Show start message when pointer lock is released
                if (startMessage) {
                    startMessage.style.display = 'block';
                }
            }
        });
    }
}

// Keyboard controls
const onKeyDown = (event) => {
    // Prevent default for game controls
    if (['KeyW', 'KeyS', 'KeyA', 'KeyD', 'Space', 'ShiftLeft', 'KeyR', 'ControlLeft', 'ControlRight', 'KeyE'].includes(event.code)) {
        event.preventDefault();
    }
    
    switch (event.code) {
        case 'KeyW': 
            moveForward = true; 
            console.log('W pressed, moveForward:', moveForward);
            break;
        case 'KeyS': 
            moveBackward = true; 
            console.log('S pressed, moveBackward:', moveBackward);
            break;
        case 'KeyA': 
            moveLeft = true; 
            console.log('A pressed, moveLeft:', moveLeft);
            break;
        case 'KeyD': 
            moveRight = true; 
            console.log('D pressed, moveRight:', moveRight);
            break;
        case 'Space': if (canJump && !isCrouching) { player.velocity.y = player.jumpVelocity; canJump = false; } break;
        case 'ShiftLeft': isRunning = true; break;
        case 'KeyR': reload(); break;
        case 'ControlLeft': 
        case 'ControlRight': isCrouching = true; break;
        case 'KeyE': interact(); break;
    }
};

const onKeyUp = (event) => {
    // Prevent default for game controls
    if (['KeyW', 'KeyS', 'KeyA', 'KeyD', 'Space', 'ShiftLeft', 'KeyR', 'ControlLeft', 'ControlRight', 'KeyE'].includes(event.code)) {
        event.preventDefault();
    }
    
    switch (event.code) {
        case 'KeyW': moveForward = false; break;
        case 'KeyS': moveBackward = false; break;
        case 'KeyA': moveLeft = false; break;
        case 'KeyD': moveRight = false; break;
        case 'ShiftLeft': isRunning = false; break;
        case 'ControlLeft':
        case 'ControlRight': isCrouching = false; break;
    }
};

// Register keyboard events - make sure they're registered after DOM is ready
function setupKeyboardControls() {
    // Remove old listeners if they exist
    document.removeEventListener('keydown', onKeyDown);
    document.removeEventListener('keyup', onKeyUp);
    
    // Add new listeners
    document.addEventListener('keydown', onKeyDown, false);
    document.addEventListener('keyup', onKeyUp, false);
    
    console.log('Keyboard controls registered');
    console.log('gameStarted:', gameStarted);
    
    // Test: Try to set a movement flag directly
    setTimeout(() => {
        console.log('Testing movement flags:', {
            moveForward,
            moveBackward,
            moveLeft,
            moveRight,
            gameStarted
        });
    }, 1000);
}

// ========== Obstacles ==========
const obstacles = [];

// ========== Ground ==========
const groundGeometry = new THREE.PlaneGeometry(400, 400);
const groundMaterial = new THREE.MeshStandardMaterial({
    color: 0x4d4d6d,
    roughness: 0.8,
    metalness: 0.2
});
const ground = new THREE.Mesh(groundGeometry, groundMaterial);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

// ========== Buildings ==========
const buildings = [];

function createHouse(x, z, width = 15, depth = 15, height = 10) {
    const houseGroup = new THREE.Group();
    
    // Walls
    const wallMaterial = new THREE.MeshStandardMaterial({ color: 0x8b6f47 });
    const wallGeometry = new THREE.BoxGeometry(width, height, 0.3);
    
    // Front wall with door opening
    const doorWidth = 4; // بزرگ‌تر برای عبور راحت‌تر
    const doorHeight = 4; // بلندتر
    const wallLeftWidth = (width - doorWidth) / 2;
    const wallRightWidth = (width - doorWidth) / 2;
    
    // Left part of front wall
    if (wallLeftWidth > 0) {
        const frontWallLeft = new THREE.Mesh(
            new THREE.BoxGeometry(wallLeftWidth, height, 0.3),
            wallMaterial
        );
        frontWallLeft.position.set(-(doorWidth + wallLeftWidth) / 2, height / 2, depth / 2);
        houseGroup.add(frontWallLeft);
    }
    
    // Right part of front wall
    if (wallRightWidth > 0) {
        const frontWallRight = new THREE.Mesh(
            new THREE.BoxGeometry(wallRightWidth, height, 0.3),
            wallMaterial
        );
        frontWallRight.position.set((doorWidth + wallRightWidth) / 2, height / 2, depth / 2);
        houseGroup.add(frontWallRight);
    }
    
    // Top part of front wall (above door)
    if (height > doorHeight) {
        const frontWallTop = new THREE.Mesh(
            new THREE.BoxGeometry(doorWidth, height - doorHeight, 0.3),
            wallMaterial
        );
        frontWallTop.position.set(0, (height + doorHeight) / 2, depth / 2);
        houseGroup.add(frontWallTop);
    }
    
    // Door frame
    const doorFrameMaterial = new THREE.MeshStandardMaterial({ color: 0x654321 });
    // Left door frame
    const doorFrameLeft = new THREE.Mesh(
        new THREE.BoxGeometry(0.2, doorHeight, 0.3),
        doorFrameMaterial
    );
    doorFrameLeft.position.set(-doorWidth / 2, doorHeight / 2, depth / 2);
    houseGroup.add(doorFrameLeft);
    
    // Right door frame
    const doorFrameRight = new THREE.Mesh(
        new THREE.BoxGeometry(0.2, doorHeight, 0.3),
        doorFrameMaterial
    );
    doorFrameRight.position.set(doorWidth / 2, doorHeight / 2, depth / 2);
    houseGroup.add(doorFrameRight);
    
    // Door (wooden)
    const doorMaterial = new THREE.MeshStandardMaterial({ color: 0x4a3728 });
    const door = new THREE.Mesh(
        new THREE.BoxGeometry(doorWidth - 0.2, doorHeight, 0.15),
        doorMaterial
    );
    door.position.set(0, doorHeight / 2, depth / 2 - 0.05);
    houseGroup.add(door);
    
    // Back wall
    const backWall = new THREE.Mesh(wallGeometry, wallMaterial);
    backWall.position.set(0, height / 2, -depth / 2);
    houseGroup.add(backWall);
    
    // Side walls
    const sideWallGeometry = new THREE.BoxGeometry(0.3, height, depth);
    const leftWall = new THREE.Mesh(sideWallGeometry, wallMaterial);
    leftWall.position.set(-width / 2, height / 2, 0);
    houseGroup.add(leftWall);
    
    const rightWall = new THREE.Mesh(sideWallGeometry, wallMaterial);
    rightWall.position.set(width / 2, height / 2, 0);
    houseGroup.add(rightWall);
    
    // Roof
    const roofMaterial = new THREE.MeshStandardMaterial({ color: 0x654321 });
    const roofGeometry = new THREE.BoxGeometry(width + 0.5, 0.5, depth + 0.5);
    const roof = new THREE.Mesh(roofGeometry, roofMaterial);
    roof.position.set(0, height + 0.25, 0);
    houseGroup.add(roof);
    
    // Windows
    const windowMaterial = new THREE.MeshBasicMaterial({ color: 0x87ceeb, transparent: true, opacity: 0.7 });
    const windowGeometry = new THREE.BoxGeometry(1.5, 1.5, 0.1);
    const window1 = new THREE.Mesh(windowGeometry, windowMaterial);
    window1.position.set(-width / 4, height * 0.6, depth / 2 + 0.1);
    houseGroup.add(window1);
    
    const window2 = new THREE.Mesh(windowGeometry, windowMaterial);
    window2.position.set(width / 4, height * 0.6, depth / 2 + 0.1);
    houseGroup.add(window2);
    
    houseGroup.position.set(x, 0, z);
    houseGroup.castShadow = true;
    houseGroup.receiveShadow = true;
    
    // Add loot chest inside house
    const lootChest = createLootChest(houseGroup, width, depth);
    
    const building = {
        mesh: houseGroup,
        type: 'house',
        position: { x, z },
        size: { width, depth, height },
        interactable: true,
        lootChest: lootChest,
        lootCollected: false
    };
    
    scene.add(houseGroup);
    buildings.push(building);
    storyState.buildings.push(building);
    
    return building;
}

function createShop(x, z) {
    const shop = createHouse(x, z, 18, 18, 12);
    shop.type = 'shop';
    
    // Add sign
    const signGeometry = new THREE.BoxGeometry(5, 1, 0.2);
    const signMaterial = new THREE.MeshStandardMaterial({ color: 0xffd700 });
    const sign = new THREE.Mesh(signGeometry, signMaterial);
    sign.position.set(0, 12.5, 9.1);
    shop.mesh.add(sign);

    return shop;
}

// ========== Walls/Boundaries ==========
function createWall(x, z, width, depth, height = 10) {
    const wallGeometry = new THREE.BoxGeometry(width, height, depth);
    const wallMaterial = new THREE.MeshStandardMaterial({ color: 0x444466 });
    const wall = new THREE.Mesh(wallGeometry, wallMaterial);
    wall.position.set(x, height / 2, z);
    wall.castShadow = true;
    wall.receiveShadow = true;
    scene.add(wall);
    return wall;
}

// Create boundary walls (much larger world - 400x400)
createWall(0, -200, 400, 5);
createWall(0, 200, 400, 5);
createWall(-200, 0, 5, 400);
createWall(200, 0, 5, 400);

// ========== Create Settled Town (حصار کشی شده) ==========
// Town boundaries (fence around the town)
const townCenterX = 0;
const townCenterZ = 0;
const townSize = 100; // Town area size

// Fence array for collision detection
const fences = [];

// Create fence around the town
function createFence(x, z, width, depth, height = 3) {
    const fenceMaterial = new THREE.MeshStandardMaterial({ color: 0x8B4513 });
    const fenceGroup = new THREE.Group();
    
    const halfWidth = width / 2;
    const halfDepth = depth / 2;
    
    // Horizontal fences (top and bottom)
    for (let i = -halfWidth; i <= halfWidth; i += 2) {
        // Top fence
        const postTop = new THREE.BoxGeometry(0.3, height, 0.3);
        const postMeshTop = new THREE.Mesh(postTop, fenceMaterial);
        postMeshTop.position.set(x + i, height/2, z + halfDepth);
        postMeshTop.castShadow = true;
        fenceGroup.add(postMeshTop);
        
        const boardTop = new THREE.BoxGeometry(2, 0.3, 0.2);
        const boardMeshTop = new THREE.Mesh(boardTop, fenceMaterial);
        boardMeshTop.position.set(x + i, height * 0.4, z + halfDepth);
        boardMeshTop.castShadow = true;
        fenceGroup.add(boardMeshTop);
        
        // Bottom fence
        const postBottom = new THREE.BoxGeometry(0.3, height, 0.3);
        const postMeshBottom = new THREE.Mesh(postBottom, fenceMaterial);
        postMeshBottom.position.set(x + i, height/2, z - halfDepth);
        postMeshBottom.castShadow = true;
        fenceGroup.add(postMeshBottom);
        
        const boardBottom = new THREE.BoxGeometry(2, 0.3, 0.2);
        const boardMeshBottom = new THREE.Mesh(boardBottom, fenceMaterial);
        boardMeshBottom.position.set(x + i, height * 0.4, z - halfDepth);
        boardMeshBottom.castShadow = true;
        fenceGroup.add(boardMeshBottom);
    }
    
    // Vertical fences (left and right)
    for (let i = -halfDepth; i <= halfDepth; i += 2) {
        // Left fence
        const postLeft = new THREE.BoxGeometry(0.3, height, 0.3);
        const postMeshLeft = new THREE.Mesh(postLeft, fenceMaterial);
        postMeshLeft.position.set(x - halfWidth, height/2, z + i);
        postMeshLeft.castShadow = true;
        fenceGroup.add(postMeshLeft);
        
        const boardLeft = new THREE.BoxGeometry(0.2, 0.3, 2);
        const boardMeshLeft = new THREE.Mesh(boardLeft, fenceMaterial);
        boardMeshLeft.position.set(x - halfWidth, height * 0.4, z + i);
        boardMeshLeft.castShadow = true;
        fenceGroup.add(boardMeshLeft);
        
        // Right fence
        const postRight = new THREE.BoxGeometry(0.3, height, 0.3);
        const postMeshRight = new THREE.Mesh(postRight, fenceMaterial);
        postMeshRight.position.set(x + halfWidth, height/2, z + i);
        postMeshRight.castShadow = true;
        fenceGroup.add(postMeshRight);
        
        const boardRight = new THREE.BoxGeometry(0.2, 0.3, 2);
        const boardMeshRight = new THREE.Mesh(boardRight, fenceMaterial);
        boardMeshRight.position.set(x + halfWidth, height * 0.4, z + i);
        boardMeshRight.castShadow = true;
        fenceGroup.add(boardMeshRight);
    }
    
    fenceGroup.position.set(x, 0, z);
    scene.add(fenceGroup);
    
    // Store fence for collision detection
    fences.push({
        position: { x, z },
        size: { width, depth, height },
        mesh: fenceGroup
    });
}

// Create roads/streets
function createRoad(x, z, width, depth) {
    const roadGeometry = new THREE.PlaneGeometry(width, depth);
    const roadMaterial = new THREE.MeshStandardMaterial({ color: 0x404040 });
    const road = new THREE.Mesh(roadGeometry, roadMaterial);
    road.rotation.x = -Math.PI / 2;
    road.position.set(x, 0.1, z);
    road.receiveShadow = true;
    scene.add(road);
    
    // Road markings (optional center line)
    if (width > 10) {
        const lineGeometry = new THREE.PlaneGeometry(0.3, depth * 0.9);
        const lineMaterial = new THREE.MeshStandardMaterial({ color: 0xffff00 });
        const line = new THREE.Mesh(lineGeometry, lineMaterial);
        line.rotation.x = -Math.PI / 2;
        line.position.set(x, 0.11, z);
        scene.add(line);
    }
}

// Create organized town with streets (grid layout with proper spacing)
// Main streets - بزرگ‌تر برای فاصله بیشتر
createRoad(0, 0, 170, 5); // Main horizontal street
createRoad(0, 0, 5, 170); // Main vertical street

// Create town buildings in organized blocks with streets between them
// Block spacing: 30 units between house centers (15 house + 15 street) - فاصله بیشتر
const blockSpacing = 30;
const houseSize = 15;

// Row 1 (north)
createHouse(-60, 60);
createRoad(-30, 60, 5, 30); // Street
createHouse(0, 60);
createRoad(30, 60, 5, 30);
createHouse(60, 60);

// Row 2
createHouse(-60, 30);
createRoad(-30, 30, 5, 30);
createHouse(0, 30);
createRoad(30, 30, 5, 30);
createHouse(60, 30);

// Row 3 (center with shops and leader's house)
createRoad(-60, 0, 30, 5); // Cross street
createHouse(-60, 0);
createRoad(-30, 0, 5, 30);
createShop(0, -30);
createRoad(0, -15, 30, 5); // Cross street
createHouse(0, 0, 15, 15, 12); // Leader's house
createRoad(30, 0, 5, 30);
createShop(0, 30);
createHouse(60, 0);
createRoad(60, 0, 30, 5);

// Row 4
createHouse(-60, -30);
createRoad(-30, -30, 5, 30);
createHouse(0, -30);
createRoad(30, -30, 5, 30);
createHouse(60, -30);

// Row 5 (south)
createHouse(-60, -60);
createRoad(-30, -60, 5, 30);
createHouse(0, -60);
createRoad(30, -60, 5, 30);
createHouse(60, -60);

// Create fence around town (at town boundaries) - بزرگ‌تر برای فاصله بیشتر خانه‌ها
createFence(0, 0, 150, 150, 3); // بزرگ‌تر از townSize برای فاصله بیشتر

// ========== Create Forest Area (East of town) ==========
function createTree(x, z, height = 8) {
    const treeGroup = new THREE.Group();
    
    // Trunk
    const trunkGeometry = new THREE.CylinderGeometry(0.5, 0.6, height, 8);
    const trunkMaterial = new THREE.MeshStandardMaterial({ color: 0x4a4a2a });
    const trunk = new THREE.Mesh(trunkGeometry, trunkMaterial);
    trunk.position.y = height / 2;
    treeGroup.add(trunk);
    
    // Leaves
    const leavesGeometry = new THREE.ConeGeometry(3, height * 0.8, 8);
    const leavesMaterial = new THREE.MeshStandardMaterial({ color: 0x2d5016 });
    const leaves = new THREE.Mesh(leavesGeometry, leavesMaterial);
    leaves.position.y = height * 0.7;
    treeGroup.add(leaves);
    
    treeGroup.position.set(x, 0, z);
    treeGroup.castShadow = true;
    treeGroup.receiveShadow = true;
    scene.add(treeGroup);
    
    // Add to obstacles for collision
    const treeObstacle = {
        position: { x, z },
        mesh: treeGroup,
        type: 'tree'
    };
    obstacles.push(treeObstacle);
    
    return treeGroup;
}

// Create forest area (east of town, x > 60)
const forestArea = {
    startX: 70,
    endX: 150,
    startZ: -100,
    endZ: 100
};

// Spawn trees in forest
for (let i = 0; i < 80; i++) {
    const x = forestArea.startX + Math.random() * (forestArea.endX - forestArea.startX);
    const z = forestArea.startZ + Math.random() * (forestArea.endZ - forestArea.startZ);
    const treeHeight = 6 + Math.random() * 6;
    createTree(x, z, treeHeight);
}

// Forest enemies will spawn in this area (handled in enemy spawning logic)

// ========== Loot System ==========
const loots = [];

function createLootChest(parentGroup, houseWidth, houseDepth) {
    const chestGeometry = new THREE.BoxGeometry(1, 0.8, 1);
    const chestMaterial = new THREE.MeshStandardMaterial({ color: 0x8B4513 });
    const chest = new THREE.Mesh(chestGeometry, chestMaterial);
    chest.position.set(0, 0.4, -houseDepth / 4); // Inside house
    chest.castShadow = true;
    chest.receiveShadow = true;
    
    // Add gold glow
    const glowGeometry = new THREE.BoxGeometry(1.1, 0.9, 1.1);
    const glowMaterial = new THREE.MeshBasicMaterial({ 
        color: 0xffd700,
        transparent: true,
        opacity: 0.3
    });
    const glow = new THREE.Mesh(glowGeometry, glowMaterial);
    chest.add(glow);
    
    parentGroup.add(chest);
    
    return chest;
}

// ========== NPCs ==========
function createNPC(x, z, name, dialogue, type = 'neutral') {
    const npcGeometry = new THREE.CylinderGeometry(0.5, 0.5, 2, 8);
    const npcMaterial = new THREE.MeshStandardMaterial({ color: type === 'leader' ? 0x4169E1 : 0x32CD32 });
    const npc = new THREE.Mesh(npcGeometry, npcMaterial);
    npc.position.set(x, 1, z);
    npc.castShadow = true;
    npc.receiveShadow = true;
    
    // Add head
    const headGeometry = new THREE.SphereGeometry(0.4, 8, 8);
    const headMaterial = new THREE.MeshStandardMaterial({ color: 0xffdbac });
    const head = new THREE.Mesh(headGeometry, headMaterial);
    head.position.set(0, 1.5, 0);
    npc.add(head);
    
    npc.npcData = {
        name: name,
        dialogue: dialogue,
        type: type,
        position: { x, z }
    };
    
    scene.add(npc);
    storyState.npcs.push(npc);
    
    return npc;
}

// Create leader NPC
createNPC(0, -10, 'رهبر شهر', 'به شهر خوش آمدید! دشمنان در جنگل دیده شده‌اند. لطفاً آن‌ها را نابود کنید.', 'leader');

// ========== Interaction System ==========
let nearbyInteractable = null;

function interact() {
    if (gameState.gameOver || gameState.gameWon || !gameStarted) return;
    
    const playerPos = camera.position;
    const interactionRange = 5;
    
    // Check NPCs
    for (const npc of storyState.npcs) {
        const npcPos = new THREE.Vector3(npc.position.x, playerPos.y, npc.position.z);
        const distance = playerPos.distanceTo(npcPos);
        
        if (distance < interactionRange) {
            showDialogue(npc.npcData.name, npc.npcData.dialogue);
            
            // Complete mission if talking to leader
            if (npc.npcData.type === 'leader' && storyState.currentMission === 1) {
                completeMission(1);
            }
            return;
        }
    }
    
    // Check buildings
    for (const building of buildings) {
        const buildingPos = new THREE.Vector3(building.position.x, playerPos.y, building.position.z);
        const distance = playerPos.distanceTo(buildingPos);
        
        if (distance < interactionRange && building.interactable) {
            if (building.type === 'house') {
                if (!building.lootCollected && building.lootChest) {
                    // Collect loot
                    collectLoot(building);
                } else {
                    showDialogue('خانه', 'این خانه قبلاً جستجو شده است.');
                }
            } else if (building.type === 'shop') {
                showDialogue('فروشگاه', 'فروشگاه - می‌توانید مهمات خریداری کنید.');
            }
            return;
        }
    }
}

function showDialogue(name, text) {
    const dialogueBox = document.getElementById('dialogueBox');
    if (dialogueBox) {
        document.getElementById('dialogueName').textContent = name;
        document.getElementById('dialogueText').textContent = text;
        dialogueBox.style.display = 'block';
        
        setTimeout(() => {
            dialogueBox.style.display = 'none';
        }, 5000);
    }
}

function collectLoot(building) {
    if (building.lootCollected) return;
    
    building.lootCollected = true;
    
    // Give loot (ammo, health, score)
    const ammoGain = Math.floor(Math.random() * 50) + 30;
    const healthGain = Math.floor(Math.random() * 30) + 20;
    const scoreGain = Math.floor(Math.random() * 200) + 100;
    
    gameState.reserveAmmo += ammoGain;
    gameState.playerHealth = Math.min(gameState.maxPlayerHealth, gameState.playerHealth + healthGain);
    gameState.score += scoreGain;
    gameState.lootCollected++;
    
    // Hide loot chest visually
    if (building.lootChest) {
        building.lootChest.visible = false;
    }
    
    showDialogue('لوت پیدا شد!', `مهمات: +${ammoGain} | سلامت: +${healthGain} | امتیاز: +${scoreGain}`);
    updateUI();
    
    // Check mission 2 completion
    if (storyState.currentMission === 2 && missions[2]) {
        if (gameState.lootCollected >= missions[2].lootRequired) {
            completeMission(2);
        }
    }
}

function completeMission(missionId) {
    if (!storyState.completedMissions.includes(missionId)) {
        storyState.completedMissions.push(missionId);
        storyState.currentMission = missionId + 1;
        
        if (missions[storyState.currentMission]) {
            updateMissionUI();
            showDialogue('سیستم', `ماموریت ${missions[missionId].title} تکمیل شد! ماموریت جدید: ${missions[storyState.currentMission].title}`);
        }
    }
}

function updateMissionUI() {
    const missionUI = document.getElementById('missionInfo');
    const missionContent = document.getElementById('missionContent');
    if (missionUI && missionContent && missions[storyState.currentMission]) {
        const mission = missions[storyState.currentMission];
        missionContent.innerHTML = `<strong style="color: #4CAF50;">${mission.title}</strong><br>${mission.description}`;
        if (missionUI.style.display === 'none') {
            missionUI.style.display = 'block';
        }
    }
}

// ========== Obstacles ==========
function createObstacle(x, z, size = 3) {
    const geometry = new THREE.BoxGeometry(size, size * 2, size);
    const material = new THREE.MeshStandardMaterial({ color: 0x666688 });
    const obstacle = new THREE.Mesh(geometry, material);
    obstacle.position.set(x, size, z);
    obstacle.castShadow = true;
    obstacle.receiveShadow = true;
    scene.add(obstacle);
    obstacles.push(obstacle);
    return obstacle;
}

// Obstacles will be created when level starts

// ========== Bullets ==========
const bullets = [];
const bulletGeometry = new THREE.SphereGeometry(0.1, 8, 8);
const bulletMaterial = new THREE.MeshBasicMaterial({ color: 0xffff00 });

// Recoil system
let recoilOffset = 0;
let currentRecoil = 0;

function createBullet() {
    const bullet = new THREE.Mesh(bulletGeometry, bulletMaterial.clone());
    bullet.castShadow = true;
    
    const direction = new THREE.Vector3();
    camera.getWorldDirection(direction);
    
    // Add spread based on recoil (more realistic shooting)
    const spread = currentRecoil * 0.02; // Spread angle based on recoil
    const spreadX = (Math.random() - 0.5) * spread;
    const spreadY = (Math.random() - 0.5) * spread;
    
    // Apply spread to direction
    const euler = new THREE.Euler(
        Math.atan2(direction.y, Math.sqrt(direction.x * direction.x + direction.z * direction.z)) + spreadY,
        Math.atan2(direction.x, direction.z) + spreadX,
        0
    );
    
    direction.x = Math.sin(euler.y) * Math.cos(euler.x);
    direction.z = Math.cos(euler.y) * Math.cos(euler.x);
    direction.y = Math.sin(euler.x);
    direction.normalize();
    
    bullet.position.copy(camera.position);
    bullet.position.y -= 0.5;
    bullet.velocity = direction.clone().multiplyScalar(2.5); // Slightly faster bullets
    
    scene.add(bullet);
    bullets.push(bullet);
    
    return bullet;
}

// ========== Gun/Weapon ==========
let lastShotTime = 0;
const fireRate = 150; // milliseconds between shots

function shoot() {
    if (gameState.gameOver || gameState.gameWon || gameState.isReloading || !gameStarted) return;
    
    const currentTime = Date.now();
    if (currentTime - lastShotTime < fireRate) return;
    
    if (gameState.ammo > 0) {
        createBullet();
        gameState.ammo--;
        lastShotTime = currentTime;
        
        // Recoil accumulation (increases spread)
        currentRecoil += 0.5;
        currentRecoil = Math.min(currentRecoil, 10); // Max recoil
        
        // Reduce recoil over time
        setTimeout(() => {
            currentRecoil = Math.max(0, currentRecoil - 0.3);
        }, 200);
        
        // Gun recoil animation (visual feedback)
        const recoilAmount = 0.15;
        gunGroup.position.z += recoilAmount;
        gunGroup.rotation.x += 0.15;
        gunGroup.position.y -= 0.05;
        
        setTimeout(() => {
            gunGroup.position.z -= recoilAmount;
            gunGroup.rotation.x -= 0.15;
            gunGroup.position.y += 0.05;
        }, 150);
        
        updateUI();
    } else {
        reload();
    }
}

// Reset recoil when not shooting
setInterval(() => {
    if (Date.now() - lastShotTime > 500) {
        currentRecoil = Math.max(0, currentRecoil - 0.5);
    }
}, 100);

function reload() {
    if (gameState.isReloading || gameState.ammo >= gameState.maxAmmo || gameState.reserveAmmo === 0) return;
    
    gameState.isReloading = true;
    currentRecoil = 0; // Reset recoil on reload
    document.getElementById('reloadIndicator').style.display = 'block';
    
    setTimeout(() => {
        const needed = gameState.maxAmmo - gameState.ammo;
        const reloadAmount = Math.min(needed, gameState.reserveAmmo);
        gameState.ammo += reloadAmount;
        gameState.reserveAmmo -= reloadAmount;
        gameState.isReloading = false;
        document.getElementById('reloadIndicator').style.display = 'none';
        updateUI();
    }, 2000); // 2 second reload time
}

// Zoom controls - will be set up after canvas is initialized
function setupCanvasEventListeners() {
    if (!canvas) return;
    
    canvas.addEventListener('wheel', (event) => {
        if (gameState.gameOver || gameState.gameWon) return;
        event.preventDefault();
        
        if (event.deltaY > 0) {
            // Zoom out
            isZoomed = false;
            currentFOV = defaultFOV;
        } else {
            // Zoom in
            isZoomed = true;
            currentFOV = zoomedFOV;
        }
    });

    canvas.addEventListener('mousedown', (event) => {
        // Focus canvas to ensure keyboard events work
        canvas.focus();
        
        if (event.button === 0) {
            // Left click - shoot or request pointer lock
            if (document.pointerLockElement === canvas) {
                shoot();
            } else {
                // Request pointer lock on first click
                canvas.requestPointerLock();
            }
        } else if (event.button === 2) {
            // Right click for zoom
            event.preventDefault();
            isZoomed = !isZoomed;
            currentFOV = isZoomed ? zoomedFOV : defaultFOV;
        }
    });
    
    // Also focus on click anywhere on canvas
    canvas.addEventListener('click', () => {
        canvas.focus();
    });

    canvas.addEventListener('contextmenu', (event) => {
        event.preventDefault(); // Prevent right-click menu
    });
}

// ========== Enemies ==========
const enemies = [];
const enemyGeometry = new THREE.ConeGeometry(1, 3, 8);
const enemyMaterial = new THREE.MeshStandardMaterial({ color: 0xff0000 });

function createEnemy(x, z) {
    const enemy = new THREE.Mesh(enemyGeometry, enemyMaterial.clone());
    enemy.position.set(x, 1.5, z);
    enemy.castShadow = true;
    enemy.receiveShadow = true;
    
    enemy.health = gameConfig.enemyHealth;
    enemy.maxHealth = gameConfig.enemyHealth;
    enemy.speed = gameConfig.enemySpeed;
    enemy.damage = gameConfig.enemyDamage;
    enemy.lastAttackTime = 0;
    enemy.attackCooldown = 1500;
    enemy.lastShootTime = 0;
    enemy.shootCooldown = gameConfig.enemyShootCooldown;
    enemy.canShoot = true;
    
    // Add eye
    const eyeGeometry = new THREE.SphereGeometry(0.2, 8, 8);
    const eyeMaterial = new THREE.MeshBasicMaterial({ color: 0xffff00 });
    const eye = new THREE.Mesh(eyeGeometry, eyeMaterial);
    eye.position.set(0, 0.5, 0.8);
    enemy.add(eye);
    
    scene.add(enemy);
    enemies.push(enemy);
    
    return enemy;
}

// Enemy bullets
const enemyBullets = [];
const enemyBulletGeometry = new THREE.SphereGeometry(0.08, 8, 8);
const enemyBulletMaterial = new THREE.MeshBasicMaterial({ color: 0xff4444 });

function createEnemyBullet(enemy) {
    const bullet = new THREE.Mesh(enemyBulletGeometry, enemyBulletMaterial.clone());
    bullet.castShadow = true;
    
    const direction = new THREE.Vector3();
    direction.subVectors(camera.position, enemy.position).normalize();
    direction.y = 0;
    
    bullet.position.copy(enemy.position);
    bullet.position.y += 1.5;
    bullet.velocity = direction.clone().multiplyScalar(0.1);
    
    scene.add(bullet);
    enemyBullets.push(bullet);
    
    return bullet;
}

// Spawn system - gradual spawning (no limits for open world)
let enemiesSpawned = 0;
let maxEnemiesAtOnce = 15; // Can have more enemies
let totalEnemiesToSpawn = 999; // No limit
let lastSpawnTime = 0;
let spawnInterval = 8000;

function spawnEnemy() {
    if (enemiesSpawned >= totalEnemiesToSpawn) return;
    if (enemies.length >= maxEnemiesAtOnce) return;
    
    let x, z;
    let attempts = 0;
    
    // Spawn enemies closer to town - بیشتر دشمنان نزدیک شهر spawn شوند
    do {
        // 60% chance to spawn near town (coming towards town), 40% in forest
        if (Math.random() < 0.6) {
            // Spawn near town boundaries (coming towards town)
            const angle = Math.random() * Math.PI * 2;
            const distance = 80 + Math.random() * 40; // 80 to 120 units from center
            x = Math.cos(angle) * distance;
            z = Math.sin(angle) * distance;
        } else {
            // Forest area (east of town)
            x = 70 + Math.random() * 80; // 70 to 150
            z = -100 + Math.random() * 200; // -100 to 100
        }
        attempts++;
    } while (
        (Math.abs(x - camera.position.x) < 20 ||
        Math.abs(z - camera.position.z) < 20) &&
        attempts < 20
    );
    
    createEnemy(x, z);
    enemiesSpawned++;
}

// ========== Boss Enemy ==========
let boss = null;

function createBoss() {
    const bossGeometry = new THREE.BoxGeometry(4, 6, 4);
    const bossMaterial = new THREE.MeshStandardMaterial({ color: 0x8b0000 });
    const bossMesh = new THREE.Mesh(bossGeometry, bossMaterial);
    
    let x, z;
    do {
        x = (Math.random() - 0.5) * 60;
        z = (Math.random() - 0.5) * 60;
    } while (
        Math.abs(x - camera.position.x) < 15 ||
        Math.abs(z - camera.position.z) < 15
    );
    
    bossMesh.position.set(x, 3, z);
    bossMesh.castShadow = true;
    bossMesh.receiveShadow = true;
    
    // Add glowing eyes
    for (let i = -1; i <= 1; i += 2) {
        const eyeGeometry = new THREE.SphereGeometry(0.5, 8, 8);
        const eyeMaterial = new THREE.MeshBasicMaterial({ 
            color: 0xff0000,
            emissive: 0xff0000,
            emissiveIntensity: 1
        });
        const eye = new THREE.Mesh(eyeGeometry, eyeMaterial);
        eye.position.set(i * 1, 1, 2);
        bossMesh.add(eye);
    }
    
    scene.add(bossMesh);
    
    boss = {
        mesh: bossMesh,
        health: 500,
        maxHealth: 500,
        speed: 0.04,
        damage: 25,
        lastAttackTime: 0,
        attackCooldown: 800,
        lastShootTime: 0,
        shootCooldown: 2000
    };
    
    gameState.bossSpawned = true;
    document.getElementById('bossHealthBar').style.display = 'block';
    updateBossHealthBar();
}

// Boss shoots projectiles
function createBossProjectile(position, target) {
    const projGeometry = new THREE.SphereGeometry(0.3, 8, 8);
    const projMaterial = new THREE.MeshBasicMaterial({ 
        color: 0xff0000,
        emissive: 0xff0000
    });
    const projectile = new THREE.Mesh(projGeometry, projMaterial);
    projectile.position.copy(position);
    
    const direction = new THREE.Vector3();
    direction.subVectors(target, position).normalize();
    projectile.velocity = direction.clone().multiplyScalar(0.15);
    
    scene.add(projectile);
    return projectile;
}

const bossProjectiles = [];

// ========== Collision Detection ==========
const raycaster = new THREE.Raycaster();

function checkCollision(pos1, pos2, radius1, radius2) {
    const distance = pos1.distanceTo(pos2);
    return distance < (radius1 + radius2);
}

function checkObstacleCollision(position, radius = 1) {
    try {
        for (const obstacle of obstacles) {
            if (!obstacle || !obstacle.position) continue;
            
            const obstaclePos = new THREE.Vector3(
                obstacle.position.x,
                position.y,
                obstacle.position.z
            );
            
            // برای درخت‌ها، فقط collision با تنه را چک می‌کنیم (نه با برگ‌ها)
            let obstacleRadius = 2; // پیش‌فرض
            if (obstacle.type === 'tree') {
                obstacleRadius = 0.8; // تنه درخت کوچک‌تر است
            }
            
            if (checkCollision(position, obstaclePos, radius, obstacleRadius)) {
                return true;
            }
        }
    } catch (error) {
        console.error('Error in checkObstacleCollision:', error);
        return false; // در صورت خطا، collision را false برگردان
    }
    return false;
}

// Check collision with buildings (walls, roofs, etc.)
function checkBuildingCollision(position, radius = 1) {
    for (const building of buildings) {
        const buildingPos = new THREE.Vector3(building.position.x, 0, building.position.z);
        const size = building.size;
        
        // Check if position is within building bounds (including walls)
        // Only check horizontal collision, not vertical (player can be above buildings)
        const halfWidth = size.width / 2 + radius;
        const halfDepth = size.depth / 2 + radius;
        
        // Only check if player is at ground level or inside building height
        if (position.y <= size.height + radius) {
            const isInXRange = position.x >= buildingPos.x - halfWidth &&
                              position.x <= buildingPos.x + halfWidth;
            const isInZRange = position.z >= buildingPos.z - halfDepth &&
                              position.z <= buildingPos.z + halfDepth;
            
            if (isInXRange && isInZRange) {
                // Door is on the front wall (positive Z side) at center X
                const doorWidth = 4; // باید با doorWidth در createHouse یکسان باشد
                const doorZ = buildingPos.z + size.depth / 2;
                
                // Check if player is at the door position (front wall, center X)
                const isAtDoorX = Math.abs(position.x - buildingPos.x) < doorWidth / 2 + radius;
                const isAtDoorZ = Math.abs(position.z - doorZ) < 0.8; // Allow some tolerance
                
                // Allow entry/exit through door
                if (isAtDoorX && isAtDoorZ) {
                    // Player is at door, allow movement through it
                    continue;
                }
                
                // Check if player is inside the building (through door)
                // Inside means between the walls (not touching walls)
                const wallThickness = 0.3;
                const isInside = position.x > buildingPos.x - size.width / 2 + wallThickness + radius &&
                                position.x < buildingPos.x + size.width / 2 - wallThickness - radius &&
                                position.z > buildingPos.z - size.depth / 2 + wallThickness + radius &&
                                position.z < buildingPos.z + size.depth / 2 - wallThickness - radius;
                
                if (isInside) {
                    // Player is inside building, allow movement
                    continue;
                }
                
                // Check if player is trying to go through side or back walls
                // Side walls (left and right)
                const isAtLeftWall = Math.abs(position.x - (buildingPos.x - size.width / 2)) < wallThickness + radius &&
                                    position.z >= buildingPos.z - size.depth / 2 &&
                                    position.z <= buildingPos.z + size.depth / 2;
                const isAtRightWall = Math.abs(position.x - (buildingPos.x + size.width / 2)) < wallThickness + radius &&
                                     position.z >= buildingPos.z - size.depth / 2 &&
                                     position.z <= buildingPos.z + size.depth / 2;
                
                // Back wall (negative Z)
                const isAtBackWall = Math.abs(position.z - (buildingPos.z - size.depth / 2)) < wallThickness + radius &&
                                    position.x >= buildingPos.x - size.width / 2 &&
                                    position.x <= buildingPos.x + size.width / 2;
                
                // Front wall (positive Z) - but not at door
                const isAtFrontWall = Math.abs(position.z - doorZ) < wallThickness + radius &&
                                    !isAtDoorX; // Not at door position
                
                if (isAtLeftWall || isAtRightWall || isAtBackWall || isAtFrontWall) {
                    // Collision with wall
                    return true;
                }
            }
        }
    }
    return false;
}

// Check collision with boundary walls
function checkWallCollision(position, radius = 1) {
    const boundarySize = 200;
    const wallThickness = 2.5;
    
    // Check all four boundary walls
    if (position.x <= -boundarySize + wallThickness + radius || 
        position.x >= boundarySize - wallThickness - radius ||
        position.z <= -boundarySize + wallThickness + radius || 
        position.z >= boundarySize - wallThickness - radius) {
        return true;
    }
    return false;
}

// Check collision with town fence
function checkFenceCollision(position, radius = 1) {
    for (const fence of fences) {
        const fencePos = new THREE.Vector3(fence.position.x, 0, fence.position.z);
        const size = fence.size;
        
        // Fence boundaries
        const fenceLeft = fencePos.x - size.width / 2;
        const fenceRight = fencePos.x + size.width / 2;
        const fenceTop = fencePos.z + size.depth / 2;
        const fenceBottom = fencePos.z - size.depth / 2;
        
        // Fence thickness (including posts and boards)
        const fenceThickness = 0.6;
        
        // Check if player is trying to cross the fence from outside to inside or vice versa
        // Top fence (positive Z)
        if (position.z >= fenceTop - fenceThickness - radius && 
            position.z <= fenceTop + fenceThickness + radius &&
            position.x >= fenceLeft - radius &&
            position.x <= fenceRight + radius &&
            position.y >= 0 &&
            position.y <= size.height + radius) {
            return true;
        }
        
        // Bottom fence (negative Z)
        if (position.z >= fenceBottom - fenceThickness - radius && 
            position.z <= fenceBottom + fenceThickness + radius &&
            position.x >= fenceLeft - radius &&
            position.x <= fenceRight + radius &&
            position.y >= 0 &&
            position.y <= size.height + radius) {
            return true;
        }
        
        // Left fence (negative X)
        if (position.x >= fenceLeft - fenceThickness - radius && 
            position.x <= fenceLeft + fenceThickness + radius &&
            position.z >= fenceBottom - radius &&
            position.z <= fenceTop + radius &&
            position.y >= 0 &&
            position.y <= size.height + radius) {
            return true;
        }
        
        // Right fence (positive X)
        if (position.x >= fenceRight - fenceThickness - radius && 
            position.x <= fenceRight + fenceThickness + radius &&
            position.z >= fenceBottom - radius &&
            position.z <= fenceTop + radius &&
            position.y >= 0 &&
            position.y <= size.height + radius) {
            return true;
        }
    }
    return false;
}

// Check if there's a clear line of sight (no walls/buildings/obstacles blocking)
function hasLineOfSight(from, to) {
    const direction = new THREE.Vector3().subVectors(to, from).normalize();
    const distance = from.distanceTo(to);
    
    raycaster.set(from, direction);
    
    // Collect all meshes that could block the shot
    const blockers = [];
    
    // Add building walls
    for (const building of buildings) {
        building.mesh.traverse((child) => {
            if (child instanceof THREE.Mesh && child !== building.lootChest) {
                blockers.push(child);
            }
        });
    }
    
    // Add obstacles
    for (const obstacle of obstacles) {
        blockers.push(obstacle);
    }
    
    // Add fences
    for (const fence of fences) {
        fence.mesh.traverse((child) => {
            if (child instanceof THREE.Mesh) {
                blockers.push(child);
            }
        });
    }
    
    // Check raycast
    const intersects = raycaster.intersectObjects(blockers, false);
    
    if (intersects.length > 0) {
        // If the first intersection is closer than the target, there's a blocker
        if (intersects[0].distance < distance - 0.5) {
            return false;
        }
    }
    
    return true;
}

// ========== Game Loop ==========
let lastTime = 0;

function animate() {
    requestAnimationFrame(animate);
    
    if (!renderer || !camera) {
        return;
    }
    
    const currentTime = Date.now();
    const deltaTime = currentTime - lastTime;
    lastTime = currentTime;
    
    if (gameState.gameOver || gameState.gameWon || !gameStarted) {
        // Still render even if game is paused
        renderer.render(scene, camera);
        return;
    }
    
    // Debug: Log movement state occasionally
    if (Math.random() < 0.01) {
        console.log('Movement state:', {
            moveForward,
            moveBackward,
            moveLeft,
            moveRight,
            gameStarted,
            velocity: { x: player.velocity.x, z: player.velocity.z },
            position: { x: camera.position.x, y: camera.position.y, z: camera.position.z }
        });
    }
    
    // Smooth zoom transition
    camera.fov += (currentFOV - camera.fov) * 0.1;
    camera.updateProjectionMatrix();
    
    // Update player movement
    let speed = isRunning ? player.runSpeed : player.speed;
    if (isCrouching) {
        speed *= 0.5; // Slower when crouching
    }
    
    // Apply friction
    player.velocity.x *= 0.9;
    player.velocity.z *= 0.9;
    
    const direction = new THREE.Vector3();
    
    if (moveForward) {
        direction.z -= 1;
    }
    if (moveBackward) {
        direction.z += 1;
    }
    if (moveLeft) {
        direction.x -= 1;
    }
    if (moveRight) {
        direction.x += 1;
    }
    
    // Only apply movement if a key is pressed
    if (direction.length() > 0) {
        // Store original direction values before normalization
        const inputX = direction.x;
        const inputZ = direction.z;
        
        // Get camera's forward direction (horizontal only)
        const cameraDirection = new THREE.Vector3();
        camera.getWorldDirection(cameraDirection);
        cameraDirection.y = 0;
        cameraDirection.normalize();
        
        // Get camera's right direction
        const cameraRight = new THREE.Vector3();
        cameraRight.crossVectors(cameraDirection, new THREE.Vector3(0, 1, 0));
        cameraRight.normalize();
        
        // Calculate movement direction relative to camera
        const moveDirection = new THREE.Vector3();
        moveDirection.addScaledVector(cameraDirection, -inputZ); // Forward/backward (negative Z is forward)
        moveDirection.addScaledVector(cameraRight, inputX); // Left/right
        moveDirection.normalize();
        moveDirection.multiplyScalar(speed);
        
        player.velocity.x += moveDirection.x;
        player.velocity.z += moveDirection.z;
    }
    
    // Gravity
    player.velocity.y -= 0.01;
    
    // Apply velocity
    const newPosition = new THREE.Vector3();
    newPosition.copy(camera.position);
    newPosition.x += player.velocity.x;
    newPosition.z += player.velocity.z;
    newPosition.y += player.velocity.y;
    
    // Ground collision and crouch
    if (newPosition.y < 5) {
        newPosition.y = isCrouching ? 3.5 : 5; // Lower camera when crouching
        player.velocity.y = 0;
        canJump = true;
    }
    
    // Check collisions (obstacles, buildings, walls, fences) - با try-catch برای جلوگیری از کرش
    try {
        const hasObstacleCollision = checkObstacleCollision(newPosition, 1.5);
        const hasBuildingCollision = checkBuildingCollision(newPosition, 1.5);
        const hasWallCollision = checkWallCollision(newPosition, 1.5);
        const hasFenceCollision = checkFenceCollision(newPosition, 1.5);
        
        if (!hasObstacleCollision && !hasBuildingCollision && !hasWallCollision && !hasFenceCollision) {
            camera.position.copy(newPosition);
        } else {
            // Only stop velocity if we're actually colliding
            // Try to move in X or Z direction separately if one is blocked
            const testX = new THREE.Vector3(newPosition.x, camera.position.y, camera.position.z);
            const testZ = new THREE.Vector3(camera.position.x, camera.position.y, newPosition.z);
            
            if (!checkObstacleCollision(testX, 1.5) && !checkBuildingCollision(testX, 1.5) && 
                !checkWallCollision(testX, 1.5) && !checkFenceCollision(testX, 1.5)) {
                camera.position.x = newPosition.x;
            } else {
                player.velocity.x = 0;
            }
            
            if (!checkObstacleCollision(testZ, 1.5) && !checkBuildingCollision(testZ, 1.5) && 
                !checkWallCollision(testZ, 1.5) && !checkFenceCollision(testZ, 1.5)) {
                camera.position.z = newPosition.z;
            } else {
                player.velocity.z = 0;
            }
        }
    } catch (error) {
        console.error('Error in collision detection:', error);
        // در صورت خطا، فقط موقعیت را به‌روز کن (بدون collision check)
        camera.position.copy(newPosition);
    }
    
    // Boundary check (much larger world - 400x400)
    if (Math.abs(camera.position.x) > 195) {
        camera.position.x = Math.sign(camera.position.x) * 195;
    }
    if (Math.abs(camera.position.z) > 195) {
        camera.position.z = Math.sign(camera.position.z) * 195;
    }
    
    // Update bullets
    for (let i = bullets.length - 1; i >= 0; i--) {
        const bullet = bullets[i];
        bullet.position.add(bullet.velocity);
        
        // Remove if too far
        if (bullet.position.distanceTo(camera.position) > 100) {
            scene.remove(bullet);
            bullets.splice(i, 1);
            continue;
        }
        
        // Check bullet-enemy collision with line of sight
        for (let j = enemies.length - 1; j >= 0; j--) {
            const enemy = enemies[j];
            const enemyPos = new THREE.Vector3(
                enemy.position.x,
                enemy.position.y + 1, // Center of enemy
                enemy.position.z
            );
            
            if (checkCollision(bullet.position, enemyPos, 0.1, 1.5)) {
                // Check if there's a clear line of sight from bullet origin to enemy
                const bulletOrigin = bullet.position.clone().sub(bullet.velocity.clone().normalize().multiplyScalar(0.5));
                if (hasLineOfSight(bulletOrigin, enemyPos)) {
                    // Damage based on enemy max health (2 shots for easy, more for harder enemies)
                    const damage = Math.max(40, enemy.maxHealth * 0.5);
                    enemy.health -= damage;
                    scene.remove(bullet);
                    bullets.splice(i, 1);
                    
                    if (enemy.health <= 0) {
                        scene.remove(enemy);
                        enemies.splice(j, 1);
                        gameState.score += 100;
                        gameState.enemiesKilled++;
                        
                        // Spawn boss after killing enough enemies
                        if (!gameState.bossSpawned && gameState.enemiesKilled >= gameState.enemiesToKillBeforeBoss) {
                            createBoss();
                        }
                    }
                    updateUI();
                    break;
                } else {
                    // Bullet hit a wall/building, remove it
                    scene.remove(bullet);
                    bullets.splice(i, 1);
                    break;
                }
            }
        }
        
        // Check bullet collision with buildings/walls (more accurate)
        let bulletHitWall = false;
        for (const building of buildings) {
            const buildingPos = new THREE.Vector3(building.position.x, 0, building.position.z);
            const buildingSize = building.size;
            
            // Check if bullet is within building bounds
            if (bullet.position.x >= buildingPos.x - buildingSize.width / 2 &&
                bullet.position.x <= buildingPos.x + buildingSize.width / 2 &&
                bullet.position.z >= buildingPos.z - buildingSize.depth / 2 &&
                bullet.position.z <= buildingPos.z + buildingSize.depth / 2 &&
                bullet.position.y >= 0 &&
                bullet.position.y <= buildingSize.height) {
                scene.remove(bullet);
                bullets.splice(i, 1);
                bulletHitWall = true;
                break;
            }
        }
        
        if (bulletHitWall) continue;
        
        // Check bullet collision with obstacles
        for (const obstacle of obstacles) {
            const obstaclePos = new THREE.Vector3(
                obstacle.position.x,
                bullet.position.y,
                obstacle.position.z
            );
            if (checkCollision(bullet.position, obstaclePos, 0.1, 2)) {
                scene.remove(bullet);
                bullets.splice(i, 1);
                break;
            }
        }
        
        // Check bullet-boss collision
        if (boss && checkCollision(
            bullet.position,
            boss.mesh.position,
            0.1,
            2.5
        )) {
            boss.health -= 25;
            scene.remove(bullet);
            bullets.splice(i, 1);
            updateBossHealthBar();
            
            if (boss.health <= 0) {
                scene.remove(boss.mesh);
                gameState.score += 1000;
                gameState.gameWon = true;
                showWinScreen();
            }
            updateUI();
            break;
        }
        
        // Check bullet-obstacle collision
        for (const obstacle of obstacles) {
            const obstaclePos = new THREE.Vector3(
                obstacle.position.x,
                bullet.position.y,
                obstacle.position.z
            );
            if (checkCollision(bullet.position, obstaclePos, 0.1, 2)) {
                scene.remove(bullet);
                bullets.splice(i, 1);
                break;
            }
        }
    }
    
    // Gradual enemy spawning (only if game started)
    if (gameStarted && currentTime - lastSpawnTime > spawnInterval && !gameState.bossSpawned) {
        spawnEnemy();
        lastSpawnTime = currentTime;
    }
    
    // Update enemies - با سرعت بیشتر و تعقیب بهتر
    for (const enemy of enemies) {
        const direction = new THREE.Vector3();
        direction.subVectors(camera.position, enemy.position).normalize();
        direction.y = 0;
        
        // سرعت بیشتر وقتی به بازیکن نزدیک‌تر است
        const distanceToPlayer = enemy.position.distanceTo(camera.position);
        let speedMultiplier = 1.0;
        
        // اگر در شهر است (نزدیک مرکز)، سرعت بیشتری داشته باشد
        const distanceFromTownCenter = Math.sqrt(
            Math.pow(enemy.position.x, 2) + Math.pow(enemy.position.z, 2)
        );
        if (distanceFromTownCenter < 100) {
            speedMultiplier = 1.5; // 50% سریع‌تر در شهر
        }
        
        // اگر به بازیکن نزدیک است، سریع‌تر حرکت کند
        if (distanceToPlayer < 20) {
            speedMultiplier *= 1.3;
        }
        
        const moveDistance = enemy.speed * speedMultiplier;
        const newPos = enemy.position.clone();
        newPos.add(direction.multiplyScalar(moveDistance));
        
        // اگر collision دارد، سعی کن از کنار حرکت کنی
        if (!checkObstacleCollision(newPos, 1) &&
            !checkBuildingCollision(newPos, 1) &&
            !checkWallCollision(newPos, 1) &&
            !checkFenceCollision(newPos, 1)) {
            enemy.position.copy(newPos);
        } else {
            // اگر collision دارد، سعی کن از راست یا چپ حرکت کنی
            const rightDirection = new THREE.Vector3();
            rightDirection.crossVectors(direction, new THREE.Vector3(0, 1, 0)).normalize();
            
            // سعی کن از راست حرکت کنی
            const rightPos = enemy.position.clone();
            rightPos.add(rightDirection.multiplyScalar(moveDistance));
            if (!checkObstacleCollision(rightPos, 1) &&
                !checkBuildingCollision(rightPos, 1) &&
                !checkWallCollision(rightPos, 1) &&
                !checkFenceCollision(rightPos, 1)) {
                enemy.position.copy(rightPos);
            } else {
                // سعی کن از چپ حرکت کنی
                const leftPos = enemy.position.clone();
                leftPos.add(rightDirection.multiplyScalar(-moveDistance));
                if (!checkObstacleCollision(leftPos, 1) &&
                    !checkBuildingCollision(leftPos, 1) &&
                    !checkWallCollision(leftPos, 1) &&
                    !checkFenceCollision(leftPos, 1)) {
                    enemy.position.copy(leftPos);
                }
            }
        }
        
        // Enemy shooting (long range) - only if line of sight is clear
        if (distanceToPlayer > 3 && distanceToPlayer < 25 && 
            currentTime - enemy.lastShootTime > enemy.shootCooldown) {
            const enemyPos = new THREE.Vector3(
                enemy.position.x,
                enemy.position.y + 1.5,
                enemy.position.z
            );
            const playerPos = new THREE.Vector3(
                camera.position.x,
                camera.position.y,
                camera.position.z
            );
            
            // Check if enemy has line of sight to player
            if (hasLineOfSight(enemyPos, playerPos)) {
                createEnemyBullet(enemy);
                enemy.lastShootTime = currentTime;
            }
        }
        
        // Enemy melee attack (close range)
        if (distanceToPlayer < 3 && currentTime - enemy.lastAttackTime > enemy.attackCooldown) {
            gameState.playerHealth -= enemy.damage;
            enemy.lastAttackTime = currentTime;
            updateUI();
            
            if (gameState.playerHealth <= 0) {
                gameState.gameOver = true;
                showGameOverScreen();
            }
        }
        
        // Rotate enemy to face player
        enemy.lookAt(camera.position);
    }
    
    // Update enemy bullets
    for (let i = enemyBullets.length - 1; i >= 0; i--) {
        const bullet = enemyBullets[i];
        bullet.position.add(bullet.velocity);
        
        // Check collision with buildings/walls first
        let bulletHitWall = false;
        for (const building of buildings) {
            const buildingPos = new THREE.Vector3(building.position.x, 0, building.position.z);
            const buildingSize = building.size;
            
            if (bullet.position.x >= buildingPos.x - buildingSize.width / 2 &&
                bullet.position.x <= buildingPos.x + buildingSize.width / 2 &&
                bullet.position.z >= buildingPos.z - buildingSize.depth / 2 &&
                bullet.position.z <= buildingPos.z + buildingSize.depth / 2 &&
                bullet.position.y >= 0 &&
                bullet.position.y <= buildingSize.height) {
                scene.remove(bullet);
                enemyBullets.splice(i, 1);
                bulletHitWall = true;
                break;
            }
        }
        
        if (bulletHitWall) continue;
        
        // Check collision with obstacles
        for (const obstacle of obstacles) {
            const obstaclePos = new THREE.Vector3(
                obstacle.position.x,
                bullet.position.y,
                obstacle.position.z
            );
            if (checkCollision(bullet.position, obstaclePos, 0.08, 2)) {
                scene.remove(bullet);
                enemyBullets.splice(i, 1);
                bulletHitWall = true;
                break;
            }
        }
        
        if (bulletHitWall) continue;
        
        // Check collision with player (only if line of sight is clear)
        const playerPos = new THREE.Vector3(camera.position.x, camera.position.y, camera.position.z);
        if (checkCollision(bullet.position, playerPos, 0.08, 0.8)) {
            // Check line of sight from bullet to player
            const bulletOrigin = bullet.position.clone().sub(bullet.velocity.clone().normalize().multiplyScalar(0.5));
            if (hasLineOfSight(bulletOrigin, playerPos)) {
                gameState.playerHealth -= 15;
                scene.remove(bullet);
                enemyBullets.splice(i, 1);
                updateUI();
                
                if (gameState.playerHealth <= 0) {
                    gameState.gameOver = true;
                    showGameOverScreen();
                }
            } else {
                // Bullet blocked by wall, remove it
                scene.remove(bullet);
                enemyBullets.splice(i, 1);
            }
            continue;
        }
        
        // Remove if too far
        if (bullet.position.distanceTo(camera.position) > 50) {
            scene.remove(bullet);
            enemyBullets.splice(i, 1);
            continue;
        }
    }
    
    // Update boss
    if (boss) {
        const direction = new THREE.Vector3();
        direction.subVectors(camera.position, boss.mesh.position).normalize();
        direction.y = 0;
        
        const moveDistance = boss.speed;
        const newPos = boss.mesh.position.clone();
        newPos.add(direction.multiplyScalar(moveDistance));
        
        if (!checkObstacleCollision(newPos, 2) &&
            !checkBuildingCollision(newPos, 2) &&
            !checkWallCollision(newPos, 2) &&
            !checkFenceCollision(newPos, 2)) {
            boss.mesh.position.copy(newPos);
        }
        
        // Boss attack (melee)
        const distanceToPlayer = boss.mesh.position.distanceTo(camera.position);
        if (distanceToPlayer < 5 && currentTime - boss.lastAttackTime > boss.attackCooldown) {
            gameState.playerHealth -= boss.damage;
            boss.lastAttackTime = currentTime;
            updateUI();
            
            if (gameState.playerHealth <= 0) {
                gameState.gameOver = true;
                showGameOverScreen();
            }
        }
        
        // Boss shoot projectiles
        if (distanceToPlayer < 30 && currentTime - boss.lastShootTime > boss.shootCooldown) {
            const projectile = createBossProjectile(
                boss.mesh.position.clone(),
                camera.position
            );
            bossProjectiles.push(projectile);
            boss.lastShootTime = currentTime;
        }
        
        // Rotate boss to face player
        boss.mesh.lookAt(camera.position);
    }
    
    // Update boss projectiles
    for (let i = bossProjectiles.length - 1; i >= 0; i--) {
        const proj = bossProjectiles[i];
        proj.position.add(proj.velocity);
        
        // Check collision with player
        if (checkCollision(proj.position, camera.position, 0.3, 1)) {
            gameState.playerHealth -= 15;
            scene.remove(proj);
            bossProjectiles.splice(i, 1);
            updateUI();
            
            if (gameState.playerHealth <= 0) {
                gameState.gameOver = true;
                showGameOverScreen();
            }
            continue;
        }
        
        // Remove if too far
        if (boss && proj.position.distanceTo(boss.mesh.position) > 50) {
            scene.remove(proj);
            bossProjectiles.splice(i, 1);
        }
    }
    
    if (renderer && camera) {
        renderer.render(scene, camera);
    }
    
    // Update minimap
    updateMinimap();
}

// ========== UI Updates ==========
function updateUI() {
    // Health bar
    const healthPercent = (gameState.playerHealth / gameState.maxPlayerHealth) * 100;
    document.getElementById('healthFill').style.width = healthPercent + '%';
    document.getElementById('healthText').textContent = 
        `${Math.max(0, Math.floor(gameState.playerHealth))} / ${gameState.maxPlayerHealth}`;
    
    // Ammo
    document.getElementById('ammo').textContent = gameState.ammo;
    document.getElementById('ammoReserve').textContent = `ذخیره: ${gameState.reserveAmmo}`;
    
    // Score
    document.getElementById('score').textContent = `امتیاز: ${gameState.score} | لوت: ${gameState.lootCollected || 0}`;
}

function updateBossHealthBar() {
    if (!boss) return;
    const healthPercent = (boss.health / boss.maxHealth) * 100;
    document.getElementById('bossHealthFill').style.width = healthPercent + '%';
    document.getElementById('bossHealthLabel').textContent = 
        `باس: ${Math.max(0, Math.floor(healthPercent))}%`;
}

// ========== Minimap ==========
function updateMinimap() {
    const canvas = document.getElementById('minimapCanvas');
    if (!canvas) return;
    
    const ctx = canvas.getContext('2d');
    const size = 200;
    const mapSize = 400; // World size
    const scale = size / mapSize;
    
    // Clear canvas
    ctx.fillStyle = 'rgba(20, 40, 20, 0.8)';
    ctx.fillRect(0, 0, size, size);
    
    // Draw buildings
    ctx.fillStyle = 'rgba(139, 111, 71, 0.6)';
    for (const building of buildings) {
        const x = (building.position.x + mapSize / 2) * scale;
        const z = (building.position.z + mapSize / 2) * scale;
        const width = building.size.width * scale;
        const depth = building.size.depth * scale;
        ctx.fillRect(x - width / 2, z - depth / 2, width, depth);
    }
    
    // Draw obstacles
    ctx.fillStyle = 'rgba(100, 100, 100, 0.5)';
    for (const obstacle of obstacles) {
        const x = (obstacle.position.x + mapSize / 2) * scale;
        const z = (obstacle.position.z + mapSize / 2) * scale;
        ctx.beginPath();
        ctx.arc(x, z, 2 * scale, 0, Math.PI * 2);
        ctx.fill();
    }
    
    // Draw enemies (red circles)
    ctx.fillStyle = '#ff0000';
    for (const enemy of enemies) {
        const x = (enemy.position.x + mapSize / 2) * scale;
        const z = (enemy.position.z + mapSize / 2) * scale;
        ctx.beginPath();
        ctx.arc(x, z, 3, 0, Math.PI * 2);
        ctx.fill();
    }
    
    // Draw boss (larger red circle)
    if (boss) {
        ctx.fillStyle = '#ff00ff';
        const x = (boss.mesh.position.x + mapSize / 2) * scale;
        const z = (boss.mesh.position.z + mapSize / 2) * scale;
        ctx.beginPath();
        ctx.arc(x, z, 5, 0, Math.PI * 2);
        ctx.fill();
    }
    
    // Draw player (green triangle pointing forward)
    const playerX = (camera.position.x + mapSize / 2) * scale;
    const playerZ = (camera.position.z + mapSize / 2) * scale;
    
    // Get player direction
    const direction = new THREE.Vector3();
    camera.getWorldDirection(direction);
    const angle = Math.atan2(direction.x, direction.z);
    
    ctx.fillStyle = '#00ff00';
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.save();
    ctx.translate(playerX, playerZ);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(-4, 4);
    ctx.lineTo(4, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    
    // Draw center crosshair
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(size / 2 - 5, size / 2);
    ctx.lineTo(size / 2 + 5, size / 2);
    ctx.moveTo(size / 2, size / 2 - 5);
    ctx.lineTo(size / 2, size / 2 + 5);
    ctx.stroke();
}

function showGameOverScreen() {
    document.getElementById('gameOver').style.display = 'flex';
    document.getElementById('finalScore').textContent = `امتیاز نهایی: ${gameState.score}`;
}

function showWinScreen() {
    document.getElementById('winScreen').style.display = 'flex';
    document.getElementById('winScore').textContent = `امتیاز نهایی: ${gameState.score}`;
}

// ========== Window Resize ==========
window.addEventListener('resize', () => {
    if (!camera || !renderer) return;
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
});

// ========== Initialize Game ==========
function initGame() {
    if (gameInitialized) return;
    
    gameInitialized = true;
    console.log('Game initialized');
    
    // Use gameConfig for enemy settings
    gameState.enemiesToKillBeforeBoss = 50; // Large cap
    
    // Update spawn variables (no limits for open world)
    maxEnemiesAtOnce = 15; // Can spawn more enemies
    totalEnemiesToSpawn = 999; // No limit
    spawnInterval = gameConfig.spawnInterval;
    enemiesSpawned = 0;
    lastSpawnTime = Date.now();
    
    // Spawn initial enemies in different areas
    for (let i = 0; i < 5; i++) {
        spawnEnemy();
    }
    
    // Reset player position - start outside buildings (away from center)
    // Start at a safe position outside the town center
    const startX = -30;
    const startZ = -30;
    camera.position.set(startX, 5, startZ);
    player.velocity.set(0, 0, 0);
    player.position.set(startX, 5, startZ);
    
    // Hide level selection menu if exists
    const levelSelect = document.getElementById('levelSelect');
    if (levelSelect) {
        levelSelect.style.display = 'none';
    }
    
    // Show game UI
    document.getElementById('ui').style.display = 'block';
    
    // Hide boss health bar
    document.getElementById('bossHealthBar').style.display = 'none';
    
    // Start game
    updateUI();
    updateMissionUI();
    
    // Show mission UI
    const missionUI = document.getElementById('missionInfo');
    if (missionUI) {
        missionUI.style.display = 'block';
    }
}

// ========== Start Game ==========
// Start game after DOM is ready
function startGame() {
    // Check if THREE is loaded
    if (typeof THREE === 'undefined') {
        console.error('THREE.js is not loaded!');
        return;
    }
    
    // Initialize renderer first
    if (!initRenderer()) {
        console.error('Canvas not found, retrying...');
        setTimeout(startGame, 100);
        return;
    }
    
    // Setup canvas event listeners (after canvas is initialized)
    setupCanvasEventListeners();
    
    // Setup keyboard controls
    setupKeyboardControls();
    
    // Setup pointer lock
    setupPointerLock();
    
    // Initialize game
    initGame();
    updateUI();
    
    // Start animation loop
    animate();
}

// Wait for DOM to load
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startGame);
} else {
    // DOM already loaded
    startGame();
}

