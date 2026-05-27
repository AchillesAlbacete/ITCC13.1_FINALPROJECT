/* --- BACKGROUND MUSIC SETUP --- */
const bgMusic = new Audio('MusicEffects/thrill.mp3');
bgMusic.loop = true;       // Forces the track to repeat forever
bgMusic.volume = 0.4;      // Sets volume to 40% so it isn't deafening!

const hitSound = new Audio('MusicEffects/Roblox Death Sound (Oof) - Sound Effect (HD).mp3');
hitSound.volume = 0.6;

// Game Elements
const player = document.getElementById('player');
const gameContainer = document.getElementById('game-container');
const healthBar = document.getElementById('health-bar');
const scoreDisplay = document.getElementById('score-display');
const leaderboardList = document.getElementById('leaderboard-list');

// Menus & Buttons
const mainMenu = document.getElementById('main-menu');
const gameOverMenu = document.getElementById('game-over-menu');
const startBtn = document.getElementById('start-btn');
const restartBtn = document.getElementById('restart-btn');
const finalScoreText = document.getElementById('final-score');

// Game Variables
let gameLoop;
let isPlaying = false;
let playerX = 0; 
let playerY = 0; 

// --- EXTRA SMOOTH PHYSICS VARIABLES ---
let playerVelocityX = 0;
let playerVelocityY = 0;
const ACCELERATION = 0.6; // Softer takeoff
const FRICTION = 0.92;    // Glides effortlessly like ice
const MAX_SPEED = 14;     // High top speed to dodge obstacles

let score = 0;
let health = 3;
let isInvulnerable = false; 
let baseObstacleSpeed = 6; 
let spawnRate = 900; 
let lastDifficultyMilestone = 0; 
let simultaneousSpawns = 1; 

// --- THEME SYSTEM ---
let currentThemeIndex = 0;
const themes = [
    {
        // Stage 1: 0m - 299m (Clear Sky)
        bg: 'linear-gradient(to bottom, #4facfe 0%, #00f2fe 100%)',
        obstacles: ['🦅', '🌩️', '🎈', '🚁', '🪁'],
        scenery: ['☁️', '🌤️']
    },
    {
        // Stage 2: 300m - 599m (Stormy Stratosphere)
        bg: 'linear-gradient(to bottom, #2c3e50 0%, #3498db 100%)',
        obstacles: ['⚡', '🌩️', '🦅', '✈️', '🎈'],
        scenery: ['🌧️', '☁️']
    },
    {
        // Stage 3: 600m - 899m (Thermosphere / Edge of Space)
        bg: 'linear-gradient(to bottom, #141E30 0%, #243B55 100%)',
        obstacles: ['🛸', '🛰️', '☄️', '🚀', '👽'],
        scenery: ['⭐', '✨']
    },
    {
        // Stage 4: 900m - 1199m (Deep Space)
        bg: 'linear-gradient(to bottom, #0f2027 0%, #203a43 50%, #2c5364 100%)',
        obstacles: ['🛸', '☄️', '🌑', '🪐', '👾'],
        scenery: ['✨', '⭐', '🌟']
    },
    {
        // Stage 5: 1200m+ (The Void / Unknown Galaxy)
        bg: 'linear-gradient(to bottom, #000000 0%, #434343 100%)',
        obstacles: ['👾', '👁️', '🌀', '☄️', '🛸'],
        scenery: ['🌟', '🌌', '✨']
    }
];

// Key Tracking 
const keys = {
    ArrowLeft: false, ArrowRight: false, ArrowUp: false, ArrowDown: false,
    w: false, a: false, s: false, d: false
};

const playerEmojis = {
    normal: '😎', hit: '😵‍💫', falling: '🙃'
};

// --- INPUT HANDLING ---
window.addEventListener('keydown', (e) => { 
    // Forces single-character keys (like W, A, S, D) to lowercase, but leaves Arrow keys alone
    let key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (keys.hasOwnProperty(key)) keys[key] = true; 
});

