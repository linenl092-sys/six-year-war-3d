// v7.0 複合式微縮戰棋 3D 兵種模型工廠（零外部 GLB 依賴、低面數高辨識度、共用幾何快取）
import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  OctahedronGeometry,
  RingGeometry,
  SphereGeometry
} from '../vendor/three.module.js';

let _unitGeos = null;

function getUnitGeos() {
  if (_unitGeos) return _unitGeos;

  const cylH = (rt, rb, h, seg = 8) => new CylinderGeometry(rt, rb, h, seg);
  const barrel = new CylinderGeometry(0.055, 0.068, 0.82, 6);
  barrel.rotateZ(Math.PI / 2);
  const dualBarrel = new CylinderGeometry(0.042, 0.048, 0.56, 6);
  dualBarrel.rotateZ(Math.PI / 2);
  const boiler = new CylinderGeometry(0.21, 0.22, 0.74, 10);
  boiler.rotateZ(Math.PI / 2);
  const wheel = new CylinderGeometry(0.13, 0.13, 0.72, 8);
  wheel.rotateX(Math.PI / 2);
  const fuselage = new CylinderGeometry(0.18, 0.13, 1.38, 10);
  fuselage.rotateZ(Math.PI / 2);
  const bow = new ConeGeometry(0.29, 0.62, 4);
  bow.rotateZ(-Math.PI / 2);
  bow.rotateY(Math.PI / 4);
  const rotorRing = new RingGeometry(0.16, 0.25, 16);
  rotorRing.rotateX(-Math.PI / 2);
  const arcPod = new OctahedronGeometry(0.16, 0);
  const mortar = new CylinderGeometry(0.08, 0.12, 0.44, 7);
  mortar.rotateZ(-0.58);

  _unitGeos = {
    hexPlinth: cylH(0.62, 0.74, 0.20, 6),
    octPlinth: cylH(0.64, 0.76, 0.22, 8),
    airPad: cylH(0.46, 0.56, 0.12, 6),
    flagPole: cylH(0.032, 0.04, 1.38, 6),
    flagFinial: new OctahedronGeometry(0.085, 0),
    flagCloth: new BoxGeometry(0.62, 0.36, 0.04),
    flagTail: new BoxGeometry(0.22, 0.18, 0.035),
    soldierBody: cylH(0.085, 0.105, 0.36, 7),
    soldierHead: new SphereGeometry(0.082, 7, 6),
    soldierHelm: new SphereGeometry(0.095, 7, 5, 0, Math.PI * 2, 0, Math.PI * 0.55),
    shield: new BoxGeometry(0.28, 0.38, 0.055),
    gunWheel: new CylinderGeometry(0.11, 0.11, 0.05, 8),
    smallBarrel: new CylinderGeometry(0.036, 0.042, 0.46, 6),
    // 裝甲列車
    railBed: new BoxGeometry(1.56, 0.07, 0.76),
    railBar: new BoxGeometry(1.56, 0.05, 0.055),
    locoHull: new BoxGeometry(1.26, 0.28, 0.62),
    cowcatcher: new ConeGeometry(0.32, 0.28, 4),
    cab: new BoxGeometry(0.44, 0.42, 0.58),
    stack: cylH(0.075, 0.06, 0.32, 8),
    turret: cylH(0.26, 0.32, 0.26, 8),
    muzzle: cylH(0.085, 0.085, 0.12, 6),
    boiler,
    wheel,
    barrel,
    // 坦克 / 盧卡斯裝甲團
    tankHull: new BoxGeometry(1.16, 0.28, 0.64),
    tankTrack: new BoxGeometry(1.24, 0.24, 0.16),
    tankGlacis: new BoxGeometry(0.34, 0.22, 0.62),
    cupola: cylH(0.11, 0.13, 0.11, 8),
    // 空運魔導旅
    fuselage,
    noseCap: new SphereGeometry(0.18, 9, 8),
    wingMain: new BoxGeometry(0.42, 0.065, 1.66),
    wingTail: new BoxGeometry(0.22, 0.05, 0.76),
    fin: new BoxGeometry(0.24, 0.30, 0.05),
    nacelle: cylH(0.08, 0.08, 0.40, 7),
    rotorRing,
    arcPod,
    // 遠洋鐵甲艦
    shipHull: new BoxGeometry(1.42, 0.26, 0.52),
    shipDeck: new BoxGeometry(1.26, 0.08, 0.42),
    shipBridge1: new BoxGeometry(0.46, 0.26, 0.34),
    shipBridge2: new BoxGeometry(0.28, 0.20, 0.24),
    shipFunnel: cylH(0.075, 0.088, 0.34, 8),
    shipMast: cylH(0.028, 0.042, 0.56, 6),
    shipYard: new BoxGeometry(0.04, 0.035, 0.38),
    shipTurret: cylH(0.15, 0.19, 0.15, 7),
    bow,
    dualBarrel,
    // 工兵
    archBeam: new BoxGeometry(1.18, 0.11, 0.14),
    strut: new BoxGeometry(0.10, 0.46, 0.10),
    mortar
  };
  _unitGeos.gunWheel.rotateX(Math.PI / 2);
  _unitGeos.smallBarrel.rotateZ(Math.PI / 2);
  _unitGeos.cowcatcher.rotateZ(-Math.PI / 2);
  _unitGeos.cowcatcher.rotateY(Math.PI / 4);
  _unitGeos.muzzle.rotateZ(Math.PI / 2);
  _unitGeos.nacelle.rotateZ(Math.PI / 2);

  return _unitGeos;
}

