// 沙盤平滑運鏡、劇院軌道漂移、鏡頭震動與響應式視角姿態控制器（自 scene.js 抽出，零行為變更）
import { Vector3 } from '../vendor/three.module.js';
import { svgToWorld } from './geo.js';
import {
  DEFAULT_CAMERA_POS,
  DEFAULT_TARGET,
  TOPDOWN_CAMERA_POS,
  TOPDOWN_TARGET
} from './sceneMaterials.js';

export class SceneCameraController {
  constructor(getDeps) {
    this._getDeps = getDeps;
    this.cameraAnim = null;
    this.tourDrift = null;
    this.wgShake = null;
    this._shakeOffset = new Vector3();
    this._projVec = new Vector3();
    this._shaking = false;
  }

  getResponsiveDefaultPose(w, h) {
    const { container } = this._getDeps();
    const vw = w || container.clientWidth || window.innerWidth;
    const vh = h || container.clientHeight || window.innerHeight;
    const aspect = vw / Math.max(vh, 1);
    if (aspect >= 1.15) {
      return {
        fov: 40,
        pos: DEFAULT_CAMERA_POS.clone(),
        target: DEFAULT_TARGET.clone()
      };
    }
    const t = Math.max(0, Math.min(1, (1.15 - aspect) / 0.65));
    const fov = 40 + t * 14;
    const distScale = Math.min(1.52, Math.max(1.0, 1.15 / Math.max(aspect, 0.52)));
    const target = DEFAULT_TARGET.clone();
    const offset = DEFAULT_CAMERA_POS.clone().sub(target).multiplyScalar(distScale);
    return {
      fov,
      pos: target.clone().add(offset),
      target
    };
  }

  getResponsiveTopDownPose(w, h) {
    const { container } = this._getDeps();
    const vw = w || container.clientWidth || window.innerWidth;
    const vh = h || container.clientHeight || window.innerHeight;
    const aspect = vw / Math.max(vh, 1);
    if (aspect >= 1.15) {
      return {
        pos: TOPDOWN_CAMERA_POS.clone(),
        target: TOPDOWN_TARGET.clone()
      };
    }
    const distScale = Math.min(1.65, Math.max(1.0, 1.15 / Math.max(aspect, 0.5)));
    const target = TOPDOWN_TARGET.clone();
    const offset = TOPDOWN_CAMERA_POS.clone().sub(target).multiplyScalar(distScale);
    return {
      pos: target.clone().add(offset),
      target
    };
  }

  resetView() {
    const pose = this.getResponsiveDefaultPose();
    this.animateCameraTo(pose.pos, pose.target, 620);
  }

  topDownView() {
    const pose = this.getResponsiveTopDownPose();
    this.animateCameraTo(pose.pos, pose.target, 620);
  }

  focusOnSvgCoords(coords, durationMs = 480) {
    if (!coords) return;
    const { camera, controls } = this._getDeps();
    const w = svgToWorld(coords.x, coords.y);
    const offset = camera.position.clone().sub(controls.target);
    const destTarget = new Vector3(
      Math.max(-46, Math.min(46, w.x)),
      0,
      Math.max(-28, Math.min(28, w.z))
    );
    const destPos = destTarget.clone().add(offset);
    this.animateCameraTo(destPos, destTarget, durationMs);
  }

  projectSvgToScreen(coords, yOffset = 2.6) {
    if (!coords) return { x: window.innerWidth * 0.5, y: window.innerHeight * 0.45 };
    const { camera, container } = this._getDeps();
    const w = svgToWorld(coords.x, coords.y);
    const v = this._projVec.set(w.x, yOffset, w.z);
    v.project(camera);
    const rect = container.getBoundingClientRect();
    return {
      x: (v.x * 0.5 + 0.5) * rect.width + rect.left,
      y: (-v.y * 0.5 + 0.5) * rect.height + rect.top
    };
  }

  animateCameraTo(destPos, destTarget, durationMs = 600, opts = {}) {
    const { camera, controls } = this._getDeps();
    this.tourDrift = null;
    this.cameraAnim = {
      startPos: camera.position.clone(),
      endPos: destPos.clone(),
      startTarget: controls.target.clone(),
      endTarget: destTarget.clone(),
      startTime: performance.now(),
      duration: durationMs,
      easeInOut: Boolean(opts.easeInOut),
      onDone: opts.onDone || null
    };
  }

  getCameraDistance() {
    const { camera, controls } = this._getDeps();
    return camera.position.distanceTo(controls.target);
  }

