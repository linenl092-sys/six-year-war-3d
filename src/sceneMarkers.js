// 史實前線光帶、特殊區域環、次級交鋒、城市與主要戰役標記建構模組（自 scene.js 抽出，零行為變更）
import {
  AdditiveBlending,
  CylinderGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  OctahedronGeometry,
  PlaneGeometry,
  RingGeometry,
  SphereGeometry
} from '../vendor/three.module.js';
import { CITIES_DATA, OCCUPATION_RULES } from '../data/mapGeo.js';
import { MAP_SCALE, svgToWorld } from './geo.js';
import {
  PHASE_META,
  PARSED_MINOR_BATTLES,
  PARSED_BATTLES,
  CITY_PLATE_INDEX,
  FRONTLINE_SAMPLE_COUNT
} from './state.js';
import {
  NATION_COLOR_CACHE,
  FALLBACK_CITY_COLOR,
  PHASE_COLOR_CACHE,
  createRibbonGeometry,
  createBeamMaterial
} from './sceneMaterials.js';

export function buildFrontlines(frontlineGroup) {
  // 雙層貼地扁平光帶（核心高對比光帶＋外暈光帶），強化斜視角辨識度且零每幀重建
  const makeRibbon = (id, sampleCount = 48) => {
    const coreGeo = createRibbonGeometry(sampleCount);
    const coreMat = new MeshBasicMaterial({
      color: PHASE_META.blue.hex,
      transparent: true,
      opacity: 0,
      side: DoubleSide,
      depthWrite: false
    });
    const coreMesh = new Mesh(coreGeo, coreMat);
    coreMesh.renderOrder = 6;
    frontlineGroup.add(coreMesh);

    const glowGeo = createRibbonGeometry(sampleCount);
    const glowMat = new MeshBasicMaterial({
      color: PHASE_META.blue.hex,
      transparent: true,
      opacity: 0,
      side: DoubleSide,
      depthWrite: false,
      blending: AdditiveBlending
    });
    const glowMesh = new Mesh(glowGeo, glowMat);
    glowMesh.renderOrder = 5;
    frontlineGroup.add(glowMesh);

    return { id, coreMesh, coreGeo, coreMat, glowMesh, glowGeo, glowMat, sampleCount };
  };

  const frontlineItems = [
    makeRibbon('east', FRONTLINE_SAMPLE_COUNT),
    makeRibbon('west', FRONTLINE_SAMPLE_COUNT)
  ];

  // 特殊事件區域脈動環（貼近板塊頂面 y = 1.47）
  const makeRing = (id, svgCoords, radiusSvg, colorHex, checkFn) => {
    const w = svgToWorld(svgCoords.x, svgCoords.y);
    const r = radiusSvg * MAP_SCALE;
    const geo = new RingGeometry(r * 0.78, r, 40);
    geo.rotateX(-Math.PI / 2);
    const mat = new MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: DoubleSide,
      blending: AdditiveBlending
    });
    const mesh = new Mesh(geo, mat);
    mesh.position.set(w.x, 1.47, w.z);
    mesh.renderOrder = 5;
    frontlineGroup.add(mesh);
    return { id, mesh, mat, baseRadius: r, checkFn, active: false };
  };

  const specialRings = [
    makeRing(
      'sofiavia-siege',
      OCCUPATION_RULES.sofiaviaSiege.coords,
      24,
      0xf97316,
      (t) =>
        (t >= 26 && t <= 31.5) || (t >= 39 && t < 49)
    ),
    makeRing(
      'sewan-salient',
      OCCUPATION_RULES.sewanSalient.center,
      OCCUPATION_RULES.sewanSalient.maxRadius,
      0xeab308,
      (t) => t >= 52 && t <= 58
    ),
    ...OCCUPATION_RULES.raidPockets.map((rp) =>
      makeRing(
        `raid-${rp.id}`,
        rp.coords,
        rp.maxRadius,
        0xf59e0b,
        (t) => t >= rp.startMonth && t < rp.endMonth
      )
    )
  ];

  return { frontlineItems, specialRings };
}