function addSoldier(parent, g, x, z, bodyMat, trimMat, darkMat, scale = 1) {
  const s = new Group();
  s.position.set(x, 0.20, z);
  s.scale.setScalar(scale);
  const body = new Mesh(g.soldierBody, bodyMat);
  body.position.y = 0.18;
  body.castShadow = true;
  s.add(body);
  const head = new Mesh(g.soldierHead, trimMat);
  head.position.y = 0.42;
  s.add(head);
  const helm = new Mesh(g.soldierHelm, darkMat);
  helm.position.y = 0.44;
  s.add(helm);
  parent.add(s);
}

function buildFlagBanner(parent, g, x, z, bodyMat, trimMat, darkMat) {
  const pole = new Mesh(g.flagPole, darkMat);
  pole.position.set(x, 0.78, z);
  pole.castShadow = true;
  parent.add(pole);

  const finial = new Mesh(g.flagFinial, trimMat);
  finial.position.set(x, 1.50, z);
  parent.add(finial);

  const clothPivot = new Group();
  clothPivot.position.set(x, 1.24, z);
  clothPivot.userData.animKind = 'banner';
  const cloth = new Mesh(g.flagCloth, bodyMat);
  cloth.position.x = 0.31;
  cloth.castShadow = true;
  clothPivot.add(cloth);
  const tail = new Mesh(g.flagTail, trimMat);
  tail.position.set(0.60, 0.0, 0);
  clothPivot.add(tail);
  parent.add(clothPivot);
}

function buildAirborneCraft(visual, g, bodyMat, trimMat, darkMat) {
  const pad = new Mesh(g.airPad, darkMat);
  pad.position.y = 0.06;
  visual.add(pad);

  const craft = new Group();
  craft.position.y = 1.06;
  craft.userData.animKind = 'airborne';

  const body = new Mesh(g.fuselage, bodyMat);
  body.castShadow = true;
  craft.add(body);

  const nose = new Mesh(g.noseCap, trimMat);
  nose.position.x = 0.68;
  craft.add(nose);

  const wing = new Mesh(g.wingMain, trimMat);
  wing.position.set(0.06, 0.04, 0);
  wing.castShadow = true;
  craft.add(wing);

  const tailW = new Mesh(g.wingTail, darkMat);
  tailW.position.set(-0.58, 0.08, 0);
  craft.add(tailW);

  const fin = new Mesh(g.fin, bodyMat);
  fin.position.set(-0.56, 0.24, 0);
  craft.add(fin);

  for (const sz of [-0.52, 0.52]) {
    const nac = new Mesh(g.nacelle, darkMat);
    nac.position.set(0.08, -0.04, sz);
    craft.add(nac);
    const crystal = new Mesh(g.arcPod, bodyMat);
    crystal.position.set(0.06, 0.08, sz * 1.62);
    crystal.scale.set(0.75, 0.75, 1.1);
    craft.add(crystal);
  }

  const ringL = new Mesh(g.rotorRing, trimMat);
  ringL.position.set(0.08, -0.14, -0.52);
  ringL.userData.animKind = 'rotor';
  craft.add(ringL);

  const ringR = new Mesh(g.rotorRing, trimMat);
  ringR.position.set(0.08, -0.14, 0.52);
  ringR.userData.animKind = 'rotor';
  craft.add(ringR);

  visual.add(craft);
}