window.addEventListener('keyup', (e) => { 
    let key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if (keys.hasOwnProperty(key)) keys[key] = false; 
});

// --- TOUCH CONTROLS (MOBILE SUPPORT) ---
let lastTouchX = 0;
let lastTouchY = 0;

window.addEventListener('touchstart', (e) => {
    // Only track if touching the game area (avoids breaking menu buttons)
    if (e.target.tagName !== 'BUTTON' && e.target.tagName !== 'INPUT') {
        e.preventDefault(); // Prevents accidental ghost clicks or zooming delays
        lastTouchX = e.touches[0].clientX;
        lastTouchY = e.touches[0].clientY;

        // Instantly cancel physical momentum when the player "grabs" the character
        playerVelocityX = 0;
        playerVelocityY = 0;

        // Minor improvement: store a small grab offset so the character doesn't "jump" under the finger
        // This keeps the relative finger-to-player placement stable while dragging.
        window._touchGrabOffsetX = lastTouchX - playerX;
        window._touchGrabOffsetY = lastTouchY - playerY;
    }
}, { passive: false });

window.addEventListener('touchmove', (e) => {
    if (!isPlaying) return;
    
    // Prevents mobile browsers from trying to scroll or refresh the page
    e.preventDefault(); 

    if (!e.touches || e.touches.length === 0) return;
    let currentTouchX = e.touches[0].clientX;
    let currentTouchY = e.touches[0].clientY;

    // Calculate delta changes
    let deltaX = currentTouchX - lastTouchX;
    let deltaY = currentTouchY - lastTouchY;

    // Reduced sensitivity multiplier and smoothing to avoid overshooting on mobile devices
    const TOUCH_MULTIPLIER = 0.85; // lower makes controls less twitchy
    const TOUCH_SMOOTHING = 0.45;  // lerp factor to smooth movement

    // Compute raw target, then lerp towards it for stability
    let rawTargetX = playerX + deltaX * TOUCH_MULTIPLIER;
    let rawTargetY = playerY + deltaY * TOUCH_MULTIPLIER;

    // Respect grab offset so the finger stays at the same relative spot on the character
    if (typeof window._touchGrabOffsetX === 'number') {
        rawTargetX = currentTouchX - window._touchGrabOffsetX;
    }
    if (typeof window._touchGrabOffsetY === 'number') {
        rawTargetY = currentTouchY - window._touchGrabOffsetY;
    }

    let targetX = playerX + (rawTargetX - playerX) * TOUCH_SMOOTHING;
    let targetY = playerY + (rawTargetY - playerY) * TOUCH_SMOOTHING;

    // CRITICAL FIX: Clamp coordinates 1 pixel INSIDE the physical damage triggers.
    // This stops the character right before the exact 0 lines that cause instant damage loops!
    playerX = Math.max(1, Math.min(window.innerWidth - 51, targetX));
    playerY = Math.max(41, Math.min(window.innerHeight - 61, targetY));

    // Zero out velocity fields so physical engine vectors don't fight your hand
    // Zero out velocity fields so physical engine vectors don't fight your hand
    playerVelocityX = 0;
    playerVelocityY = 0;

    // Save current frame position markers
    lastTouchX = currentTouchX;
    lastTouchY = currentTouchY;

}, { passive: false });