export function buildMinorBattleMarkers(minorBattlesGroup) {
  const minorBattleMarkers = [];
  const sparkGeo = new OctahedronGeometry(0.26, 0);
  const ringGeo = new RingGeometry(0.36, 0.50, 20);
  ringGeo.rotateX(-Math.PI / 2);
  const crossHGeo = new PlaneGeometry(1.12, 0.09);
  crossHGeo.rotateX(-Math.PI / 2);
  const crossVGeo = new PlaneGeometry(0.09, 1.12);
  crossVGeo.rotateX(-Math.PI / 2);

  const activeHitGeo = new CylinderGeometry(0.85, 0.85, 0.9, 10);
  activeHitGeo.translate(0, 0.45, 0);
  const recentHitGeo = new CylinderGeometry(0.65, 0.65, 0.32, 10);
  recentHitGeo.translate(0, 0.16, 0);
  const hitMat = new MeshBasicMaterial({ visible: false });

  for (const mb of PARSED_MINOR_BATTLES) {
    const w = svgToWorld(mb.coords.x, mb.coords.y);
    const phaseColor = PHASE_COLOR_CACHE.get(mb.phase) || PHASE_COLOR_CACHE.get('blue');
    const group = new Group();
    group.position.set(w.x, mb.isNaval ? 0.14 : 1.02, w.z);
    group.visible = false;

    const sparkMat = new MeshBasicMaterial({
      color: phaseColor.clone(),
      transparent: true,
      opacity: 0.9,
      depthWrite: false
    });
    const spark = new Mesh(sparkGeo, sparkMat);
    spark.position.y = 0.34;
    spark.scale.set(1.0, 1.45, 1.0);
    spark.renderOrder = 7;
    group.add(spark);

    const crossGroup = new Group();
    const crossMat = new MeshBasicMaterial({
      color: phaseColor.clone(),
      transparent: true,
      opacity: 0.72,
      side: DoubleSide,
      depthWrite: false,
      blending: AdditiveBlending
    });
    const ring = new Mesh(ringGeo, crossMat);
    ring.position.y = 0.06;
    crossGroup.add(ring);
    const barH = new Mesh(crossHGeo, crossMat);
    barH.position.y = 0.065;
    crossGroup.add(barH);
    const barV = new Mesh(crossVGeo, crossMat);
    barV.position.y = 0.065;
    crossGroup.add(barV);
    group.add(crossGroup);

    const activeHitMesh = new Mesh(activeHitGeo, hitMat);
    const recentHitMesh = new Mesh(recentHitGeo, hitMat);
    group.add(activeHitMesh);
    group.add(recentHitMesh);

    const marker = {
      kind: 'minorBattle',
      minorBattle: mb,
      plateKey: mb.plateKey,
      isNaval: mb.isNaval,
      group,
      spark,
      sparkMat,
      crossGroup,
      crossMat,
      activeHitMesh,
      recentHitMesh,
      state: 'hidden' // 'hidden' | 'active' | 'recent'
    };
    activeHitMesh.userData = { hitType: 'minorBattle', ref: marker };
    recentHitMesh.userData = { hitType: 'minorBattle', ref: marker };

    minorBattlesGroup.add(group);
    minorBattleMarkers.push(marker);
  }

  return minorBattleMarkers;
}

export function buildCityMarkers(citiesGroup) {
  const cityMarkers = [];
  const capitalBaseGeo = new CylinderGeometry(0.62, 0.78, 0.24, 8);
  const capitalGemGeo = new OctahedronGeometry(0.46, 0);
  const capitalRingGeo = new RingGeometry(0.76, 1.0, 24);
  capitalRingGeo.rotateX(-Math.PI / 2);

  const majorPinGeo = new CylinderGeometry(0.32, 0.42, 0.46, 10);
  const majorCapGeo = new SphereGeometry(0.28, 12, 10);
  const hitGeo = new CylinderGeometry(1.15, 1.15, 1.6, 10);
  const hitMat = new MeshBasicMaterial({ visible: false });

  const baseMetalMat = new MeshStandardMaterial({
    color: 0x26344a,
    roughness: 0.32,
    metalness: 0.8
  });

  for (const city of CITIES_DATA) {
    const w = svgToWorld(city.coords.x, city.coords.y);
    const isCapital = city.type === 'capital';
    const group = new Group();
    group.position.set(w.x, 1.0, w.z);

    const ownerColor = NATION_COLOR_CACHE.get(city.baseOwner) || FALLBACK_CITY_COLOR;
    const coreMat = new MeshStandardMaterial({
      color: ownerColor.clone(),
      emissive: ownerColor.clone(),
      emissiveIntensity: isCapital ? 0.55 : 0.35,
      roughness: 0.28,
      metalness: 0.3
    });

    let ringMat = null;
    let gem = null;
    let ring = null;

    if (isCapital) {
      const pedestal = new Mesh(capitalBaseGeo, baseMetalMat);
      pedestal.position.y = 0.12;
      pedestal.castShadow = true;
      group.add(pedestal);

      gem = new Mesh(capitalGemGeo, coreMat);
      gem.position.y = 0.92;
      gem.scale.set(0.88, 1.35, 0.88);
      group.add(gem);

      ringMat = new MeshBasicMaterial({
        color: ownerColor.clone(),
        transparent: true,
        opacity: 0.58,
        side: DoubleSide,
        depthWrite: false
      });
      ring = new Mesh(capitalRingGeo, ringMat);
      ring.position.y = 0.06;
      group.add(ring);
    } else {
      const pin = new Mesh(majorPinGeo, baseMetalMat);
      pin.position.y = 0.23;
      group.add(pin);

      gem = new Mesh(majorCapGeo, coreMat);
      gem.position.y = 0.58;
      group.add(gem);
    }

    const hitMesh = new Mesh(hitGeo, hitMat);
    hitMesh.position.y = 0.8;

    const marker = {
      kind: 'city',
      city,
      group,
      gem,
      ring,
      ringMat,
      coreMat,
      plateKey: `${city.baseOwner}:${CITY_PLATE_INDEX[city.id] ?? 0}`,
      owner: city.baseOwner,
      lastEventMonth: -999,
      hitMesh,
      isCapital
    };
    hitMesh.userData = { hitType: 'city', ref: marker };
    group.add(hitMesh);

    citiesGroup.add(group);
    cityMarkers.push(marker);
  }

  return cityMarkers;
}