export function buildWargameUnitVisual(type, mats) {
  const { bodyMat, trimMat, darkMat } = mats;
  const g = getUnitGeos();
  const visual = new Group();

  if (type === 'train') {
    const bed = new Mesh(g.railBed, darkMat);
    bed.position.y = 0.04;
    bed.receiveShadow = true;
    visual.add(bed);
    for (const rz of [-0.26, 0.26]) {
      const rail = new Mesh(g.railBar, trimMat);
      rail.position.set(0, 0.09, rz);
      visual.add(rail);
    }
    const hull = new Mesh(g.locoHull, bodyMat);
    hull.position.set(0, 0.28, 0);
    hull.castShadow = true;
    visual.add(hull);

    const catcher = new Mesh(g.cowcatcher, darkMat);
    catcher.position.set(0.72, 0.21, 0);
    visual.add(catcher);

    for (const wx of [-0.42, 0.0, 0.42]) {
      const wh = new Mesh(g.wheel, darkMat);
      wh.position.set(wx, 0.16, 0);
      visual.add(wh);
    }

    const boiler = new Mesh(g.boiler, darkMat);
    boiler.position.set(0.24, 0.52, 0);
    boiler.castShadow = true;
    visual.add(boiler);

    const stack = new Mesh(g.stack, trimMat);
    stack.position.set(0.46, 0.78, 0);
    visual.add(stack);

    const cab = new Mesh(g.cab, bodyMat);
    cab.position.set(-0.34, 0.62, 0);
    cab.castShadow = true;
    visual.add(cab);

    const turret = new Mesh(g.turret, trimMat);
    turret.position.set(-0.34, 0.94, 0);
    turret.castShadow = true;
    visual.add(turret);

    const barrel = new Mesh(g.barrel, darkMat);
    barrel.position.set(0.10, 0.96, 0);
    visual.add(barrel);

    const muzzle = new Mesh(g.muzzle, trimMat);
    muzzle.position.set(0.48, 0.96, 0);
    visual.add(muzzle);
  } else if (type === 'airborne') {
    buildAirborneCraft(visual, g, bodyMat, trimMat, darkMat);
  } else if (type === 'fleet') {
    const ship = new Group();
    ship.userData.animKind = 'fleet';

    const hull = new Mesh(g.shipHull, bodyMat);
    hull.position.set(0, 0.18, 0);
    hull.castShadow = true;
    ship.add(hull);

    const deck = new Mesh(g.shipDeck, darkMat);
    deck.position.set(-0.04, 0.34, 0);
    ship.add(deck);

    const bow = new Mesh(g.bow, bodyMat);
    bow.position.set(0.92, 0.18, 0);
    ship.add(bow);

    const br1 = new Mesh(g.shipBridge1, trimMat);
    br1.position.set(-0.08, 0.50, 0);
    br1.castShadow = true;
    ship.add(br1);

    const br2 = new Mesh(g.shipBridge2, bodyMat);
    br2.position.set(-0.04, 0.72, 0);
    ship.add(br2);

    for (const fx of [-0.28, -0.46]) {
      const fun = new Mesh(g.shipFunnel, darkMat);
      fun.position.set(fx, 0.62, 0);
      fun.rotation.z = 0.14;
      ship.add(fun);
    }

    const mast = new Mesh(g.shipMast, darkMat);
    mast.position.set(0.06, 1.02, 0);
    ship.add(mast);
    const yard = new Mesh(g.shipYard, trimMat);
    yard.position.set(0.06, 1.14, 0);
    ship.add(yard);

    // 前後雙聯裝主砲塔
    for (const [tx, dir] of [[0.46, 1], [-0.56, -1]]) {
      const tur = new Mesh(g.shipTurret, trimMat);
      tur.position.set(tx, 0.44, 0);
      ship.add(tur);
      for (const bz of [-0.055, 0.055]) {
        const bar = new Mesh(g.dualBarrel, darkMat);
        bar.position.set(tx + dir * 0.28, 0.46, bz);
        ship.add(bar);
      }
    }

    visual.add(ship);
  } else {
    // 步兵師團：六角鋼座 + 3 名微縮士兵 + 野戰小砲 + 飄揚軍旗
    const base = new Mesh(g.hexPlinth, darkMat);
    base.position.y = 0.10;
    base.castShadow = true;
    base.receiveShadow = true;
    visual.add(base);

    addSoldier(visual, g, 0.28, -0.20, bodyMat, trimMat, darkMat, 1.0);
    addSoldier(visual, g, 0.28, 0.20, bodyMat, trimMat, darkMat, 0.96);
    addSoldier(visual, g, -0.28, 0.24, bodyMat, trimMat, darkMat, 0.92);

    // 野戰小砲
    const gun = new Mesh(g.smallBarrel, trimMat);
    gun.position.set(0.18, 0.30, 0);
    visual.add(gun);
    for (const wz of [-0.14, 0.14]) {
      const w = new Mesh(g.gunWheel, darkMat);
      w.position.set(0.08, 0.26, wz);
      visual.add(w);
    }

    buildFlagBanner(visual, g, -0.24, -0.18, bodyMat, trimMat, darkMat);
  }

  return visual;
}