window.addEventListener('touchend', () => {
    // Make sure all keyboard flags are cleared when the finger is lifted
    keys.ArrowLeft = false; keys.ArrowRight = false;
    keys.ArrowUp = false; keys.ArrowDown = false;
});
// --- GAME LOGIC ---
function startGame() {
    cancelAnimationFrame(gameLoop);
    
    // --- CRITICAL AUDIO UNLOCK ---
    // This forces the browser to load and authorize the sound effect right during the click gesture
    hitSound.load(); 
    
    // Play music with security fail-safes for modern browsers
    bgMusic.play().catch(err => console.log("Audio waiting for user gesture..."));

    isPlaying = true;
    score = 0;
    health = 3;
    
    playerX = (window.innerWidth / 2) - 25;
    playerY = window.innerHeight - 120;
    
    // Reset Physics Momentum
    playerVelocityX = 0;
    playerVelocityY = 0;
    
    baseObstacleSpeed = 6; 
    spawnRate = 900; 
    lastDifficultyMilestone = 0; 
    simultaneousSpawns = 1; 
    currentThemeIndex = 0; 
    isInvulnerable = false; 
    
    player.className = ''; 
    player.style.opacity = '1';
    player.innerText = playerEmojis.normal;

    // Set initial position using GPU transform
    player.style.transform = `translate(${playerX}px, ${playerY}px)`;
    
    applyTheme(); 
    updateUI();
    
    document.querySelectorAll('.obstacle').forEach(obs => obs.remove());
    document.querySelectorAll('.cloud').forEach(cloud => cloud.remove());

    mainMenu.classList.add('hidden');
    gameOverMenu.classList.add('hidden');

    gameLoop = requestAnimationFrame(updateGame);
    scheduleNextObstacle();
    scheduleNextCloud(); 
}

function applyTheme() {
    gameContainer.style.background = themes[currentThemeIndex].bg;
}

function updateGame() {
    if (!isPlaying) return;

    // --- EXTRA SMOOTH PHYSICS ENGINE ---
    let movingX = false;
    let movingY = false;

    if (keys.ArrowLeft || keys.a) { playerVelocityX -= ACCELERATION; movingX = true; }
    if (keys.ArrowRight || keys.d) { playerVelocityX += ACCELERATION; movingX = true; }
    if (keys.ArrowUp || keys.w) { playerVelocityY -= ACCELERATION; movingY = true; }
    if (keys.ArrowDown || keys.s) { playerVelocityY += ACCELERATION; movingY = true; }

    // Apply Friction ONLY if no keys on that axis are pressed
    if (!movingX) playerVelocityX *= FRICTION;
    if (!movingY) playerVelocityY *= FRICTION;

    // Clamp Max Speed
    if (playerVelocityX > MAX_SPEED) playerVelocityX = MAX_SPEED;
    if (playerVelocityX < -MAX_SPEED) playerVelocityX = -MAX_SPEED;
    if (playerVelocityY > MAX_SPEED) playerVelocityY = MAX_SPEED;
    if (playerVelocityY < -MAX_SPEED) playerVelocityY = -MAX_SPEED;

    // Update Exact Position
    playerX += playerVelocityX;
    playerY += playerVelocityY;

    // Boundary Logic & Damage Tracking
    if (playerX <= 0) {
        playerX = 0;
        playerVelocityX = 12; // Softer bounce right
        if (!isInvulnerable) takeDamage();
    } 
    else if (playerX >= window.innerWidth - 50) {
        playerX = window.innerWidth - 50;
        playerVelocityX = -12; // Softer bounce left
        if (!isInvulnerable) takeDamage();
    }

    if (playerY <= 40) {
        playerY = 40;
        playerVelocityY = 0; // Hit ceiling
    } 
    else if (playerY >= window.innerHeight - 60) {
        playerY = window.innerHeight - 60;
        playerVelocityY = 0; // Hit floor
    }

    // GPU Hardware Acceleration for Sub-Pixel Smoothness
    player.style.transform = `translate(${playerX}px, ${playerY}px)`;

    // --- SCORE & ALTITUDE TRACKING ---
    score++;
    let currentAltitude = Math.floor(score / 10);
    if (score % 10 === 0) scoreDisplay.innerText = `Altitude: ${currentAltitude}m`;

    // --- PROGRESSION MATRIX ---
    if (currentAltitude >= lastDifficultyMilestone + 100) {
        baseObstacleSpeed += 1.0; 
        if (spawnRate > 300) spawnRate -= 100; 
        if (simultaneousSpawns < 5) simultaneousSpawns++; 
        
        lastDifficultyMilestone += 100; 
        spawnObstacleBurst();

        // --- BACKGROUND TRACKER ---
        if (currentAltitude >= 1200) {
            currentThemeIndex = 4; // Void
        } else if (currentAltitude >= 900) {
            currentThemeIndex = 3; // Deep Space
        } else if (currentAltitude >= 600) {
            currentThemeIndex = 2; // Edge of Space
        } else if (currentAltitude >= 300) {
            currentThemeIndex = 1; // Stratosphere
        } else {
            currentThemeIndex = 0; // Clear Sky
        }
        applyTheme();

        // Screen Flash on Milestone
        scoreDisplay.style.color = "#ff0055"; 
        scoreDisplay.style.transform = "scale(1.4)";
        setTimeout(() => {
            scoreDisplay.style.color = "white";
            scoreDisplay.style.transform = "scale(1)";
        }, 300);
    }

    moveObstacles();
    moveClouds();
    checkCollisions();

    if (isPlaying) gameLoop = requestAnimationFrame(updateGame);
}

