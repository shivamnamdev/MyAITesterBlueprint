import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import {
  CSS2DObject,
  CSS2DRenderer,
} from "three/examples/jsm/renderers/CSS2DRenderer.js";
import { RotateCcw, Box, Layers, Maximize2 } from "lucide-react";
import type { TraceStep } from "../types/trace";

interface Execution3DSceneProps {
  currentStep: TraceStep | null;
}

type CameraPreset = "overview" | "stack" | "heap";

function makeLabel(html: string, className: string): CSS2DObject {
  const div = document.createElement("div");
  div.className = className;
  div.innerHTML = html;
  return new CSS2DObject(div);
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function disposeGroup(group: THREE.Group) {
  group.traverse((obj) => {
    if (obj instanceof CSS2DObject) {
      obj.element.remove();
    }
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Line) {
      obj.geometry?.dispose();
      if (Array.isArray(obj.material)) {
        obj.material.forEach((m) => m.dispose());
      } else {
        obj.material?.dispose();
      }
    }
  });
  while (group.children.length > 0) {
    group.remove(group.children[0]);
  }
}

export function Execution3DScene({ currentStep }: Execution3DSceneProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneGroupRef = useRef<THREE.Group | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const animatedObjectsRef = useRef<THREE.Object3D[]>([]);
  const pulseRingRef = useRef<THREE.Mesh | null>(null);
  const [preset, setPreset] = useState<CameraPreset>("overview");

  const applyCameraPreset = (target: CameraPreset) => {
    setPreset(target);
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;

    if (target === "overview") {
      cam.position.set(0, 5.2, 13.5);
      ctrl.target.set(0, 1.8, 0);
    } else if (target === "stack") {
      cam.position.set(-4.2, 4.5, 9.5);
      ctrl.target.set(-4.2, 2.0, 0);
    } else {
      cam.position.set(4.5, 4.5, 9.5);
      ctrl.target.set(4.2, 1.8, 0);
    }
    ctrl.update();
  };

  // Initialize Three.js WebGL + CSS2DRenderer once
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const width = container.clientWidth || 640;
    const height = container.clientHeight || 420;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x030303);
    scene.fog = new THREE.FogExp2(0x030303, 0.024);

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    camera.position.set(0, 5.2, 13.5);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.appendChild(renderer.domElement);

    const labelRenderer = new CSS2DRenderer();
    labelRenderer.setSize(width, height);
    labelRenderer.domElement.style.position = "absolute";
    labelRenderer.domElement.style.top = "0";
    labelRenderer.domElement.style.left = "0";
    labelRenderer.domElement.style.pointerEvents = "none";
    container.appendChild(labelRenderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.target.set(0, 1.8, 0);
    controls.minDistance = 4;
    controls.maxDistance = 28;
    controls.maxPolarAngle = Math.PI / 2 + 0.15;
    controlsRef.current = controls;

    // Lights (warm amber + cool rim fill matching shivamnamdev.com)
    const ambient = new THREE.AmbientLight(0xffffff, 0.75);
    scene.add(ambient);

    const keyLight = new THREE.DirectionalLight(0xfbbf24, 1.6);
    keyLight.position.set(6, 12, 8);
    scene.add(keyLight);

    const fillLight = new THREE.DirectionalLight(0x60a5fa, 0.7);
    fillLight.position.set(-8, 6, -6);
    scene.add(fillLight);

    // 3D Grid Floor
    const grid = new THREE.GridHelper(28, 28, 0x78350f, 0x1c1917);
    grid.position.y = -0.6;
    scene.add(grid);

    // Zone Pedestal Markers (Stack vs Heap)
    const zoneGroup = new THREE.Group();
    const stackLabel = makeLabel(
      `<div class="px-2.5 py-1 rounded-full bg-black/80 border border-amber-500/40 text-amber-300 font-mono text-[10px] tracking-wider uppercase shadow">Call Stack Tower</div>`,
      "pointer-events-none"
    );
    stackLabel.position.set(-4.2, -0.5, 2.2);
    zoneGroup.add(stackLabel);

    const heapLabel = makeLabel(
      `<div class="px-2.5 py-1 rounded-full bg-black/80 border border-blue-500/40 text-blue-300 font-mono text-[10px] tracking-wider uppercase shadow">Heap Memory Arena</div>`,
      "pointer-events-none"
    );
    heapLabel.position.set(4.2, -0.5, 2.2);
    zoneGroup.add(heapLabel);
    scene.add(zoneGroup);

    const dynamicGroup = new THREE.Group();
    scene.add(dynamicGroup);
    sceneGroupRef.current = dynamicGroup;

    // ResizeObserver for split-pane responsiveness
    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        const w = Math.max(100, entry.contentRect.width);
        const h = Math.max(100, entry.contentRect.height);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        labelRenderer.setSize(w, h);
      }
    });
    resizeObserver.observe(container);

    let rafId = 0;
    const clock = new THREE.Clock();
    const animate = () => {
      rafId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();

      for (const obj of animatedObjectsRef.current) {
        obj.rotation.y = t * 0.8;
        obj.position.y += Math.sin(t * 2.2) * 0.0012;
      }

      if (pulseRingRef.current) {
        const s = 1 + 0.08 * Math.sin(t * 4);
        pulseRingRef.current.scale.set(s, s, 1);
      }

      controls.update();
      renderer.render(scene, camera);
      labelRenderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      controls.dispose();
      disposeGroup(dynamicGroup);
      disposeGroup(zoneGroup);
      renderer.dispose();
      renderer.domElement.remove();
      labelRenderer.domElement.remove();
    };
  }, []);

  // Rebuild 3D Call Stack, Heap Objects, and Reference Beams whenever currentStep changes
  useEffect(() => {
    const group = sceneGroupRef.current;
    if (!group) return;

    disposeGroup(group);
    animatedObjectsRef.current = [];
    pulseRingRef.current = null;

    if (!currentStep) return;

    const stackX = -4.2;
    const heapX = 4.2;

    // Track 3D positions of ref variables and heap objects for Bezier beams
    const heapPositions: Record<string, THREE.Vector3> = {};
    const pendingRefs: Array<{
      from: THREE.Vector3;
      targetId: string;
    }> = [];

    // Count references per heap object
    const refCounts: Record<string, number> = {};
    for (const frame of currentStep.callStack) {
      for (const val of Object.values(frame.locals)) {
        if (val.kind === "ref") {
          refCounts[val.id] = (refCounts[val.id] || 0) + 1;
        }
      }
    }

    // 1. Build 3D Call Stack Tower
    currentStep.callStack.forEach((frame, frameIdx) => {
      const isTop = frameIdx === currentStep.callStack.length - 1;
      const frameY = frameIdx * 2.15;
      const localsList = Object.entries(frame.locals);
      const platformWidth = Math.max(3.4, localsList.length * 1.15 + 0.8);

      // Frame platform
      const platGeo = new THREE.BoxGeometry(platformWidth, 0.24, 2.2);
      const platMat = new THREE.MeshStandardMaterial({
        color: isTop ? 0xf59e0b : 0x1c1917,
        emissive: isTop ? 0x78350f : 0x000000,
        emissiveIntensity: isTop ? 0.55 : 0,
        roughness: 0.35,
        metalness: 0.45,
      });
      const platMesh = new THREE.Mesh(platGeo, platMat);
      platMesh.position.set(stackX, frameY, 0);
      group.add(platMesh);

      // Wireframe border on platform
      const edges = new THREE.EdgesGeometry(platGeo);
      const lineMat = new THREE.LineBasicMaterial({
        color: isTop ? 0xfcd34d : 0x57534e,
      });
      const wireframe = new THREE.LineSegments(edges, lineMat);
      platMesh.add(wireframe);

      // Active pulse ring on top frame
      if (isTop) {
        const ringGeo = new THREE.RingGeometry(
          platformWidth * 0.52,
          platformWidth * 0.55,
          32
        );
        const ringMat = new THREE.MeshBasicMaterial({
          color: 0xfbbf24,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.45,
        });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(stackX, frameY - 0.13, 0);
        group.add(ring);
        pulseRingRef.current = ring;
      }

      // Frame Title Label
      const fnLabel =
        frame.funcName === "<module>"
          ? "&lt;module&gt; (Global)"
          : `${escapeHtml(frame.funcName)}()`;
      const frameTag = makeLabel(
        `<div class="px-2 py-0.5 rounded-md text-[11px] font-mono border shadow-lg ${
          isTop
            ? "bg-amber-500 text-black border-amber-300 font-bold"
            : "bg-black/85 text-stone-300 border-white/15"
        }">${fnLabel} <span class="opacity-70">L${frame.line}</span></div>`,
        "pointer-events-none"
      );
      frameTag.position.set(stackX - platformWidth / 2 + 0.9, frameY + 0.85, 1.0);
      group.add(frameTag);

      // Variable blocks sitting on the frame platform
      localsList.forEach(([varName, val], varIdx) => {
        const offsetX =
          (varIdx - (localsList.length - 1) / 2) * 1.15;
        const varPos = new THREE.Vector3(stackX + offsetX, frameY + 0.42, 0);

        const isRef = val.kind === "ref";
        const varGeo = new THREE.BoxGeometry(0.75, 0.55, 0.75);
        const varMat = new THREE.MeshStandardMaterial({
          color: isRef ? 0xd97706 : 0x292524,
          emissive: isRef ? 0x92400e : 0x111111,
          emissiveIntensity: 0.4,
          roughness: 0.3,
          metalness: 0.5,
        });
        const varMesh = new THREE.Mesh(varGeo, varMat);
        varMesh.position.copy(varPos);
        group.add(varMesh);

        const valStr =
          val.kind === "primitive" ? escapeHtml(val.repr) : escapeHtml(val.id);
        const varLabel = makeLabel(
          `<div class="px-1.5 py-0.5 rounded bg-black/90 border ${
            isRef ? "border-amber-400/60 text-amber-300" : "border-white/15 text-stone-200"
          } font-mono text-[10px] whitespace-nowrap shadow">
            <span class="text-stone-400">${escapeHtml(varName)}=</span>${valStr}
          </div>`,
          "pointer-events-none"
        );
        varLabel.position.set(varPos.x, varPos.y + 0.52, varPos.z);
        group.add(varLabel);

        if (val.kind === "ref") {
          pendingRefs.push({
            from: varPos.clone(),
            targetId: val.id,
          });
        }
      });
    });

    // 2. Build 3D Heap Memory Arena
    const heapObjects = Object.values(currentStep.heap);
    heapObjects.forEach((obj, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const pos = new THREE.Vector3(
        heapX + (col === 0 ? -1.4 : 2.1),
        row * 2.1 + 0.4,
        col === 0 ? 0.4 : -0.6
      );
      heapPositions[obj.id] = pos.clone();

      const refs = refCounts[obj.id] || 0;

      if (obj.items && obj.items.length > 0) {
        // 3D Array of cubes for list / tuple / set
        const count = Math.min(obj.items.length, 6);
        const baseWidth = Math.max(1.4, count * 0.65 + 0.4);
        const baseGeo = new THREE.BoxGeometry(baseWidth, 0.16, 1.0);
        const baseMat = new THREE.MeshStandardMaterial({
          color: 0x1e293b,
          roughness: 0.4,
          metalness: 0.5,
        });
        const baseMesh = new THREE.Mesh(baseGeo, baseMat);
        baseMesh.position.set(pos.x, pos.y - 0.3, pos.z);
        group.add(baseMesh);

        obj.items.slice(0, 6).forEach((item, itemIdx) => {
          const itemX = pos.x + (itemIdx - (count - 1) / 2) * 0.62;
          const cubeGeo = new THREE.BoxGeometry(0.48, 0.48, 0.48);
          const cubeMat = new THREE.MeshStandardMaterial({
            color: item.kind === "ref" ? 0xf59e0b : 0x3b82f6,
            emissive: item.kind === "ref" ? 0x78350f : 0x1e3a8a,
            emissiveIntensity: 0.45,
            roughness: 0.3,
          });
          const cube = new THREE.Mesh(cubeGeo, cubeMat);
          cube.position.set(itemX, pos.y + 0.05, pos.z);
          group.add(cube);

          const txt =
            item.kind === "primitive"
              ? escapeHtml(item.repr)
              : escapeHtml(item.id);
          const cellLabel = makeLabel(
            `<div class="px-1 py-0.5 rounded bg-black/90 border border-white/15 font-mono text-[9px] text-white">${txt}</div>`,
            "pointer-events-none"
          );
          cellLabel.position.set(itemX, pos.y + 0.48, pos.z);
          group.add(cellLabel);
        });
      } else if (obj.entries && obj.entries.length > 0) {
        // 3D Dict Rack
        const rackGeo = new THREE.BoxGeometry(1.9, 0.85, 0.9);
        const rackMat = new THREE.MeshStandardMaterial({
          color: 0x1e3a8a,
          emissive: 0x172554,
          emissiveIntensity: 0.5,
          roughness: 0.35,
          metalness: 0.4,
        });
        const rack = new THREE.Mesh(rackGeo, rackMat);
        rack.position.copy(pos);
        group.add(rack);
      } else {
        // Function / Class Instance / Callable -> Rotating 3D Octahedron
        const octGeo = new THREE.OctahedronGeometry(0.52, 0);
        const octMat = new THREE.MeshStandardMaterial({
          color: 0xf59e0b,
          emissive: 0x78350f,
          emissiveIntensity: 0.5,
          wireframe: false,
          roughness: 0.25,
          metalness: 0.6,
        });
        const oct = new THREE.Mesh(octGeo, octMat);
        oct.position.copy(pos);
        group.add(oct);
        animatedObjectsRef.current.push(oct);
      }

      // Heap Object Badge
      const refBadge =
        refs > 1
          ? `<span class="ml-1 px-1 rounded bg-blue-500/30 text-blue-200">${refs} refs</span>`
          : "";
      const objLabel = makeLabel(
        `<div class="px-2 py-0.5 rounded-md bg-black/90 border border-amber-500/40 font-mono text-[10px] text-amber-300 whitespace-nowrap shadow">
          ${escapeHtml(obj.id)} <span class="text-stone-400">${escapeHtml(
          obj.type
        )}</span>${refBadge}
        </div>`,
        "pointer-events-none"
      );
      objLabel.position.set(pos.x, pos.y + 0.85, pos.z);
      group.add(objLabel);
    });

    // 3. Draw 3D Glowing Reference Beams (Stack Variable -> Heap Object)
    pendingRefs.forEach(({ from, targetId }) => {
      const to = heapPositions[targetId];
      if (!to) return;

      const mid = new THREE.Vector3(
        (from.x + to.x) / 2,
        Math.max(from.y, to.y) + 1.4,
        (from.z + to.z) / 2 + 0.8
      );
      const curve = new THREE.QuadraticBezierCurve3(from, mid, to);
      const tubeGeo = new THREE.TubeGeometry(curve, 24, 0.032, 8, false);
      const tubeMat = new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.8,
      });
      const beam = new THREE.Mesh(tubeGeo, tubeMat);
      group.add(beam);
    });
  }, [currentStep]);

  return (
    <div className="relative w-full h-full min-h-[340px] rounded-2xl border border-white/10 bg-black overflow-hidden">
      <div ref={containerRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

      {/* Camera Presets HUD */}
      <div className="absolute top-3 left-3 flex items-center gap-1.5 bg-black/80 backdrop-blur-md border border-white/10 rounded-xl p-1 z-10">
        <button
          onClick={() => applyCameraPreset("overview")}
          className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium transition-colors ${
            preset === "overview"
              ? "bg-amber-500 text-black font-semibold"
              : "text-stone-300 hover:bg-white/10"
          }`}
        >
          <Maximize2 className="w-3 h-3" />
          Overview
        </button>
        <button
          onClick={() => applyCameraPreset("stack")}
          className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium transition-colors ${
            preset === "stack"
              ? "bg-amber-500 text-black font-semibold"
              : "text-stone-300 hover:bg-white/10"
          }`}
        >
          <Layers className="w-3 h-3" />
          Stack
        </button>
        <button
          onClick={() => applyCameraPreset("heap")}
          className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium transition-colors ${
            preset === "heap"
              ? "bg-amber-500 text-black font-semibold"
              : "text-stone-300 hover:bg-white/10"
          }`}
        >
          <Box className="w-3 h-3" />
          Heap
        </button>
        <button
          onClick={() => applyCameraPreset("overview")}
          title="Reset Camera"
          className="p-1 rounded-lg text-stone-400 hover:text-white hover:bg-white/10 transition-colors"
        >
          <RotateCcw className="w-3 h-3" />
        </button>
      </div>

      {/* Orbit Hint */}
      <div className="absolute bottom-3 right-3 px-2.5 py-1 rounded-lg bg-black/75 border border-white/10 text-[10px] text-stone-400 font-mono pointer-events-none z-10">
        Drag to Orbit · Scroll to Zoom
      </div>
    </div>
  );
}