export function buildDirectorUnitVisual(modelType, mats) {
  const { bodyMat, darkMat } = mats;
  const trimMat = mats.trimMat || bodyMat;
  const g = getUnitGeos();
  const visual = new Group();

  if (modelType === 'armor') {
    const hull = new Mesh(g.tankHull, bodyMat);
    hull.position.set(0, 0.24, 0);
    hull.castShadow = true;
    visual.add(hull);

    const glacis = new Mesh(g.tankGlacis, bodyMat);
    glacis.position.set(0.50, 0.22, 0);
    glacis.rotation.z = -0.52;
    visual.add(glacis);

    for (const tz of [-0.36, 0.36]) {
      const tr = new Mesh(g.tankTrack, darkMat);
      tr.position.set(0, 0.14, tz);
      tr.castShadow = true;
      visual.add(tr);
    }

    const turret = new Mesh(g.turret, darkMat);
    turret.position.set(-0.06, 0.50, 0);
    turret.castShadow = true;
    visual.add(turret);

    const cup = new Mesh(g.cupola, trimMat);
    cup.position.set(-0.16, 0.66, 0.08);
    visual.add(cup);

    const barrel = new Mesh(g.barrel, bodyMat);
    barrel.position.set(0.42, 0.52, 0);
    visual.add(barrel);

    const muzzle = new Mesh(g.muzzle, darkMat);
    muzzle.position.set(0.80, 0.52, 0);
    visual.add(muzzle);
  } else if (modelType === 'engineer') {
    const base = new Mesh(g.octPlinth, darkMat);
    base.position.y = 0.11;
    base.castShadow = true;
    visual.add(base);

    // 鋼骨拱橋桁架
    const beam = new Mesh(g.archBeam, trimMat);
    beam.position.set(0, 0.62, -0.18);
    beam.castShadow = true;
    visual.add(beam);
    for (const sx of [-0.42, 0.42]) {
      const st = new Mesh(g.strut, bodyMat);
      st.position.set(sx, 0.38, -0.18);
      st.rotation.z = sx < 0 ? -0.18 : 0.18;
      visual.add(st);
    }

    // 攻堅迫擊砲
    const mort = new Mesh(g.mortar, trimMat);
    mort.position.set(0.18, 0.38, 0.22);
    visual.add(mort);

    // 雙交叉工兵盾
    for (const [sx, rot] of [[-0.28, -0.35], [0.36, 0.35]]) {
      const sh = new Mesh(g.shield, bodyMat);
      sh.position.set(sx, 0.36, 0.24);
      sh.rotation.y = rot;
      visual.add(sh);
    }
  } else if (modelType === 'airborne') {
    buildAirborneCraft(visual, g, bodyMat, trimMat, darkMat);
  } else {
    // 常規主力集團軍：六角基座 + 雙前衛盾兵 + 榴彈砲 + 軍團戰旗
    const base = new Mesh(g.hexPlinth, darkMat);
    base.position.y = 0.10;
    base.castShadow = true;
    visual.add(base);

    addSoldier(visual, g, 0.28, -0.22, bodyMat, trimMat, darkMat, 1.0);
    addSoldier(visual, g, 0.28, 0.22, bodyMat, trimMat, darkMat, 1.0);

    const gun = new Mesh(g.smallBarrel, trimMat);
    gun.position.set(0.08, 0.30, 0.0);
    visual.add(gun);

    buildFlagBanner(visual, g, -0.22, -0.12, bodyMat, trimMat, darkMat);
  }

  return visual;
}