// --- OBSTACLE GENERATOR ENGINE ---
function scheduleNextObstacle() {
    if (!isPlaying) return;
    
    for (let i = 0; i < simultaneousSpawns; i++) {
        let randomStaggerY = -50 - Math.floor(Math.random() * 100);
        spawnObstacle(randomStaggerY); 
    }

    setTimeout(scheduleNextObstacle, spawnRate);
}

function spawnObstacle(customY = -50, customX = null) {
    const obstacle = document.createElement('div');
    const finalX = customX !== null ? customX : Math.floor(Math.random() * (window.innerWidth - 60));
    
    obstacle.classList.add('obstacle');
    
    const currentObstacles = themes[currentThemeIndex].obstacles;
    const randomEmoji = currentObstacles[Math.floor(Math.random() * currentObstacles.length)];
    obstacle.innerText = randomEmoji;
    
    // Store original left position and track current top within state dataset attributes
    obstacle.dataset.x = finalX;
    obstacle.dataset.y = customY; 
    
    obstacle.style.left = finalX + 'px';
    obstacle.style.transform = `translate(0px, ${customY}px)`;
    
    gameContainer.appendChild(obstacle);
}

function spawnObstacleBurst() {
    const totalColumns = Math.floor(window.innerWidth / 85); 
    const safeSlot = Math.floor(Math.random() * (totalColumns - 2)); 
    
    for (let i = 0; i < totalColumns; i++) {
        if (i === safeSlot || i === safeSlot + 1 || i === safeSlot + 2) {
            continue; 
        }
        let slightStagger = -50 - (Math.random() * 40);
        spawnObstacle(slightStagger, i * 85);
    }
}

function moveObstacles() {
    const obstacles = document.querySelectorAll('.obstacle');
    obstacles.forEach(obs => {
        let currentTop = parseFloat(obs.dataset.y) || 0;
        currentTop += baseObstacleSpeed;
        obs.dataset.y = currentTop; 
        
        // Render translation cleanly using structural variables instead of computing raw css left properties
        obs.style.transform = `translate(0px, ${currentTop}px)`;
        
        if (currentTop > window.innerHeight) obs.remove();
    });
}

// --- BACKGROUND ENVIRONMENT ENGINE ---
function scheduleNextCloud() {
    if (!isPlaying) return;
    spawnCloud();
    setTimeout(scheduleNextCloud, Math.random() * 800 + 300);
}

function spawnCloud() {
    const cloud = document.createElement('div');
    const spawnX = Math.floor(Math.random() * (window.innerWidth - 60));
    const startY = -80;
    const cloudScale = Math.random() * 1.5 + 0.5;
    
    cloud.classList.add('cloud');
    const scenery = themes[currentThemeIndex].scenery;
    cloud.innerText = scenery[Math.floor(Math.random() * scenery.length)];
    
    cloud.style.left = spawnX + 'px';
    cloud.dataset.y = startY;
    cloud.dataset.scale = cloudScale;
    cloud.style.transform = `translate(0px, ${startY}px) scale(${cloudScale})`;
    cloud.style.opacity = Math.random() * 0.4 + 0.2; 
    gameContainer.appendChild(cloud);
}

