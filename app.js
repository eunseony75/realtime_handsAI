// Real-Time Spirit Bomb Hand-Tracking Web App Logic

// DOM Elements
const videoElement = document.getElementById('webcam');
const canvasElement = document.getElementById('render-canvas');
const ctx = canvasElement.getContext('2d');
const startOverlay = document.getElementById('start-overlay');
const startBtn = document.getElementById('btn-start');
const loadingScreen = document.getElementById('system-loading');
const appContainer = document.getElementById('app-container');
const statusText = document.getElementById('status-text');
const fpsVal = document.getElementById('fps-val');
const latencyVal = document.getElementById('latency-val');
const volumeControl = document.getElementById('volume-control');
const volumeVal = document.getElementById('volume-val');
const toggleWebcam = document.getElementById('toggle-webcam');
const toggleMirror = document.getElementById('toggle-mirror');
const chargeBar = document.getElementById('charge-bar');
const chargeVal = document.getElementById('charge-val');
const fistStatus = document.getElementById('fist-status');
const openStatus = document.getElementById('open-status');
const boxFist = document.getElementById('box-fist');
const boxOpen = document.getElementById('box-open');
const gestureHint = document.getElementById('gesture-hint');

// App States
let appActive = false;
let systemInitialized = false;
let lastFrameTime = performance.now();
let frameCount = 0;
let fps = 0;
let lastDetectTime = 0;
let latency = 0;

let chargeLevel = 0.0; // 0.0 to 1.0
let isFistDetected = false;
let isOpenHandDetected = false;
let appState = 'STANDBY'; // 'STANDBY', 'CHARGING', 'FIRING'
let handInView = false;
let palmCenter = null;
let pointingVector = { x: 0, y: -1 }; // default direction is up

// Tasks-Vision variables
let handLandmarker = undefined;
let lastVideoTime = -1;
let results = undefined;
let initialChargeLevel = 1.0;

// Sound Synthesizer Engine
class SoundSynth {
  constructor() {
    this.ctx = null;
    this.masterGain = null;
    
    // Charge Audio Nodes
    this.chargeOsc = null;
    this.chargeOsc2 = null;
    this.chargeFilter = null;
    this.chargeGain = null;
    
    // Beam Audio Nodes
    this.beamGain = null;
    this.beamNoise = null;
    this.beamFilter = null;
    this.beamOsc = null;
    
    this.initialized = false;
  }
  
