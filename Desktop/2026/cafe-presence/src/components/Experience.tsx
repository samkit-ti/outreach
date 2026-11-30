"use client";

import { Canvas } from "@react-three/fiber";
import { Suspense } from "react";
import Cafe from "./scene/Cafe";
import People from "./scene/People";
import CameraRig from "./scene/CameraRig";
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
    <main className="fixed inset-0 overflow-hidden bg-[#f3e6d3] text-[#3b2a1e]">
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ fov: 32, position: [13, 11, 15], near: 0.1, far: 120 }}
        onPointerMissed={() => select(null)}
      >
        <color attach="background" args={["#f3e6d3"]} />
        <Suspense fallback={null}>
          <Cafe />
          <People />
        </Suspense>
        <CameraRig />
      </Canvas>
      <Hud />
      <Toasts />
      <ProfileCard />
      <GoOnlineSheet />
    </main>
  );
}