function moveClouds() {
    const clouds = document.querySelectorAll('.cloud');
    clouds.forEach(cloud => {
        let currentTop = parseFloat(cloud.dataset.y) || -80;
        let scale = cloud.dataset.scale || 1;
        currentTop += baseObstacleSpeed * 0.6;
        cloud.dataset.y = currentTop;
        
        // Fixed layout thrashing using GPU tracking updates
        cloud.style.transform = `translate(0px, ${currentTop}px) scale(${scale})`;
        if (currentTop > window.innerHeight) cloud.remove();
    });
}

// --- COLLISION MATRIX ---
function checkCollisions() {
    if (isInvulnerable) return;
    const obstacles = document.querySelectorAll('.obstacle');
    const pLeft = playerX, pRight = playerX + 50, pTop = playerY, pBottom = playerY + 50;

    obstacles.forEach(obs => {
        // FIXED: Hitbox data is now read accurately out of state datasets directly 
        const oLeft = parseFloat(obs.dataset.x), oTop = parseFloat(obs.dataset.y);
        const oRight = oLeft + 60, oBottom = oTop + 60;

        if (pLeft < oRight && pRight > oLeft && pTop < oBottom && pBottom > oTop) {
            takeDamage();
        }
    });
}

function takeDamage() {
    health--;
    updateUI();
    isInvulnerable = true;
    
    // --- SNAPPY AUDIO PLAYBACK FIX ---
    // Only rewind if the data is actually loaded and ready to prevent browser errors
    if (hitSound.readyState >= 2) {
        hitSound.currentTime = 0; 
    }
    hitSound.play().catch(err => console.error("Sound effect blocked or file missing:", err));          
    
    if (health <= 0) triggerGameOver();
    else {
        player.innerText = playerEmojis.hit;
        player.style.opacity = '0.5';
        setTimeout(() => {
            if (isPlaying) { 
                player.innerText = playerEmojis.normal;
                player.style.opacity = '1';
                isInvulnerable = false;
            }
        }, 600); 
    }
}

function updateUI() {
    let heartsString = '';
    for (let i = 0; i < 3; i++) heartsString += i < health ? '❤️' : '🖤';
    healthBar.innerText = heartsString;
}

function triggerGameOver() {
    isPlaying = false;
    player.innerText = playerEmojis.falling;
    player.classList.add('hilarious-fall');

    // STOP THE MUSIC IMMEDIATELY WHEN DEAD
    bgMusic.pause();
    bgMusic.currentTime = 0;

    setTimeout(() => {
        gameOverMenu.classList.remove('hidden');
        finalScoreText.innerText = `Max Altitude: ${Math.floor(score / 10)}m`;
    }, 1500);
}

// --- INTERFACE EVENT LISTENERS ---
startBtn.addEventListener('click', startGame);
restartBtn.addEventListener('click', startGame);

// --- CRUD: DYNAMICALLY CREATE DELETE BUTTON ---
// This builds the Delete button so you don't have to edit your HTML file!
const submitBtn = document.getElementById('submit-score-btn');
const deleteBtn = document.createElement('button');
deleteBtn.id = 'delete-score-btn';
deleteBtn.innerText = '🗑️ Delete My Score';
deleteBtn.style.background = 'linear-gradient(45deg, #ff416c, #ff4b2b)';
deleteBtn.style.marginTop = '10px';
submitBtn.parentNode.insertBefore(deleteBtn, submitBtn.nextSibling);

// Global variable to hold the database so we can search it for Updates and Deletes
let currentLeaderboardData = {};

