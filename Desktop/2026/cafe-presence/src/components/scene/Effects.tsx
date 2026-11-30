"use client";

import { useSyncExternalStore } from "react";
import { Bloom, EffectComposer, N8AO, SMAA, ToneMapping, Vignette } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import { HalfFloatType } from "three";

/**
 * Post-processing for the cafe interior.
 * Desktop: full-res N8AO + bloom + SMAA + vignette + ACES tone mapping.
 * Touch / low-budget devices: half-res "performance" AO, no SMAA.
 * The composer disables the renderer's own tone mapping, so ACES is applied
 * here as the last effect.
 */

const QUERY = "(pointer: coarse)";

function subscribe(cb: () => void) {
  if (typeof window === "undefined" || !window.matchMedia) return () => {};
  const mq = window.matchMedia(QUERY);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

function isLite() {
  if (typeof window === "undefined" || !window.matchMedia) return false;
  const coarse = window.matchMedia(QUERY).matches;
  const cores = typeof navigator !== "undefined" ? navigator.hardwareConcurrency || 8 : 8;
  return coarse || cores <= 4;
}

export default function Effects() {
  const lite = useSyncExternalStore(subscribe, isLite, () => false);

  if (lite) {
    return (
      <EffectComposer multisampling={0} frameBufferType={HalfFloatType}>
        <N8AO halfRes quality="performance" aoRadius={0.6} distanceFalloff={1} intensity={3.5} />
        <Bloom mipmapBlur intensity={0.35} luminanceThreshold={1.05} luminanceSmoothing={0.2} levels={5} />
        <Vignette offset={0.3} darkness={0.42} />
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
      </EffectComposer>
    );
  }

  return (
    <EffectComposer multisampling={0} frameBufferType={HalfFloatType}>
      <N8AO quality="medium" aoRadius={0.6} distanceFalloff={1} intensity={5} depthAwareUpsampling />
      <Bloom mipmapBlur intensity={0.45} luminanceThreshold={1.05} luminanceSmoothing={0.25} levels={7} />
      <Vignette offset={0.28} darkness={0.48} />
      <SMAA />
      <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
    </EffectComposer>
  );
}