export function buildBattleMarkers(battlesGroup) {
  const battleMarkers = [];
  const beamGeo = new CylinderGeometry(0.45, 1.15, 11.5, 20, 1, true);
  beamGeo.translate(0, 5.75, 0);

  const pulseGeo = new RingGeometry(1.1, 1.48, 36);
  pulseGeo.rotateX(-Math.PI / 2);

  const ruinGeo = new RingGeometry(0.65, 0.92, 24);
  ruinGeo.rotateX(-Math.PI / 2);

  const coreGeo = new OctahedronGeometry(0.55, 0);
  // 活躍戰役使用高柱點擊盒；已結束戰役僅使用貼地扁平圓盤避免阻擋城市與國家點擊
  const activeHitGeo = new CylinderGeometry(2.0, 2.0, 9.5, 12);
  activeHitGeo.translate(0, 4.75, 0);
  const pastHitGeo = new CylinderGeometry(1.05, 1.05, 0.35, 12);
  pastHitGeo.translate(0, 0.18, 0);
  const hitMat = new MeshBasicMaterial({ visible: false });

  for (const battle of PARSED_BATTLES) {
    const w = svgToWorld(battle.mapCoords.x, battle.mapCoords.y);
    const phaseColor = PHASE_META[battle.phase]?.hex ?? 0xef4444;

    const group = new Group();
    group.position.set(w.x, battle.isNaval ? 0.22 : 1.05, w.z);

    const beamMat = createBeamMaterial(phaseColor);
    const beam = new Mesh(beamGeo, beamMat);
    beam.renderOrder = 8;
    group.add(beam);

    const ring1Mat = new MeshBasicMaterial({
      color: phaseColor,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: AdditiveBlending,
      side: DoubleSide
    });
    const ring1 = new Mesh(pulseGeo, ring1Mat);
    ring1.position.y = 0.08;
    group.add(ring1);

    const ring2Mat = ring1Mat.clone();
    const ring2 = new Mesh(pulseGeo, ring2Mat);
    ring2.position.y = 0.1;
    group.add(ring2);

    const coreMat = new MeshBasicMaterial({
      color: phaseColor,
      transparent: true,
      opacity: 0,
      blending: AdditiveBlending,
      depthWrite: false
    });
    const core = new Mesh(coreGeo, coreMat);
    core.position.y = 1.65;
    group.add(core);

    const ruinMat = new MeshBasicMaterial({
      color: phaseColor,
      transparent: true,
      opacity: 0,
      side: DoubleSide,
      depthWrite: false
    });
    const ruin = new Mesh(ruinGeo, ruinMat);
    ruin.position.y = 0.06;
    group.add(ruin);

    const activeHitMesh = new Mesh(activeHitGeo, hitMat);
    const pastHitMesh = new Mesh(pastHitGeo, hitMat);
    group.add(activeHitMesh);
    group.add(pastHitMesh);

    const marker = {
      kind: 'battle',
      battle,
      plateKey: battle.plateKey,
      isNaval: Boolean(battle.isNaval),
      group,
      beam,
      beamMat,
      ring1,
      ring1Mat,
      ring2,
      ring2Mat,
      core,
      coreMat,
      ruin,
      ruinMat,
      activeHitMesh,
      pastHitMesh,
      phaseColor,
      state: 'future' // 'future' | 'active' | 'past'
    };
    activeHitMesh.userData = { hitType: 'battle', ref: marker };
    pastHitMesh.userData = { hitType: 'battle', ref: marker };

    battlesGroup.add(group);
    battleMarkers.push(marker);
  }

  return battleMarkers;
}
