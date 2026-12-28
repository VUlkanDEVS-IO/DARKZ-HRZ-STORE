export const LOBBY_CAMERA = Object.freeze({
  minDistance: 2.65,
  maxDistance: 10.5,
  initialDistance: 6.2,
  minPitch: -0.18,
  maxPitch: 1.12,
  baseSensitivity: 0.006,
  wheelScale: 0.001
});

export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function wrapAngle(angle) {
  let result = Number(angle) || 0;
  while (result > Math.PI) result -= Math.PI * 2;
  while (result < -Math.PI) result += Math.PI * 2;
  return result;
}

export function dampAngle(current, target, smoothing, deltaTime) {
  const alpha = 1 - Math.exp(-Math.max(0, smoothing) * clamp(deltaTime, 0, 0.05));
  return wrapAngle(current + wrapAngle(target - current) * alpha);
}

export function cameraRelativeMovement(keys, yaw) {
  const forwardX = -Math.sin(yaw);
  const forwardZ = -Math.cos(yaw);
  const rightX = Math.cos(yaw);
  const rightZ = -Math.sin(yaw);
  let x = 0;
  let z = 0;

  if (keys.KeyW || keys.ArrowUp) { x += forwardX; z += forwardZ; }
  if (keys.KeyS || keys.ArrowDown) { x -= forwardX; z -= forwardZ; }
  if (keys.KeyD || keys.ArrowRight) { x += rightX; z += rightZ; }
  if (keys.KeyA || keys.ArrowLeft) { x -= rightX; z -= rightZ; }

  const length = Math.hypot(x, z);
  if (length > 0) { x /= length; z /= length; }
  return { x, z, length: Math.min(1, length) };
}

export function orbitCameraPosition(target, yaw, pitch, distance, focusHeight = 1.3) {
  const horizontal = distance * Math.cos(pitch);
  return {
    x: target.x + Math.sin(yaw) * horizontal,
    y: target.y + focusHeight + Math.sin(pitch) * distance,
    z: target.z + Math.cos(yaw) * horizontal
  };
}

export function resolveAnimationState(horizontalSpeed, verticalSpeed, grounded, running) {
  if (!grounded) return verticalSpeed > 0.35 ? 'jump' : 'fall';
  if (horizontalSpeed < 0.08) return 'idle';
  return running ? 'run' : 'walk';
}

export function advanceVerticalPhysics(state, deltaTime, groundY, jumpPressed = false) {
  const dt = clamp(Number(deltaTime) || 0, 0, 0.05);
  let y = Number.isFinite(state.y) ? state.y : groundY;
  let velocityY = Number.isFinite(state.velocityY) ? state.velocityY : 0;
  let grounded = Boolean(state.grounded);
  let jumped = false;

  if (jumpPressed && grounded) {
    velocityY = 8.2;
    grounded = false;
    jumped = true;
  }

  if (!grounded) {
    velocityY = Math.max(-30, velocityY - 22 * dt);
    y += velocityY * dt;
  }

  if (y <= groundY) {
    y = groundY;
    velocityY = 0;
    grounded = true;
  }
  return { y, velocityY, grounded, jumped };
}

export function isGameUiTarget(target) {
  if (!target) return false;
  const element = target.nodeType === 3 ? target.parentElement : target;
  if (!element) return false;
  if (element.isContentEditable) return true;
  const selector = [
    'input', 'textarea', 'select', 'button', 'a', '[contenteditable="true"]',
    '[role="dialog"]', '[role="menu"]', '.dz-topbar', '.dz-chat',
    '.dz-pause-backdrop', '.chat-panel', '.menu-panel', '.mobile-controls', '.screen'
  ].join(',');
  return Boolean(element.closest?.(selector));
}

