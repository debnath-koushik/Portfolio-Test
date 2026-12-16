"use client";

import { useEffect, useMemo, useState, type RefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, PerformanceMonitor } from "@react-three/drei";
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import type { OrbitControls as OrbitControlsImpl } from "three/examples/jsm/controls/OrbitControls.js";
import { sakuraConfig } from "@/src/config/sakura.config";
import SakuraTree, { useSakuraModel, type SakuraModel } from "./SakuraTree";
import TreeGrowthAnimation from "./TreeGrowthAnimation";
import SeasonController from "./SeasonController";
import SakuraLighting from "./SakuraLighting";
import FallingPetals from "./FallingPetals";
import AtmosphericParticles from "./AtmosphericParticles";
import SeasonalWind from "./SeasonalWind";
import { lerp, smoothstep } from "./procedural";
import {
  GROWTH_TOTAL,
  QUALITY,
  SakuraContext,
  createSakuraStore,
  useSakura,
  type QualitySettings,
  type SakuraApi,
  type SakuraStatus,
  type SakuraStore,
} from "./sakuraStore";

function detectQuality(): QualitySettings {
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const small = Math.min(window.innerWidth, window.innerHeight) < sakuraConfig.quality.lowTierMinViewport;
  const cores = navigator.hardwareConcurrency ?? 4;
  return QUALITY[coarse || small || cores <= sakuraConfig.quality.lowTierMaxCores ? "low" : "high"];
}

const CAM = sakuraConfig.camera;

/** Frames the tree at ~60% of the viewport height; a gentle push-in plays during growth. */
function CameraRig({ model }: { model: SakuraModel }) {
  const store = useSakura();
  const controls = useThree((s) => s.controls) as OrbitControlsImpl | null;
  const target = useMemo(() => new THREE.Vector3(), []);

  useFrame((state) => {
    if (!store.cameraAutomatic()) return;
    const cam = state.camera as THREE.PerspectiveCamera;
    const tanH = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2);
    const height = model.height + 0.25;
    const width = model.radius * 2.1;
    const fit = Math.max(height / (CAM.heightFill * 2 * tanH), width / (CAM.widthFill * 2 * tanH * cam.aspect));
    const dist = fit / CAM.zoom;
    const t = store.clock.growthT;
    const k = smoothstep(0, CAM.intro.seconds, t);
    const d = dist * lerp(CAM.intro.distanceFactor, 1, k);
    const az = lerp(CAM.intro.azimuth, 0, k);
    const el = lerp(CAM.intro.elevation, CAM.elevation, k);
    target.set(0, height * lerp(CAM.intro.targetHeight, CAM.targetHeight, smoothstep(0, 9, t)), 0);
    cam.position.set(
      target.x + Math.sin(az) * Math.cos(el) * d,
      target.y + Math.sin(el) * d,
      target.z + Math.cos(az) * Math.cos(el) * d,
    );
    cam.lookAt(target);
    if (controls) controls.target.copy(target);
  });
  return null;
}

/** UnrealBloom post-processing; takes over rendering (priority 1). */
function Effects() {
  const store = useSakura();
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  const dpr = useThree((s) => s.viewport.dpr);

  const fx = useMemo(() => {
    const composer = new EffectComposer(gl);
    const render = new RenderPass(scene, camera);
    const { radius, threshold, skeletonStrength } = sakuraConfig.lighting.bloom;
    const bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), skeletonStrength, radius, threshold);
    composer.addPass(render);
    composer.addPass(bloom);
    composer.addPass(new OutputPass());
    return { composer, bloom };
  }, [gl, scene, camera]);

  useEffect(() => {
    fx.composer.setPixelRatio(dpr);
    fx.composer.setSize(size.width, size.height);
  }, [fx, size, dpr]);

  useEffect(
    () => () => {
      fx.bloom.dispose();
      fx.composer.dispose();
    },
    [fx],
  );

  useFrame((_, delta) => renderFrame(store, fx, size.height * dpr, delta), 1);

  return null;
}

function renderFrame(
  store: SakuraStore,
  fx: { composer: EffectComposer; bloom: UnrealBloomPass },
  viewportPixels: number,
  delta: number,
) {
  store.setViewportPixels(viewportPixels);
  fx.bloom.strength = store.light.bloom;
  fx.composer.render(delta);
  if (!store.status.ready) store.emit({ ready: true });
}

function Experience({ progressRef }: { progressRef: RefObject<number> }) {
  const store = useSakura();
  const { quality } = store;
  const model = useSakuraModel(quality);
  const motionScale = store.reducedMotion ? sakuraConfig.quality.reducedMotionScale : 1;
  const petals = Math.round(quality.petals * motionScale);
  const wind = Math.round(quality.wind * motionScale);

  useFrame(() => {
    progressRef.current = Math.min(1, store.clock.growthT / GROWTH_TOTAL);
  });

  return (
    <>
      <TreeGrowthAnimation />
      <SeasonController />
      <SakuraLighting crownY={model.crownY} shadows={quality.shadows} />
      <AtmosphericParticles dust={quality.dust} snow={quality.snow} />
      <SakuraTree model={model} />
      <FallingPetals blossoms={model.blossoms} count={petals} />
      <SeasonalWind count={wind} />
      <CameraRig model={model} />
      <OrbitControls
        makeDefault
        enablePan={false}
        enableDamping
        dampingFactor={0.08}
        minDistance={CAM.minDistance}
        maxDistance={CAM.maxDistance}
        minPolarAngle={0.35}
        maxPolarAngle={Math.PI * 0.53}
        onStart={() => store.takeManualCamera()}
      />
      <Effects />
    </>
  );
}

export interface SakuraSceneProps {
  onStatus: (status: SakuraStatus) => void;
  apiRef: RefObject<SakuraApi | null>;
  progressRef: RefObject<number>;
}

export default function SakuraScene({ onStatus, apiRef, progressRef }: SakuraSceneProps) {
  const [store] = useState(() =>
    createSakuraStore(detectQuality(), window.matchMedia("(prefers-reduced-motion: reduce)").matches),
  );
  const [dpr, setDpr] = useState(store.quality.maxDpr);

  useEffect(() => {
    store.setStatusListener(onStatus);
    return () => store.setStatusListener(null);
  }, [store, onStatus]);

  useEffect(() => {
    apiRef.current = {
      restart: () => store.restart(),
      setSeason: (index) => store.requestSeason(index),
      togglePause: () => store.togglePause(),
      toggleRotation: () => store.toggleRotation(),
    };
    return () => {
      apiRef.current = null;
    };
  }, [store, apiRef]);

  return (
    <Canvas
      dpr={[1, dpr]}
      shadows={store.quality.shadows ? { type: THREE.PCFShadowMap } : false}
      camera={{ fov: CAM.fov, near: 0.05, far: 200, position: [0, 3, 14] }}
      gl={{ antialias: true, powerPreference: "high-performance", alpha: false }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = sakuraConfig.lighting.exposure;
        gl.setClearColor("#05040b");
      }}
      style={{ position: "absolute", inset: 0, touchAction: "none" }}
    >
      <PerformanceMonitor onDecline={() => setDpr((d) => Math.max(1, d - 0.25))} />
      <SakuraContext.Provider value={store}>
        <Experience progressRef={progressRef} />
      </SakuraContext.Provider>
    </Canvas>
  );
}
