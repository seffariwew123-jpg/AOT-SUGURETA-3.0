import * as THREE from 'three';
import type { TowerCollider } from './types';

export const SPAWN_POS = new THREE.Vector3(0, 0, 58);

export const LOCK_SNAP_OFFSETS: ReadonlyArray<readonly [number, number]> = [
  [0, 0],
  [0.024, 0],
  [-0.024, 0],
  [0, 0.026],
  [0, -0.026],
];

export interface HookState {
  active: boolean;
  latched: boolean;
  anchor: THREE.Vector3;
  normal: THREE.Vector3;
  isGround: boolean;
  collider: TowerCollider | null;
  targetObject: THREE.Object3D | null;
  targetLocalPos: THREE.Vector3;
  targetLocalNormal: THREE.Vector3;
  mindlessTitanId: number | null;
  ropeLength: number;
  extendProgress: number;
  travelSpeed: number;
  mesh: THREE.Mesh;
  claw: THREE.Group;
}

export interface SoftPuff {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  life: number;
  scale0: number;
  scale1: number;
  startOpacity: number;
  rot: number;
  rotVel: number;
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
}

export interface ShockwaveRing {
  active: boolean;
  age: number;
  life: number;
  scale0: number;
  scale1: number;
  billboard: boolean;
  mesh: THREE.Mesh;
  mat: THREE.ShaderMaterial;
}

export interface ActiveSpear {
  mesh: THREE.Group;
  flameOuter: THREE.Mesh;
  flameInner: THREE.Mesh;
  pos: THREE.Vector3;
  prevPos: THREE.Vector3;
  vel: THREE.Vector3;
  dir: THREE.Vector3;
  p0: THREE.Vector3;
  p1: THREE.Vector3;
  p2: THREE.Vector3;
  curveDuration: number;
  curveU: number;
  side: -1 | 1;
  age: number;
  dist: number;
  state: 'charging' | 'flying' | 'stuck';
  chargeTimer: number;
  fuseTimer: number;
  smokeTimer: number;
  sparkTimer: number;
  waveTimer: number;
  targetObject: THREE.Object3D | null;
  targetLocalPos: THREE.Vector3;
  targetLocalQuat: THREE.Quaternion;
  mindlessTitanId: number | null;
}

export interface EjectedBlade {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  age: number;
  life: number;
}

export interface BloodDrop {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  life: number;
  mesh: THREE.Mesh;
}

export interface LimbDebris {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rotVel: THREE.Vector3;
  age: number;
  life: number;
}
