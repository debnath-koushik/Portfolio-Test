"use client";

import { useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { lerp } from "./procedural";
import { useSakura } from "./sakuraStore";

interface Props {
  crownY: number;
  shadows: boolean;
}

/**
 * World-fixed lights (the tree rotates beneath them): warm key for bark readability,
 * pink rim + canopy fill for the blossoms, soft hemisphere ambient. Colours follow the season.
 */
export default function SakuraLighting({ crownY, shadows }: Props) {
  const store = useSakura();
  const hemi = useRef<THREE.HemisphereLight>(null);
  const key = useRef<THREE.DirectionalLight>(null);
  const rim = useRef<THREE.DirectionalLight>(null);
  const canopy = useRef<THREE.PointLight>(null);
  const warm = useRef<THREE.PointLight>(null);
  const fog = useRef<THREE.Fog>(null);

  useFrame(() => {
    const L = store.light;
    const env = L.envFactor;
    if (hemi.current) {
      hemi.current.color.copy(L.hemiSky);
      hemi.current.groundColor.copy(L.hemiGround);
      hemi.current.intensity = L.hemi * lerp(0.12, 1, env);
    }
    if (key.current) {
      key.current.color.copy(L.key);
      key.current.intensity = L.keyIntensity * env;
    }
    if (rim.current) {
      rim.current.color.copy(L.rim);
      rim.current.intensity = L.rimIntensity * env;
    }
    if (canopy.current) {
      canopy.current.color.copy(L.canopy);
      canopy.current.intensity = L.canopyIntensity * env;
    }
    if (warm.current) {
      warm.current.color.copy(L.warm);
      warm.current.intensity = 3 * env;
    }
    if (fog.current) fog.current.color.copy(L.fog);
  });

  return (
    <>
      <fog ref={fog} attach="fog" args={["#07050d", 16, 42]} />
      <hemisphereLight ref={hemi} args={["#ffe6f0", "#1a1210", 0]} />
      <directionalLight
        ref={key}
        position={[5, 9, 6]}
        intensity={0}
        castShadow={shadows}
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.02}
        shadow-camera-left={-6}
        shadow-camera-right={6}
        shadow-camera-top={8}
        shadow-camera-bottom={-4}
        shadow-camera-near={1}
        shadow-camera-far={30}
      />
      <directionalLight ref={rim} position={[-6, 5, -8]} intensity={0} />
      <pointLight ref={canopy} position={[0.4, crownY + 0.8, 0.6]} intensity={0} distance={7} decay={1.6} />
      <pointLight ref={warm} position={[1.6, 0.9, 2.4]} intensity={0} distance={6} decay={1.8} />
    </>
  );
}