  init(volume) {
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = volume;
      this.masterGain.connect(this.ctx.destination);
      
      this.setupChargeSynth();
      this.setupBeamSynth();
      
      this.initialized = true;
      console.log("Web Audio Synth Initialized.");
    } catch (e) {
      console.error("Web Audio API not supported / failed to init:", e);
    }
  }
  
  setVolume(volume) {
    if (!this.initialized) return;
    this.masterGain.gain.setValueAtTime(volume, this.ctx.currentTime);
  }
  
  setupChargeSynth() {
    this.chargeOsc = this.ctx.createOscillator();
    this.chargeOsc.type = 'sawtooth';
    this.chargeOsc.frequency.setValueAtTime(75, this.ctx.currentTime);
    
    this.chargeOsc2 = this.ctx.createOscillator();
    this.chargeOsc2.type = 'sine';
    this.chargeOsc2.frequency.setValueAtTime(37.5, this.ctx.currentTime);
    
    this.chargeFilter = this.ctx.createBiquadFilter();
    this.chargeFilter.type = 'lowpass';
    this.chargeFilter.frequency.setValueAtTime(180, this.ctx.currentTime);
    this.chargeFilter.Q.setValueAtTime(10, this.ctx.currentTime);
    
    this.chargeGain = this.ctx.createGain();
    this.chargeGain.gain.setValueAtTime(0, this.ctx.currentTime);
    
    this.chargeOsc.connect(this.chargeFilter);
    this.chargeOsc2.connect(this.chargeGain);
    this.chargeFilter.connect(this.chargeGain);
    this.chargeGain.connect(this.masterGain);
    
    this.chargeOsc.start();
    this.chargeOsc2.start();
  }
  
  updateChargeSound(level, isCharging) {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    
    if (isCharging && level > 0) {
      // Ramp up rumbling volume
      const targetGain = 0.05 + (level * 0.35); // max ~0.4
      this.chargeGain.gain.setTargetAtTime(targetGain, now, 0.1);
      
      // Pitch sweeps upwards as charge level grows
      const baseFreq = 75 + (level * 220); // 75Hz to 295Hz
      this.chargeOsc.frequency.setTargetAtTime(baseFreq, now, 0.15);
      this.chargeOsc2.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.15);
      
      // Low pass filter frequency sweeps up to open high frequencies
      const filterFreq = 180 + (level * 1100); // 180Hz to 1280Hz
      this.chargeFilter.frequency.setTargetAtTime(filterFreq, now, 0.1);
    } else {
      // Smooth decay when stop charging
      this.chargeGain.gain.setTargetAtTime(0, now, isCharging ? 0.08 : 0.04);
    }
  }
  
  setupBeamSynth() {
    // Generate loop buffer of White Noise
    const bufferSize = 2 * this.ctx.sampleRate;
    const noiseBuffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      output[i] = Math.random() * 2 - 1;
    }
    
    this.beamNoise = this.ctx.createBufferSource();
    this.beamNoise.buffer = noiseBuffer;
    this.beamNoise.loop = true;
    
    this.beamFilter = this.ctx.createBiquadFilter();
    this.beamFilter.type = 'bandpass';
    this.beamFilter.frequency.setValueAtTime(1000, this.ctx.currentTime);
    this.beamFilter.Q.setValueAtTime(4, this.ctx.currentTime);
    
    this.beamOsc = this.ctx.createOscillator();
    this.beamOsc.type = 'sawtooth';
    this.beamOsc.frequency.setValueAtTime(500, this.ctx.currentTime);
    
    this.beamGain = this.ctx.createGain();
    this.beamGain.gain.setValueAtTime(0, this.ctx.currentTime);
    
    this.beamNoise.connect(this.beamFilter);
    this.beamFilter.connect(this.beamGain);
    this.beamOsc.connect(this.beamGain);
    this.beamGain.connect(this.masterGain);
    
    this.beamNoise.start();
    this.beamOsc.start();
  }
  
  triggerBeam(level) {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    
    // Blast initial impact sweep
    this.beamOsc.frequency.setValueAtTime(900 * (0.6 + level * 0.4), now);
    this.beamOsc.frequency.exponentialRampToValueAtTime(120 * (0.6 + level * 0.4), now + 0.45);
    
    this.beamFilter.frequency.setValueAtTime(2500, now);
    this.beamFilter.frequency.exponentialRampToValueAtTime(500, now + 0.5);
    
    // Burst volume
    this.beamGain.gain.setValueAtTime(0.4 + level * 0.4, now);
  }
  
  updateBeamSound(level, isFiring) {
    if (!this.initialized) return;
    const now = this.ctx.currentTime;
    
    if (isFiring && level > 0) {
      // Scale sustain relative to remaining energy
      const targetGain = 0.15 + (level * 0.45);
      this.beamGain.gain.setTargetAtTime(targetGain, now, 0.05);
      
      // Crackling static pitch oscillations
      const microPitch = Math.sin(now * 80) * 20;
      this.beamOsc.frequency.setValueAtTime(110 + (level * 250) + microPitch, now);
    } else {
      this.beamGain.gain.setTargetAtTime(0, now, 0.08);
    }
  }
}

const synth = new SoundSynth();

// Custom Particle System
class Particle {
  constructor(x, y, color, isCharge = true) {
    this.x = x;
    this.y = y;
    this.color = color;
    this.isCharge = isCharge;
    
    if (isCharge) {
      // Charge particles orbit and pull to center
      this.angle = Math.random() * Math.PI * 2;
      this.radius = 160 + Math.random() * 100;
      this.speed = 1.5 + Math.random() * 2;
      this.spiral = 0.03 + Math.random() * 0.03;
      this.size = 2 + Math.random() * 3;
      this.maxLife = 50 + Math.random() * 30;
    } else {
      // Burst sparks shoot outwards in all directions
      const theta = Math.random() * Math.PI * 2;
      const speed = 6 + Math.random() * 14;
      this.vx = Math.cos(theta) * speed;
      this.vy = Math.sin(theta) * speed;
      this.size = 2.5 + Math.random() * 3.5;
      this.maxLife = 25 + Math.random() * 20;
    }
    this.life = this.maxLife;
  }
  
  update(targetX, targetY) {
    this.life--;
    if (this.isCharge) {
      this.radius -= this.speed;
      this.angle += this.spiral;
      // Wiggle effect for cute electricity
      this.x = targetX + Math.cos(this.angle) * this.radius + (Math.random() - 0.5) * 5;
      this.y = targetY + Math.sin(this.angle) * this.radius + (Math.random() - 0.5) * 5;
      this.size = Math.max(0.1, (this.radius / 250) * 7);
    } else {
      // Outward wiggling sparks
      this.x += this.vx + (Math.random() - 0.5) * 6;
      this.y += this.vy + (Math.random() - 0.5) * 6;
      this.vx *= 0.95;
      this.vy *= 0.95;
    }
  }
  
  draw(ctx) {
    const alpha = this.life / this.maxLife;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
    ctx.fillStyle = this.color;
    ctx.shadowBlur = 12;
    ctx.shadowColor = this.color;
    ctx.fill();
    ctx.restore();
  }
}

class Shockwave {
  constructor(x, y, color) {
    this.x = x;
    this.y = y;
    this.radius = 10;
    this.maxRadius = 150 + Math.random() * 100;
    this.color = color;
    this.life = 40;
    this.maxLife = 40;
  }
  
