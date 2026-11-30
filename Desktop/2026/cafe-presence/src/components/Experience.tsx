"use client";

import { Canvas } from "@react-three/fiber";
import { Suspense } from "react";
import Cafe from "./scene/Cafe";
import People from "./scene/People";
import CameraRig from "./scene/CameraRig";
import Effects from "./scene/Effects";
import Hud from "./ui/Hud";
import ProfileCard from "./ui/ProfileCard";
import GoOnlineSheet from "./ui/GoOnlineSheet";
import Toasts from "./ui/Toasts";
import { useSimulation } from "@/lib/simulation";
import { useStore } from "@/lib/store";

export default function Experience() {
  useSimulation();
  const select = useStore((s) => s.select);

  return (
    <main className="fixed inset-0 overflow-hidden bg-[#15110e] text-[#3b2a1e]">
      <Canvas
        shadows
        dpr={[1, 1.75]}
        camera={{ fov: 62, position: [1.5, 1.6, 4.3], near: 0.05, far: 80 }}
        onPointerMissed={() => select(null)}
      >
        <color attach="background" args={["#15110e"]} />
        <Suspense fallback={null}>
          <Cafe />
          <People />
        </Suspense>
        <CameraRig />
        <Effects />
      </Canvas>
      <Hud />
      <Toasts />
      <ProfileCard />
      <GoOnlineSheet />
    </main>
  );
}
