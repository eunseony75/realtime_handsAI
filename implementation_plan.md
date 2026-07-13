# Real-Time Spirit Bomb Hand-Tracking Web App

This project will create a highly interactive, visually stunning web application that uses the webcam to track the user's hand. When the user makes a fist, it charges an energy sphere ("Spirit Bomb" style) with particle accumulation. When the user opens their hand, it fires a brilliant, multi-colored (neon green, orange, red) energy beam with screenshake, shockwaves, and dynamic audio effects.

## User Review Required

> [!IMPORTANT]
> **Webcam Permission & Browser Sound Policy**: 
> - The application requires camera access to track hands in real-time.
> - Web Audio API requires a user interaction (like clicking a "Start Core" button) to start playing audio. We will design a gorgeous introductory glassmorphic screen with a start button to initialize both.

## Proposed Changes

We will build the application using Vanilla HTML5, CSS3, and JavaScript, leveraging MediaPipe Hands via CDN and Web Audio API for browser-synthesized audio effects.

### Components

#### [NEW] [index.html](file:///c:/Users/검은토끼/Downloads/anti/realtime_handsAI/index.html)
- Create a modern, responsive HTML structure.
- Import MediaPipe Hands legacy CDN scripts (`camera_utils.js`, `hands.js`).
- Add canvas element for rendering the camera feed, hand landmarks, energy core, particles, and laser beam.
- Add controls UI for volume, camera select, calibration indicators, and user feedback.

#### [NEW] [style.css](file:///c:/Users/검은토끼/Downloads/anti/realtime_handsAI/style.css)
- Implement a premium Dark Sci-Fi themed design system.
- Include glassmorphic panels, glowing neon animations (`box-shadow`, `text-shadow`), custom slider styling, and loading states.
- Set up responsive layouts so the camera canvas scales properly while keeping controls accessible.

#### [NEW] [app.js](file:///c:/Users/검은토끼/Downloads/anti/realtime_handsAI/app.js)
- **Hand Tracking Core**: Initialize MediaPipe Hands and capture camera frames. Detect hand state (Fist = Charging, Open Hand = Firing).
- **Web Audio Engine**: Create custom synthesized audio nodes:
  - *Hum/Charge Sound*: Low frequency oscillating base, rising pitch fm-synthesizer, high resonance filter.
  - *Fire Sound*: Low frequency explosion sweep, high-pass white noise hiss, pitch sweep drop.
- **Canvas Renderer & Physics Engine**:
  - *Particles*: Charge particles swirling into the palm.
  - *Spirit Bomb Sphere*: Expanding, rotating energy ball with overlapping neon green, orange, and red gradients.
  - *Laser Beam*: Thick multi-colored beam, lightning/electricity arcs, lens flares, and debris particles.
  - *Screen Shake*: Trigger dynamic screen translation offsets proportional to charge and beam intensity.

## Verification Plan

### Manual Verification
1. Run a local web server (or open `index.html` in browser).
2. Click "Start Core" to grant camera access and activate Web Audio.
3. Test fist detection: verify that energy particles gather to the hand and the sphere charges.
4. Test open hand detection: verify that the laser beam fires with high-intensity visual effects and sound.
5. Verify sound synthesis matches the theme (epic rising hum for charging, heavy beam sound for firing).