// --- CRUD: CREATE & UPDATE ---
submitBtn.addEventListener('click', () => {
    const playerName = document.getElementById('player-name').value.trim();
    const finalAltitude = Math.floor(score / 10);
    
    if (playerName === "") {
        alert("Please enter a name!");
        return;
    }

    if (window.dbRef && window.pushData && window.setData) {
        let playerExists = false;
        let playerKey = "";

        // Search the database to see if this name is already there
        for (let key in currentLeaderboardData) {
            if (currentLeaderboardData[key].name.toLowerCase() === playerName.toLowerCase()) {
                playerExists = true;
                playerKey = key;
                break;
            }
        }

        if (playerExists) {
            // [U] UPDATE: Update the existing score ONLY if they beat their old record
            if (finalAltitude > currentLeaderboardData[playerKey].score) {
                currentLeaderboardData[playerKey].score = finalAltitude;
                currentLeaderboardData[playerKey].timestamp = Date.now();
                
                // Overwrite database with updated data
                window.setData(window.dbRef, currentLeaderboardData).then(() => {
                    alert(`🔄 Score UPDATED! You beat your old record!`);
                    document.getElementById('player-name').value = ""; 
                    gameOverMenu.classList.add('hidden');
                    mainMenu.classList.remove('hidden');
                });
            } else {
                alert(`You scored ${finalAltitude}m. Your high score is still ${currentLeaderboardData[playerKey].score}m!`);
                gameOverMenu.classList.add('hidden');
                mainMenu.classList.remove('hidden');
            }
        } else {
            // [C] CREATE: Make a brand new entry if the name is new
            const newScoreSlot = window.pushData(window.dbRef);
            window.setData(newScoreSlot, {
                name: playerName,
                score: finalAltitude,
                timestamp: Date.now() 
            }).then(() => {
                alert(`🚀 New score CREATED for ${playerName}!`);
                document.getElementById('player-name').value = ""; 
                gameOverMenu.classList.add('hidden');
                mainMenu.classList.remove('hidden');
            });
        }
    } else {
        alert("Database connection failed.");
    }
});

// --- CRUD: DELETE ---
deleteBtn.addEventListener('click', () => {
    const playerName = document.getElementById('player-name').value.trim();

    if (playerName === "") {
        alert("Type your name in the box to delete your score!");
        return;
    }

    if (window.dbRef && window.setData) {
        let playerExists = false;

        for (let key in currentLeaderboardData) {
            if (currentLeaderboardData[key].name.toLowerCase() === playerName.toLowerCase()) {
                // Remove their specific data from the local object
                delete currentLeaderboardData[key]; 
                playerExists = true;
                break;
            }
        }

        if (playerExists) {
            // Overwrite database with the player removed
            window.setData(window.dbRef, currentLeaderboardData).then(() => {
                alert(`🗑️ Score DELETED for ${playerName}!`);
                document.getElementById('player-name').value = "";
                gameOverMenu.classList.add('hidden');
                mainMenu.classList.remove('hidden');
            });
        } else {
            alert(`Could not find a score for "${playerName}" to delete.`);
        }
    }
});

// --- CRUD: READ ---
function initLeaderboard() {
    if (window.dbRef && window.onValueUpdate) {
        window.onValueUpdate(window.dbRef, (snapshot) => {
            // Save the data to our global variable
            currentLeaderboardData = snapshot.val() || {};
            
            if (Object.keys(currentLeaderboardData).length === 0) {
                leaderboardList.innerHTML = '<li>No scores yet. Be the first!</li>';
                return;
            }

            const scoresArray = [];
            for (let key in currentLeaderboardData) {
                scoresArray.push(currentLeaderboardData[key]);
            }

            scoresArray.sort((a, b) => b.score - a.score);
            leaderboardList.innerHTML = ''; 

            const top5 = scoresArray.slice(0, 5);

            top5.forEach((entry, index) => {
                const date = new Date(entry.timestamp);
                const dateString = date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
                const timeString = date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

                const li = document.createElement('li');
                li.innerHTML = `
                    <div class="lb-left">
                        <span class="lb-name">#${index + 1} ${entry.name}</span>
                        <span class="lb-time">${dateString}, ${timeString}</span>
                    </div>
                    <span class="lb-score">${entry.score}m</span>
                `;
                leaderboardList.appendChild(li);
            });
        });
    } else {
        leaderboardList.innerHTML = '<li>Offline Mode (No Database Connection)</li>';
    }
}

initLeaderboard();
applyTheme();