  getCameraState() {
    const { camera, controls } = this._getDeps();
    return {
      pos: camera.position.clone(),
      target: controls.target.clone()
    };
  }

  restoreCameraState(state, durationMs = 620) {
    if (!state?.pos || !state?.target) return;
    this.animateCameraTo(state.pos, state.target, durationMs, { easeInOut: true });
  }

  setCameraInstant(targetSvg, offsetObj) {
    const { camera, controls } = this._getDeps();
    this.cameraAnim = null;
    this.tourDrift = null;
    const w = svgToWorld(targetSvg.x, targetSvg.y);
    const tx = Math.max(-46, Math.min(46, w.x));
    const tz = Math.max(-28, Math.min(28, w.z));
    controls.target.set(tx, 0, tz);
    camera.position.set(tx + offsetObj.x, offsetObj.y, tz + offsetObj.z);
    controls.update();
  }

  flyToTourShot(targetSvg, camOffset, durationMs = 1350, orbitDriftRad = 0, driftDurationSec = 6.0) {
    const w = svgToWorld(targetSvg.x, targetSvg.y);
    const tx = Math.max(-46, Math.min(46, w.x));
    const tz = Math.max(-28, Math.min(28, w.z));
    const destTarget = new Vector3(tx, 0, tz);
    const destPos = new Vector3(tx + camOffset.x, camOffset.y, tz + camOffset.z);
    this.animateCameraTo(destPos, destTarget, durationMs, {
      easeInOut: true,
      onDone: () => {
        if (Math.abs(orbitDriftRad) > 1e-4) {
          this.tourDrift = {
            baseOffset: new Vector3(camOffset.x, camOffset.y, camOffset.z),
            target: destTarget.clone(),
            startTime: performance.now(),
            durationMs: Math.max(1000, driftDurationSec * 1000),
            totalAngle: orbitDriftRad
          };
        }
      }
    });
  }

  stopTourDrift() {
    this.tourDrift = null;
  }

  cancelMotion() {
    this.cameraAnim = null;
    this.tourDrift = null;
  }

  triggerShake(durationMs = 180, intensity = 0.34) {
    this.wgShake = {
      startTime: performance.now(),
      duration: Math.max(80, durationMs),
      intensity
    };
  }

  clearShake() {
    this.wgShake = null;
  }

  stepMotion(now) {
    const { camera, controls } = this._getDeps();
    if (this.cameraAnim) {
      const rawT = Math.min(1, (now - this.cameraAnim.startTime) / this.cameraAnim.duration);
      const ease = this.cameraAnim.easeInOut
        ? (rawT < 0.5 ? 4 * rawT * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 3) / 2)
        : (1 - Math.pow(1 - rawT, 3));
      camera.position.lerpVectors(this.cameraAnim.startPos, this.cameraAnim.endPos, ease);
      controls.target.lerpVectors(this.cameraAnim.startTarget, this.cameraAnim.endTarget, ease);
      if (rawT >= 1) {
        const cb = this.cameraAnim.onDone;
        this.cameraAnim = null;
        cb?.();
      }
    } else if (this.tourDrift) {
      const d = this.tourDrift;
      const frac = Math.min(1, (now - d.startTime) / d.durationMs);
      const angle = d.totalAngle * frac;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const bx = d.baseOffset.x;
      const bz = d.baseOffset.z;
      controls.target.copy(d.target);
      camera.position.set(
        d.target.x + bx * cosA - bz * sinA,
        d.baseOffset.y,
        d.target.z + bx * sinA + bz * cosA
      );
      if (frac >= 1) this.tourDrift = null;
    }

    controls.target.x = Math.max(-52, Math.min(52, controls.target.x));
    controls.target.z = Math.max(-34, Math.min(34, controls.target.z));
    controls.target.y = 0;
    controls.update();
  }

  beginRenderShake(now) {
    this._shaking = false;
    if (!this.wgShake) return;
    const sT = (now - this.wgShake.startTime) / this.wgShake.duration;
    if (sT >= 1) {
      this.wgShake = null;
      return;
    }
    const { camera } = this._getDeps();
    const decay = 1 - sT;
    const amp = this.wgShake.intensity * decay * decay;
    this._shakeOffset.set(
      Math.sin(now * 0.095) * amp,
      Math.cos(now * 0.13) * amp * 0.45,
      Math.sin(now * 0.115 + 1.3) * amp
    );
    camera.position.add(this._shakeOffset);
    this._shaking = true;
  }

  endRenderShake() {
    if (!this._shaking) return;
    const { camera } = this._getDeps();
    camera.position.sub(this._shakeOffset);
    this._shaking = false;
  }
}