export class LobbyOrbitInput {
  constructor(canvas, options = {}) {
    if (!canvas?.addEventListener) throw new TypeError('O canvas do lobby é obrigatório.');
    this.canvas = canvas;
    this.getEnabled = options.getEnabled || (() => true);
    this.onChange = options.onChange || (() => {});
    this.sensitivity = LOBBY_CAMERA.baseSensitivity * clamp(Number(options.sensitivity) || 1, 0.1, 2);
    this.yaw = Number(options.yaw) || 0;
    this.pitch = clamp(Number(options.pitch) || 0.2, LOBBY_CAMERA.minPitch, LOBBY_CAMERA.maxPitch);
    this.distance = clamp(Number(options.distance) || LOBBY_CAMERA.initialDistance, LOBBY_CAMERA.minDistance, LOBBY_CAMERA.maxDistance);
    this.pointerId = null;
    this.lastX = 0;
    this.lastY = 0;
    this.attached = false;

    this.handleContextMenu = event => event.preventDefault();
    this.handlePointerDown = event => {
      if (!this.getEnabled() || event.button !== 2) return;
      event.preventDefault();
      this.pointerId = event.pointerId;
      this.lastX = event.clientX;
      this.lastY = event.clientY;
      this.canvas.setPointerCapture?.(event.pointerId);
    };
    this.handlePointerMove = event => {
      if (this.pointerId === null || event.pointerId !== this.pointerId || !this.getEnabled()) return;
      const dx = event.clientX - this.lastX;
      const dy = event.clientY - this.lastY;
      this.lastX = event.clientX;
      this.lastY = event.clientY;
      this.yaw = wrapAngle(this.yaw - dx * this.sensitivity);
      this.pitch = clamp(this.pitch - dy * this.sensitivity, LOBBY_CAMERA.minPitch, LOBBY_CAMERA.maxPitch);
      this.emit();
    };
    this.handlePointerEnd = event => {
      if (this.pointerId === null) return;
      if (event?.pointerId !== undefined && event.pointerId !== this.pointerId) return;
      const id = this.pointerId;
      this.pointerId = null;
      if (this.canvas.hasPointerCapture?.(id)) this.canvas.releasePointerCapture?.(id);
    };
    this.handleWheel = event => {
      if (!this.getEnabled()) return;
      event.preventDefault();
      const scale = Math.exp((Number(event.deltaY) || 0) * LOBBY_CAMERA.wheelScale);
      this.distance = clamp(this.distance * scale, LOBBY_CAMERA.minDistance, LOBBY_CAMERA.maxDistance);
      this.emit();
    };
  }

  attach() {
    if (this.attached) return;
    this.attached = true;
    this.canvas.addEventListener('contextmenu', this.handleContextMenu);
    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    this.canvas.addEventListener('pointermove', this.handlePointerMove);
    this.canvas.addEventListener('pointerup', this.handlePointerEnd);
    this.canvas.addEventListener('pointercancel', this.handlePointerEnd);
    this.canvas.addEventListener('lostpointercapture', this.handlePointerEnd);
    this.canvas.addEventListener('wheel', this.handleWheel, { passive: false });
  }

  detach() {
    if (!this.attached) return;
    this.handlePointerEnd();
    this.attached = false;
    this.canvas.removeEventListener('contextmenu', this.handleContextMenu);
    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    this.canvas.removeEventListener('pointermove', this.handlePointerMove);
    this.canvas.removeEventListener('pointerup', this.handlePointerEnd);
    this.canvas.removeEventListener('pointercancel', this.handlePointerEnd);
    this.canvas.removeEventListener('lostpointercapture', this.handlePointerEnd);
    this.canvas.removeEventListener('wheel', this.handleWheel);
  }

  setSensitivity(value) {
    this.sensitivity = LOBBY_CAMERA.baseSensitivity * clamp(Number(value) || 1, 0.1, 2);
  }

  reset({ yaw = 0, pitch = 0.2, distance = LOBBY_CAMERA.initialDistance } = {}) {
    this.yaw = wrapAngle(yaw);
    this.pitch = clamp(pitch, LOBBY_CAMERA.minPitch, LOBBY_CAMERA.maxPitch);
    this.distance = clamp(distance, LOBBY_CAMERA.minDistance, LOBBY_CAMERA.maxDistance);
    this.handlePointerEnd();
    this.emit();
  }

  emit() {
    this.onChange({ yaw: this.yaw, pitch: this.pitch, distance: this.distance });
  }
}
