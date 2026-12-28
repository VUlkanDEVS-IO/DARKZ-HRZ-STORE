import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LOBBY_CAMERA, LobbyOrbitInput, advanceVerticalPhysics, cameraRelativeMovement,
  dampAngle, isGameUiTarget, orbitCameraPosition, resolveAnimationState
} from './lobby-controller.mjs';

test('WASD moves relative to camera yaw and diagonal speed is normalized', () => {
  assert.deepEqual(cameraRelativeMovement({ KeyW: true }, 0), { x: 0, z: -1, length: 1 });
  assert.deepEqual(cameraRelativeMovement({ KeyD: true }, 0), { x: 1, z: 0, length: 1 });
  const diagonal = cameraRelativeMovement({ KeyW: true, KeyD: true }, 0);
  assert.ok(Math.abs(Math.hypot(diagonal.x, diagonal.z) - 1) < 1e-9);
});

test('camera orbit respects pitch and camera-relative spherical placement', () => {
  const point = orbitCameraPosition({ x: 2, y: 0, z: 3 }, 0, 0, 6, 1.3);
  assert.equal(point.x, 2);
  assert.equal(point.y, 1.3);
  assert.equal(point.z, 9);
});

test('vertical physics permits one grounded jump and lands with zero vertical velocity', () => {
  const jump = advanceVerticalPhysics({ y: 0, velocityY: 0, grounded: true }, 1 / 60, 0, true);
  assert.equal(jump.jumped, true);
  assert.equal(jump.grounded, false);
  assert.ok(jump.velocityY > 0);
  const noDoubleJump = advanceVerticalPhysics(jump, 1 / 60, 0, true);
  assert.equal(noDoubleJump.jumped, false);
  let state = jump;
  for (let i = 0; i < 180 && !state.grounded; i++) {
    state = advanceVerticalPhysics(state, 1 / 60, 0, false);
  }
  assert.equal(state.grounded, true);
  assert.equal(state.y, 0);
  assert.equal(state.velocityY, 0);
});

test('animation resolver distinguishes idle, walk, run, jump and fall', () => {
  assert.equal(resolveAnimationState(0, 0, true, false), 'idle');
  assert.equal(resolveAnimationState(2, 0, true, false), 'walk');
  assert.equal(resolveAnimationState(5, 0, true, true), 'run');
  assert.equal(resolveAnimationState(0, 4, false, false), 'jump');
  assert.equal(resolveAnimationState(0, -3, false, false), 'fall');
});

test('angle damping crosses the -PI/PI seam by the shorter arc', () => {
  const value = dampAngle(Math.PI - 0.1, -Math.PI + 0.1, 10, 0.05);
  assert.ok(value > 3 || value < -3);
});

test('camera wheel zoom is clamped and right mouse is the only orbit drag button', () => {
  class FakeCanvas extends EventTarget {
    captured = null;
    setPointerCapture(id) { this.captured = id; }
    hasPointerCapture(id) { return this.captured === id; }
    releasePointerCapture() { this.captured = null; }
  }
  const canvas = new FakeCanvas();
  let enabled = true;
  const changes = [];
  const orbit = new LobbyOrbitInput(canvas, { getEnabled: () => enabled, onChange: v => changes.push(v) });
  orbit.attach();
  const dispatch = (type, props) => {
    const event = new Event(type, { cancelable: true });
    Object.assign(event, props);
    canvas.dispatchEvent(event);
    return event;
  };
  dispatch('pointerdown', { button: 0, pointerId: 1, clientX: 10, clientY: 10 });
  dispatch('pointermove', { pointerId: 1, clientX: 30, clientY: 30 });
  assert.equal(changes.length, 0);
  dispatch('pointerdown', { button: 2, pointerId: 2, clientX: 10, clientY: 10 });
  dispatch('pointermove', { pointerId: 2, clientX: 30, clientY: 20 });
  assert.equal(changes.length, 1);
  assert.equal(canvas.captured, 2);
  dispatch('pointerup', { pointerId: 2 });
  dispatch('wheel', { deltaY: -50000 });
  assert.equal(orbit.distance, LOBBY_CAMERA.minDistance);
  dispatch('wheel', { deltaY: 50000 });
  assert.equal(orbit.distance, LOBBY_CAMERA.maxDistance);
  enabled = false;
  const before = orbit.distance;
  const wheel = dispatch('wheel', { deltaY: -200 });
  assert.equal(wheel.defaultPrevented, false);
  assert.equal(orbit.distance, before);
  orbit.detach();
});

test('keyboard input is suppressed for text fields and overlay controls', () => {
  assert.equal(isGameUiTarget({ tagName: 'INPUT', closest: () => ({}) }), true);
  assert.equal(isGameUiTarget({ tagName: 'CANVAS', closest: selector => selector.includes('.dz-topbar') ? {} : null }), true);
  assert.equal(isGameUiTarget({ tagName: 'CANVAS', closest: () => null }), false);
});