  update() {
    this.life--;
    this.radius += (this.maxRadius - this.radius) * 0.08;
  }
  
  draw(ctx) {
    const alpha = this.life / this.maxLife;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.radius, 0, Math.PI * 2);
    ctx.strokeStyle = this.color;
    ctx.lineWidth = 3;
    ctx.shadowBlur = 15;
    ctx.shadowColor = this.color;
    ctx.stroke();
    ctx.restore();
  }
}

// Particle & Effect Pools
let particles = [];
let shockwaves = [];
let rotationPhase = 0;
let lastFiredTime = 0;

// Setup Canvas Sizing
function resizeCanvas() {
  canvasElement.width = canvasElement.clientWidth;
  canvasElement.height = canvasElement.clientHeight;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

// Coordinate Converter: Maps MediaPipe normalized [0,1] frames to center-cropped Canvas pixels
function getCanvasCoords(landmark, mirror) {
  const rx = landmark.x;
  const ry = landmark.y;
  
  const videoWidth = videoElement.videoWidth || 640;
  const videoHeight = videoElement.videoHeight || 480;
  
  const canvasWidth = canvasElement.width || 800;
  const canvasHeight = canvasElement.height || 600;
  
  const canvasRatio = canvasWidth / canvasHeight;
  const videoRatio = videoWidth / videoHeight;
  
  let sx, sy, sw, sh;
  if (videoRatio > canvasRatio) {
    sh = videoHeight;
    sw = sh * canvasRatio;
    sx = (videoWidth - sw) * 0.5;
    sy = 0;
  } else {
    sw = videoWidth;
    sh = sw / canvasRatio;
    sx = 0;
    sy = (videoHeight - sh) * 0.5;
  }
  
  // Prevent division by zero
  if (sw === 0) sw = 1;
  if (sh === 0) sh = 1;
  
  let cx = ((rx * videoWidth - sx) / sw) * canvasWidth;
  let cy = ((ry * videoHeight - sy) / sh) * canvasHeight;
  
  if (mirror) {
    cx = canvasWidth - cx;
  }
  
  // Prevent NaN coordinates
  if (isNaN(cx)) cx = 0;
  if (isNaN(cy)) cy = 0;
  
  return { x: cx, y: cy };
}

// Hand Detection Logic
function detectHandGestures(landmarks) {
  const mirror = toggleMirror.checked;
  const wrist = getCanvasCoords(landmarks[0], mirror);
  const mcp = getCanvasCoords(landmarks[9], mirror); // Middle finger base
  
  const refDist = Math.hypot(wrist.x - mcp.x, wrist.y - mcp.y);
  if (refDist === 0) return { fist: false, open: false, center: wrist, pointer: { x: 0, y: -1 } };
  
  // Calculate finger extensions relative to hand reference size
  const fingerTips = [8, 12, 16, 20]; // index, middle, ring, pinky
  let folded = 0;
  let extended = 0;
  
  fingerTips.forEach(tipIndex => {
    const tip = getCanvasCoords(landmarks[tipIndex], mirror);
    const dist = Math.hypot(tip.x - wrist.x, tip.y - wrist.y);
    const ratio = dist / refDist;
    
    if (ratio < 0.95) {
      folded++;
    } else if (ratio > 1.3) {
      extended++;
    }
  });
  
  // Pointing Vector (direction from wrist to middle base MCP)
  const dx = mcp.x - wrist.x;
  const dy = mcp.y - wrist.y;
  const len = Math.hypot(dx, dy);
  const pointer = len > 0 ? { x: dx / len, y: dy / len } : { x: 0, y: -1 };
  
  return {
    fist: folded >= 3,
    open: extended >= 3,
    center: mcp,
    pointer: pointer
  };
}



// Render loop updating states, drawing canvas, and managing audios
function renderFrame(now) {
  // Call requestAnimationFrame at the top so the loop always continues
  requestAnimationFrame(renderFrame);
  
  try {
    frameCount++;
    const dt = (now - lastFrameTime) * 0.001;
    lastFrameTime = now;
    
    if (now - lastFiredTime >= 1000) {
      fps = frameCount;
      frameCount = 0;
      lastFiredTime = now;
      fpsVal.textContent = fps;
    }
    
    // Resizing layout
    resizeCanvas();
    
    // Tasks-Vision Detection in Render Loop (sync, no queue build-up)
    if (videoElement.readyState >= 2 && videoElement.currentTime !== lastVideoTime) {
      const videoWidth = videoElement.videoWidth;
      const videoHeight = videoElement.videoHeight;
      
      if (videoWidth > 0 && videoHeight > 0) {
        lastVideoTime = videoElement.currentTime;
        if (handLandmarker) {
          try {
            const startTime = performance.now();
            results = handLandmarker.detectForVideo(videoElement, startTime);
            latency = performance.now() - startTime;
            latencyVal.textContent = Math.round(latency);
            
            handInView = results.landmarks && results.landmarks.length > 0;
            
            if (handInView) {
              const landmarks = results.landmarks[0];
              const analysis = detectHandGestures(landmarks);
              
              palmCenter = analysis.center;
              pointingVector = analysis.pointer;
              isFistDetected = analysis.fist;
              isOpenHandDetected = analysis.open;
              
              gestureHint.classList.add('hidden');
            } else {
              isFistDetected = false;
              isOpenHandDetected = false;
              palmCenter = null;
              gestureHint.classList.remove('hidden');
            }
            
            // Update Telemetry Panel UI
            fistStatus.textContent = isFistDetected ? 'YES' : 'NO';
            fistStatus.className = isFistDetected ? 'box-status status-on' : 'box-status status-off';
            boxFist.className = isFistDetected ? 'telemetry-box active-charge' : 'telemetry-box';
            
            openStatus.textContent = isOpenHandDetected ? 'YES' : 'NO';
            openStatus.className = isOpenHandDetected ? 'box-status status-on' : 'box-status status-off';
            boxOpen.className = isOpenHandDetected ? 'telemetry-box active-fire' : 'telemetry-box';
          } catch (inferenceErr) {
            console.error("AI 추론 예외 차단:", inferenceErr);
          }
        }
      }
    } else if (!handInView) {
      isFistDetected = false;
      isOpenHandDetected = false;
      palmCenter = null;
      gestureHint.classList.remove('hidden');
    }
    
    // Game/Particle State machine
    updateCoreState(dt);
    
    // Screen shake calculation
    let shakeOffset = { x: 0, y: 0 };
    if (appState === 'FIRING' && chargeLevel > 0) {
      const intensity = chargeLevel * 14;
      shakeOffset.x = (Math.random() - 0.5) * intensity;
      shakeOffset.y = (Math.random() - 0.5) * intensity;
      canvasElement.classList.add('shake-screen');
    } else {
      canvasElement.classList.remove('shake-screen');
    }
    
    // Start drawing canvas
    ctx.save();
    ctx.translate(shakeOffset.x, shakeOffset.y);
    
    // Draw Webcam Background or Sci-Fi Digital Grid
    if (toggleWebcam.checked && videoElement.readyState >= 2 && videoElement.videoWidth > 0) {
      drawWebcamBg();
    } else {
      drawDigitalGrid();
    }
    
    // Draw core elements
    if (palmCenter) {
      drawSpiritBombCore();
    }
    
    // Update and draw particles
    updateAndDrawParticles();
    
    // Draw lightning burst in all directions
    if (appState === 'FIRING' && palmCenter && chargeLevel > 0) {
      drawRadialLightningBurst();
    }
    
    ctx.restore();
  } catch (frameErr) {
    console.error("Frame Rendering Skip Guard:", frameErr);
  }
}

function updateCoreState(dt) {
  const isCharging = isFistDetected && handInView;
  const isDischarging = isOpenHandDetected && handInView && chargeLevel > 0.02;
  
  if (isDischarging) {
    if (appState !== 'FIRING') {
      appState = 'FIRING';
      initialChargeLevel = chargeLevel || 0.1; // Record starting charge level
      synth.triggerBeam(chargeLevel);
      cameraShake = 35 + (initialChargeLevel * 30); // Initiate massive screen shake
      // Spawn initial blast shockwaves
      if (palmCenter) {
        shockwaves.push(new Shockwave(palmCenter.x, palmCenter.y, 'var(--neon-red)'));
        shockwaves.push(new Shockwave(palmCenter.x, palmCenter.y, 'var(--neon-orange)'));
        shockwaves.push(new Shockwave(palmCenter.x, palmCenter.y, 'var(--neon-blue)'));
      }
    }
    // High energy discharge speed
    chargeLevel = Math.max(0.0, chargeLevel - dt * 1.3);
  } else if (isCharging) {
    appState = 'CHARGING';
    // Accumulate charge
    chargeLevel = Math.min(1.0, chargeLevel + dt * 0.28); // ~3.5 seconds to fully charge
    
    // Spawn swirling particles
    if (palmCenter && Math.random() < 0.8) {
      const colors = ['var(--neon-green)', 'var(--neon-blue)', 'var(--neon-orange)'];
      const c = colors[Math.floor(Math.random() * colors.length)];
      particles.push(new Particle(palmCenter.x, palmCenter.y, c, true));
    }
  } else {
    // Decay state
    if (appState === 'FIRING' && chargeLevel <= 0.01) {
      appState = 'STANDBY';
    } else if (appState !== 'FIRING') {
      appState = 'STANDBY';
      chargeLevel = Math.max(0.0, chargeLevel - dt * 0.08); // Slow decay when idle
    }
  }
  
  // Update Sound levels
  synth.updateChargeSound(chargeLevel, isCharging);
  synth.updateBeamSound(chargeLevel, appState === 'FIRING');
  
  // Update status telemetry label
  statusText.textContent = appState;
  if (appState === 'CHARGING') {
    statusText.style.color = 'var(--neon-green)';
    statusText.style.textShadow = '0 0 8px var(--neon-green)';
  } else if (appState === 'FIRING') {
    statusText.style.color = 'var(--neon-red)';
    statusText.style.textShadow = '0 0 8px var(--neon-red)';
  } else {
    statusText.style.color = 'var(--neon-blue)';
    statusText.style.textShadow = '0 0 8px var(--neon-blue)';
  }
  
  // Update energy UI meter
  const fillPercent = Math.round(chargeLevel * 100);
  chargeBar.style.width = `${fillPercent}%`;
  chargeVal.textContent = `${fillPercent}%`;
  
  // Dynamic border fill glow
  if (chargeLevel > 0.8) {
    chargeBar.style.boxShadow = `0 0 15px var(--neon-orange)`;
    chargeBar.style.background = `linear-gradient(90deg, var(--neon-green), var(--neon-orange), var(--neon-red))`;
  } else if (chargeLevel > 0.4) {
    chargeBar.style.boxShadow = `0 0 10px var(--neon-green)`;
    chargeBar.style.background = `linear-gradient(90deg, var(--neon-green), var(--neon-orange))`;
  } else {
    chargeBar.style.boxShadow = `0 0 5px var(--neon-blue)`;
    chargeBar.style.background = `var(--neon-blue)`;
  }
}

function drawWebcamBg() {
  const canvasWidth = canvasElement.width;
  const canvasHeight = canvasElement.height;
  const videoWidth = videoElement.videoWidth;
  const videoHeight = videoElement.videoHeight;
  
  if (videoWidth === 0 || videoHeight === 0 || canvasWidth === 0 || canvasHeight === 0) return;
  
  const canvasRatio = canvasWidth / canvasHeight;
  const videoRatio = videoWidth / videoHeight;
  
  let sx, sy, sw, sh;
  if (videoRatio > canvasRatio) {
    sh = videoHeight;
    sw = sh * canvasRatio;
    sx = (videoWidth - sw) * 0.5;
    sy = 0;
  } else {
    sw = videoWidth;
    sh = sw / canvasRatio;
    sx = 0;
    sy = (videoHeight - sh) * 0.5;
  }
  
  ctx.save();
  if (toggleMirror.checked) {
    ctx.translate(canvasWidth, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(videoElement, sx, sy, sw, sh, 0, 0, canvasWidth, canvasHeight);
  ctx.restore();
  
  // Overlay dark blend for contrast
  ctx.fillStyle = 'rgba(5, 6, 15, 0.45)';
  ctx.fillRect(0, 0, canvasWidth, canvasHeight);
}

function drawDigitalGrid() {
  ctx.fillStyle = '#050610';
  ctx.fillRect(0, 0, canvasElement.width, canvasElement.height);
  
  // Grid Lines
  ctx.strokeStyle = 'rgba(0, 240, 255, 0.05)';
  ctx.lineWidth = 1;
  const step = 40;
  
  for (let x = 0; x < canvasElement.width; x += step) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, canvasElement.height);
    ctx.stroke();
  }
  for (let y = 0; y < canvasElement.height; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(canvasElement.width, y);
    ctx.stroke();
  }
}

function drawSpiritBombCore() {
  rotationPhase += 0.025 + chargeLevel * 0.06;
  const x = palmCenter.x;
  const y = palmCenter.y;
  
  // Base Core Radius grows larger (20px to 105px)
  const radius = 20 + chargeLevel * 85;
  
  ctx.save();
  
  // Detect if the hand is clenched (meaning the energy is hidden inside the fist)
  const isClenched = isFistDetected;
  
  // 1. Draw glowing outer radial field (aura leaking behind/around the fist)
  const glowRadius = radius * (isClenched ? 1.6 : 2.0);
  const gradOuter = ctx.createRadialGradient(x, y, radius * 0.1, x, y, glowRadius);
  gradOuter.addColorStop(0, `rgba(0, 216, 255, ${isClenched ? 0.3 : 0.45})`);
  gradOuter.addColorStop(0.5, `rgba(255, 0, 160, ${isClenched ? 0.1 : 0.2})`);
  gradOuter.addColorStop(1, 'rgba(0, 0, 0, 0)');
  
  ctx.beginPath();
  ctx.arc(x, y, glowRadius, 0, Math.PI * 2);
  ctx.fillStyle = gradOuter;
  ctx.fill();
  
  // 2. Draw a cluster of chaotic lightning bolts peeking out (No clean circles!)
  ctx.strokeStyle = '#ffffff';
  ctx.lineCap = 'round';
  ctx.shadowBlur = 20;
  
  const boltCount = 6 + Math.floor(chargeLevel * 6);
  for (let i = 0; i < boltCount; i++) {
    const angle = (i / boltCount) * Math.PI * 2 + rotationPhase;
    
    // If clenched, offset the start point outward to simulate leaking from between fingers
    const startOffset = isClenched ? radius * 0.32 : 0;
    const branchLength = radius * (isClenched ? 0.45 : 0.9) * (0.8 + Math.random() * 0.4);
    
    // Choose neon color for the lightning glow
    const colors = ['var(--neon-blue)', 'var(--neon-orange)', 'var(--neon-red)'];
    const glowColor = colors[i % colors.length];
    ctx.strokeStyle = '#ffffff';
    ctx.shadowColor = glowColor;
    ctx.lineWidth = (1.5 + chargeLevel * 2.5) * (isClenched ? 0.65 : 1.0);
    ctx.globalAlpha = isClenched ? 0.45 : 1.0; // Dim peeking lightning
    
    const sx = x + Math.cos(angle) * startOffset;
    const sy = y + Math.sin(angle) * startOffset;
    const targetX = x + Math.cos(angle) * (startOffset + branchLength);
    const targetY = y + Math.sin(angle) * (startOffset + branchLength);
    
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    
    const segments = 4;
    for (let j = 1; j <= segments; j++) {
      const t = j / segments;
      let nextX = sx + (targetX - sx) * t;
      let nextY = sy + (targetY - sy) * t;
      
      // Jagged perpendicular displacement
      if (j < segments) {
        const disp = (Math.random() - 0.5) * (isClenched ? 3 + chargeLevel * 6 : 8 + chargeLevel * 14);
        const perpX = -(targetY - sy);
        const perpY = (targetX - sx);
        const len = Math.hypot(perpX, perpY);
        if (len > 0) {
          nextX += (perpX / len) * disp;
          nextY += (perpY / len) * disp;
        }
      }
      ctx.lineTo(nextX, nextY);
    }
    ctx.stroke();
  }
  
  // 3. Draw a tiny white hot plasma core in the center (nearly completely hidden if clenched)
  ctx.beginPath();
  const innerRadius = isClenched ? (2 + chargeLevel * 5) : (8 + chargeLevel * 16);
  const innerSpikes = isClenched ? 6 : 8;
  ctx.globalAlpha = isClenched ? 0.65 : 1.0;
  
  for (let i = 0; i < innerSpikes; i++) {
    const angle = (i / innerSpikes) * Math.PI * 2 - rotationPhase;
    const r = innerRadius * (0.6 + Math.random() * 0.6);
    const px = x + Math.cos(angle) * r;
    const py = y + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = '#ffffff';
  ctx.shadowBlur = isClenched ? 8 : 15;
  ctx.fill();
  
  ctx.restore();
}

function drawLightningArcs(cx, cy, maxRadius, count) {
  ctx.save();
  ctx.strokeStyle = '#ffffff';
  ctx.shadowColor = 'var(--neon-blue)';
  ctx.shadowBlur = 15;
  ctx.lineWidth = 1.5;
  
  for (let i = 0; i < count; i++) {
    let angle = Math.random() * Math.PI * 2;
    let dist = 10 + Math.random() * (maxRadius - 10);
    let targetX = cx + Math.cos(angle) * dist;
    let targetY = cy + Math.sin(angle) * dist;
    
    // Draw jagged arc from center to target
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    
    let segments = 5;
    let currX = cx;
    let currY = cy;
    
    for (let j = 1; j <= segments; j++) {
      let t = j / segments;
      let nextX = cx + (targetX - cx) * t;
      let nextY = cy + (targetY - cy) * t;
      
      // Add perpendicular displacement
      if (j < segments) {
        let disp = (Math.random() - 0.5) * 15;
        let perpX = -(targetY - cy);
        let perpY = (targetX - cx);
        let len = Math.hypot(perpX, perpY);
        if (len > 0) {
          nextX += (perpX / len) * disp;
          nextY += (perpY / len) * disp;
        }
      }
      
      ctx.lineTo(nextX, nextY);
      currX = nextX;
      currY = nextY;
    }
    ctx.stroke();
  }
  ctx.restore();
}

function drawSpikyExplosion(x, y, radius, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  
  const spikes = 20; // More spikes for extreme jaggedness
  
  // Outer layer (Neon Red/Orange)
  ctx.beginPath();
  for (let i = 0; i < spikes; i++) {
    const angle = (i / spikes) * Math.PI * 2;
    // High jagged fluctuation for maximum violence
    const r = radius * (0.65 + Math.sin(angle * 7 + Date.now() * 0.08) * 0.2 + Math.random() * 0.25);
    const px = x + Math.cos(angle) * r;
    const py = y + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = 'rgba(255, 10, 50, 0.9)';
  ctx.shadowColor = 'var(--neon-red)';
  ctx.shadowBlur = 40;
  ctx.fill();
  
  // Mid layer (Fiery Orange/Yellow)
  ctx.beginPath();
  for (let i = 0; i < spikes; i++) {
    const angle = (i / spikes) * Math.PI * 2;
    const r = radius * 0.65 * (0.7 + Math.cos(angle * 5 - Date.now() * 0.05) * 0.15 + Math.random() * 0.15);
    const px = x + Math.cos(angle) * r;
    const py = y + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = 'rgba(255, 190, 0, 0.98)';
  ctx.shadowColor = 'var(--neon-orange)';
  ctx.shadowBlur = 25;
  ctx.fill();
  
  // Inner Core (White Hot Plasma)
  ctx.beginPath();
  for (let i = 0; i < spikes; i++) {
    const angle = (i / spikes) * Math.PI * 2;
    const r = radius * 0.3 * (0.8 + Math.random() * 0.25);
    const px = x + Math.cos(angle) * r;
    const py = y + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = '#ffffff';
  ctx.shadowBlur = 15;
  ctx.fill();
  
  ctx.restore();
}

function drawRadialLightningBurst() {
  const px = palmCenter.x;
  const py = palmCenter.y;
  
  const t = Math.min(1.0, Math.max(0.0, (initialChargeLevel - chargeLevel) / (initialChargeLevel || 0.01)));
  const alpha = 1.0 - t;
  
  ctx.save();
  
  // 1. Draw soft nebula clouds (bomb2.jpg style) - Denser, higher opacity
  const cloudCount = 10;
  const maxRadius = 180 + initialChargeLevel * 280;
  const radius = t * maxRadius;
  
  for (let i = 0; i < cloudCount; i++) {
    const angle = (i / cloudCount) * Math.PI * 2 + (rotationPhase * 0.7);
    const cloudDist = radius * 0.75;
    const cx = px + Math.cos(angle) * cloudDist;
    const cy = py + Math.sin(angle) * cloudDist;
    const cloudRadius = 60 + t * 120;
    
    ctx.save();
    ctx.globalAlpha = alpha * 0.55; // Darker/higher opacity clouds
    
    const gradCloud = ctx.createRadialGradient(cx, cy, 0, cx, cy, cloudRadius);
    if (i % 2 === 0) {
      gradCloud.addColorStop(0, 'rgba(230, 0, 120, 0.85)'); // Magenta/Red core
      gradCloud.addColorStop(0.5, 'rgba(255, 90, 0, 0.35)'); // Orange boundary
      gradCloud.addColorStop(1, 'rgba(0, 0, 0, 0)');
    } else {
      gradCloud.addColorStop(0, 'rgba(0, 216, 255, 0.85)'); // Deep Cyan core
      gradCloud.addColorStop(0.5, 'rgba(220, 240, 0, 0.35)'); // Yellow/Teal boundary
      gradCloud.addColorStop(1, 'rgba(0, 0, 0, 0)');
    }
    
    ctx.beginPath();
    ctx.arc(cx, cy, cloudRadius, 0, Math.PI * 2);
    ctx.fillStyle = gradCloud;
    ctx.fill();
    ctx.restore();
  }
  
  // 2. Draw spiky blast center (bomb.jpg style) - Higher expansion
  const spikyRadius = t * (100 + initialChargeLevel * 200);
  if (spikyRadius > 5) {
    drawSpikyExplosion(px, py, spikyRadius, alpha);
  }
  
  // 3. Draw expanding shockwaves
  if (Math.random() < 0.35) {
    shockwaves.push(new Shockwave(px, py, 'var(--neon-red)'));
    shockwaves.push(new Shockwave(px, py, 'var(--neon-orange)'));
    shockwaves.push(new Shockwave(px, py, 'var(--neon-blue)'));
  }
  
  // 4. Draw expanding lightning filaments (bomb2.jpg style) - Thicker
  const boltsCount = 10 + Math.floor(initialChargeLevel * 10);
  ctx.strokeStyle = '#ffffff';
  ctx.lineCap = 'round';
  
  for (let i = 0; i < boltsCount; i++) {
    const baseAngle = (i / boltsCount) * Math.PI * 2;
    const angle = baseAngle + (Math.random() - 0.5) * 0.45;
    
    // Stretch outward with t
    const maxDist = t * (240 + initialChargeLevel * 400);
    const tx = px + Math.cos(angle) * maxDist;
    const ty = py + Math.sin(angle) * maxDist;
    
    ctx.lineWidth = (4.5 + initialChargeLevel * 6.5) * alpha; // Much thicker lightning
    
    const colors = ['var(--neon-blue)', 'var(--neon-orange)', 'var(--neon-red)'];
    const boltColor = colors[Math.floor(Math.random() * colors.length)];
    ctx.shadowColor = boltColor;
    ctx.shadowBlur = 20 + Math.random() * 20;
    ctx.globalAlpha = alpha;
    
    ctx.beginPath();
    ctx.moveTo(px, py);
    
    const segments = 5 + Math.floor(Math.random() * 4);
    
    for (let j = 1; j <= segments; j++) {
      const segmentProgress = j / segments;
      let nextX = px + (tx - px) * segmentProgress;
      let nextY = py + (ty - py) * segmentProgress;
      
      if (j < segments) {
        // Highly volatile zig-zag displacement
        const disp = (Math.random() - 0.5) * (24 + initialChargeLevel * 30) * (1.0 - t);
        const perpX = -(ty - py);
        const perpY = (tx - px);
        const len = Math.hypot(perpX, perpY);
        if (len > 0) {
          nextX += (perpX / len) * disp;
          nextY += (perpY / len) * disp;
        }
      }
      ctx.lineTo(nextX, nextY);
    }
    ctx.stroke();
    
    // Branching
    if (Math.random() < 0.45 && t < 0.8) {
      const branchIndex = Math.floor(segments * 0.4) + 1;
      const bt = branchIndex / segments;
      const bx = px + (tx - px) * bt;
      const by = py + (ty - py) * bt;
      
      const branchAngle = angle + (Math.random() - 0.5) * 1.3;
      const branchDist = maxDist * (0.35 + Math.random() * 0.2);
      const btx = bx + Math.cos(branchAngle) * branchDist;
      const bty = by + Math.sin(branchAngle) * branchDist;
      
      ctx.beginPath();
      ctx.moveTo(bx, by);
      ctx.lineWidth = ctx.lineWidth * 0.5;
      
      for (let k = 1; k <= 3; k++) {
        const kt = k / 3;
        let nBX = bx + (btx - bx) * kt;
        let nBY = by + (bty - by) * kt;
        if (k < 3) {
          const disp = (Math.random() - 0.5) * 12 * (1.0 - t);
          const perpX = -(bty - by);
          const perpY = (btx - bx);
          const len = Math.hypot(perpX, perpY);
          if (len > 0) {
            nBX += (perpX / len) * disp;
            nBY += (perpY / len) * disp;
          }
        }
        ctx.lineTo(nBX, nBY);
      }
      ctx.stroke();
    }
  }
  
  // Particle sparks flying out
  if (Math.random() < 0.95) {
    const colors = ['var(--neon-green)', 'var(--neon-orange)', 'var(--neon-red)'];
    const sparkColor = colors[Math.floor(Math.random() * colors.length)];
    particles.push(new Particle(px, py, sparkColor, false));
  }
  
  ctx.restore();
}

function updateAndDrawParticles() {
  // Update & Draw Particles
  particles = particles.filter(p => p.life > 0);
  particles.forEach(p => {
    p.update(palmCenter ? palmCenter.x : 0, palmCenter ? palmCenter.y : 0);
    p.draw(ctx);
  });
  
  // Update & Draw Shockwaves
  shockwaves = shockwaves.filter(s => s.life > 0);
  shockwaves.forEach(s => {
    s.update();
    s.draw(ctx);
  });
}

async function loadMediaPipe() {
  try {
    const FilesetResolver = window.FilesetResolver;
    const HandLandmarker = window.HandLandmarker;
    
    if (!FilesetResolver || !HandLandmarker) {
      throw new Error("MediaPipe Tasks-Vision library not loaded. Please check your internet connection.");
    }
    
    console.log("Loading WASM vision assets...");
    const vision = await FilesetResolver.forVisionTasks(
      "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm"
    );
    
    console.log("Instantiating CPU-delegated HandLandmarker...");
    handLandmarker = await HandLandmarker.createFromOptions(vision, {
      baseOptions: {
        modelAssetPath: "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task",
        delegate: "CPU"
      },
      runningMode: "VIDEO",
      numHands: 1
    });
    
    console.log("Requesting camera access...");
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: "user",
        width: { ideal: 640 },
        height: { ideal: 480 }
      }
    });
    
    videoElement.srcObject = stream;
    videoElement.muted = true;
    videoElement.setAttribute("playsinline", "true");
    videoElement.setAttribute("webkit-playsinline", "true");
    await videoElement.play();
    
    // Hide loader HUD
    loadingScreen.classList.add('hidden');
    appContainer.classList.remove('hidden');
    appActive = true;
    
    requestAnimationFrame(renderFrame);
    console.log("Camera started successfully.");
  } catch (err) {
    console.error("Core Init Failed:", err);
    alert("System Core Initialization Failed:\nWebcam access is blocked or model loading failed.\n\nPlease check permissions and try again.");
    location.reload();
  }
}

// Initialize Application System
function startSystem() {
  if (systemInitialized) return;
  systemInitialized = true;
  
  // Initialize Web Audio with current volume slider level
  const volume = parseFloat(volumeControl.value) / 100;
  synth.init(volume);
  
  // Transition views
  startOverlay.style.opacity = '0';
  setTimeout(() => {
    startOverlay.classList.add('hidden');
    loadingScreen.classList.remove('hidden');
    
    // Load MediaPipe tracking
    loadMediaPipe();
  }, 500);
}

// UI Event Handlers
startBtn.addEventListener('click', startSystem);

volumeControl.addEventListener('input', (e) => {
  const val = e.target.value;
  volumeVal.textContent = `${val}%`;
  synth.setVolume(parseFloat(val) / 100);
});
