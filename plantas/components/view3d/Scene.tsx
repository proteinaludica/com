"use client";
/* eslint-disable react-hooks/immutability -- em three.js a câmara é um objeto que se altera diretamente (padrão do react-three-fiber) */

/*
 * Cena 3D do imóvel: chão com materiais, paredes com vãos, vidros e móveis em volume.
 * Dois modos de câmara:
 *  - «Vista geral»: rodar à volta (1 dedo), aproximar/afastar e deslocar (2 dedos);
 *  - «Dentro»: à altura dos olhos; arrastar olha à volta (360°), tocar no chão anda até lá sem atravessar paredes.
 */
import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import { bbox, polygonArea, type Pt } from "@/lib/geometry";
import { buildGlass, buildWalls, canWalk, EYE_H, roomAt, type WallBox } from "@/lib/geometry/walls3d";
import { pieceSize, type El, type Room, type TraceData } from "@/lib/trace";
import { floorTexture, type Material } from "./textures";

export type Walk = { x: number; y: number; yaw: number; pitch: number };

export function materialOf(t: Room["type"]): Material {
  if (t === "wc" || t === "cozinha") return "tile";
  if (t === "arrumos") return "stone";
  if (t === "ext") return "deck";
  return "wood";
}

const FLAT: Record<Material, string> = { wood: "#c9a06b", tile: "#e9edf0", stone: "#e2dbd0", deck: "#9c8468" };

/** Altura aproximada de cada peça (m), pelo nome da peça. */
function pieceHeight(sym = ""): number {
  if (sym.startsWith("roupeiro")) return 2.2;
  if (sym.startsWith("coluna") || sym === "despenseiro") return 2.0;
  if (sym.startsWith("frigorifico")) return 1.85;
  if (sym.startsWith("cama")) return 0.5;
  if (sym.startsWith("sofa")) return 0.8;
  if (sym.startsWith("duche")) return 0.06;
  if (sym === "banheira") return 0.55;
  if (sym.startsWith("sanita") || sym === "bide") return 0.42;
  if (sym === "cadeira") return 0.9;
  if (sym === "mesa_centro") return 0.42;
  if (sym === "cabeceira" || sym === "movel_tv") return 0.5;
  return 0.88; // bancadas, cómodas, mesas, máquinas
}

function shapeOf(pts: Pt[]): THREE.Shape {
  const s = new THREE.Shape();
  pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
  s.closePath();
  return s;
}

function Floor({ room, textures, onTap }: { room: Room; textures: boolean; onTap: (e: ThreeEvent<MouseEvent>) => void }) {
  const geo = useMemo(() => new THREE.ShapeGeometry(shapeOf(room.pts)), [room.pts]);
  const m = materialOf(room.type);
  const map = useMemo(() => (textures ? floorTexture(m) : null), [m, textures]);
  return (
    // a forma está no plano XY; roda-se para o chão (y da planta → z do mundo)
    <mesh geometry={geo} rotation={[Math.PI / 2, 0, 0]} receiveShadow onClick={onTap}>
      <meshStandardMaterial map={map ?? undefined} color={map ? "#ffffff" : FLAT[m]} roughness={m === "tile" ? 0.35 : 0.75} side={THREE.DoubleSide} />
    </mesh>
  );
}

function Walls({ walls, low }: { walls: WallBox[]; low: boolean }) {
  const LOW = 1.0;
  return (
    <group>
      {walls
        .filter((w) => !low || w.z0 < LOW)
        .map((w, i) => {
          const z1 = low ? Math.min(w.z1, LOW) : w.z1;
          const sx = w.o === "h" ? w.len : w.t;
          const sz = w.o === "h" ? w.t : w.len;
          return (
            <mesh key={i} position={[w.cx, (w.z0 + z1) / 2, w.cy]} castShadow receiveShadow>
              <boxGeometry args={[sx, z1 - w.z0, sz]} />
              <meshStandardMaterial color="#f3f1ec" roughness={0.92} />
              {/* topo escuro, como o corte de uma planta */}
              <mesh position={[0, (z1 - w.z0) / 2 + 0.006, 0]}>
                <boxGeometry args={[sx + 0.002, 0.012, sz + 0.002]} />
                <meshStandardMaterial color="#39414d" roughness={0.8} />
              </mesh>
            </mesh>
          );
        })}
    </group>
  );
}

function Furniture({ els }: { els: El[] }) {
  return (
    <group>
      {els
        .filter((e) => e.type === "movel")
        .map((e) => {
          const z = pieceSize(e);
          const h = pieceHeight(e.sym);
          const wood = (e.sym ?? "").startsWith("roupeiro") || (e.sym ?? "").startsWith("mesa") || e.sym === "comoda" || e.sym === "cabeceira";
          return (
            <mesh key={e.id} position={[e.x, h / 2, e.y]} castShadow receiveShadow>
              <boxGeometry args={[z.w, h, z.h]} />
              <meshStandardMaterial color={wood ? "#d9c3a3" : "#fbfbfa"} roughness={0.6} />
            </mesh>
          );
        })}
    </group>
  );
}

/** Câmara «Dentro»: segue a posição pedida com suavidade. */
function WalkCamera({ walk }: { walk: Walk }) {
  const { camera } = useThree();
  const target = useRef(new THREE.Vector3());
  useEffect(() => {
    camera.rotation.order = "YXZ";
  }, [camera]);
  useFrame((_, dt) => {
    target.current.set(walk.x, EYE_H, walk.y);
    camera.position.lerp(target.current, Math.min(1, dt * 4));
    camera.rotation.set(walk.pitch, walk.yaw, 0, "YXZ");
  });
  return null;
}

export function Scene({
  data,
  height,
  textures,
  low,
  walk,
  view,
  onWalk,
  onBlocked,
  onCanvas,
}: {
  data: TraceData;
  height: number;
  textures: boolean;
  low: boolean;
  walk: Walk | null;
  view: "geral" | "cima";
  onWalk: (w: Walk | null) => void;
  onBlocked: () => void;
  onCanvas: (c: HTMLCanvasElement) => void;
}) {
  const rooms = data.rooms;
  const walls = useMemo(() => buildWalls(rooms, data.els, height), [rooms, data.els, height]);
  const glass = useMemo(() => buildGlass(data.els), [data.els]);
  const all = useMemo(() => bbox(rooms.flatMap((r) => r.pts)), [rooms]);
  const center: [number, number, number] = [(all.x0 + all.x1) / 2, 0, (all.y0 + all.y1) / 2];
  const span = Math.max(all.w, all.h, 4);
  const orbit = useRef<OrbitControlsImpl | null>(null);

  // vista geral / de cima: recoloca a câmara
  const camPos: [number, number, number] =
    view === "cima" ? [center[0], span * 1.35, center[2] + 0.01] : [center[0] + span * 0.55, span * 0.75, center[2] + span * 0.85];

  function tapFloor(e: ThreeEvent<MouseEvent>) {
    if (e.delta > 6) return; // foi arrastar, não tocar
    e.stopPropagation();
    const p: Pt = [e.point.x, e.point.z];
    if (!walk) {
      // entrar na divisão tocada, a olhar para o meio dela
      const r = roomAt(p, rooms);
      if (!r || r.type === "ext") return onBlocked();
      const b = bbox(r.pts);
      const c: Pt = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2];
      const dx = c[0] - p[0];
      const dy = c[1] - p[1];
      const yaw = Math.hypot(dx, dy) > 0.3 ? Math.atan2(-dx, -dy) : b.w > b.h ? -Math.PI / 2 : 0;
      onWalk({ x: p[0], y: p[1], yaw, pitch: -0.05 });
      return;
    }
    if (!canWalk([walk.x, walk.y], p, walls, rooms)) return onBlocked();
    onWalk({ ...walk, x: p[0], y: p[1] });
  }

  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      resize={{ offsetSize: true }}
      gl={{ preserveDrawingBuffer: true, antialias: true }}
      camera={{ position: camPos, fov: walk ? 70 : 45, near: 0.05, far: 500 }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.05;
        onCanvas(gl.domElement);
      }}
      style={{ width: "100%", height: "100%", touchAction: "none" }}
    >
      <color attach="background" args={["#e9eef4"]} />
      <hemisphereLight args={["#f7faff", "#d6c8b2", 1.15]} />
      <ambientLight intensity={0.25} />
      <directionalLight
        position={[center[0] + span * 0.6, span * 1.1, center[2] + span * 0.4]}
        intensity={1.7}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-span}
        shadow-camera-right={span}
        shadow-camera-top={span}
        shadow-camera-bottom={-span}
        shadow-bias={-0.0005}
        shadow-normalBias={0.02}
      >
        <object3D attach="target" position={center} />
      </directionalLight>

      {/* base do piso */}
      <mesh position={[center[0], -0.08, center[2]]} receiveShadow>
        <boxGeometry args={[all.w + 0.8, 0.14, all.h + 0.8]} />
        <meshStandardMaterial color="#cfd6df" roughness={1} />
      </mesh>

      {rooms.map((r) => (
        <Floor key={r.id} room={r} textures={textures} onTap={tapFloor} />
      ))}
      <Walls walls={walls} low={low && !walk} />
      {glass.map((g, i) => (
        <mesh key={i} position={[g.cx, (g.z0 + g.z1) / 2, g.cy]}>
          <boxGeometry args={[g.o === "h" ? g.len : 0.02, g.z1 - g.z0, g.o === "h" ? 0.02 : g.len]} />
          <meshPhysicalMaterial color="#cfe6ff" transparent opacity={0.28} roughness={0.05} metalness={0} />
        </mesh>
      ))}
      <Furniture els={data.els} />

      {/* teto só quando se está dentro (de fora vê-se para dentro, como numa maquete) */}
      {walk &&
        rooms
          .filter((r) => r.type !== "ext" && polygonArea(r.pts) > 0.2)
          .map((r) => (
            <mesh key={`c${r.id}`} rotation={[Math.PI / 2, 0, 0]} position={[0, r.ceiling_h && r.ceiling_h > 1 ? r.ceiling_h : height, 0]}>
              <shapeGeometry args={[shapeOf(r.pts)]} />
              <meshStandardMaterial color="#fbfbfa" emissive="#e8e5df" emissiveIntensity={0.55} side={THREE.DoubleSide} roughness={1} />
            </mesh>
          ))}

      {walk ? (
        <WalkCamera walk={walk} />
      ) : (
        <OrbitControls
          key={view}
          ref={orbit}
          makeDefault
          target={center}
          enableDamping
          dampingFactor={0.08}
          minDistance={2}
          maxDistance={span * 4}
          maxPolarAngle={Math.PI / 2 - 0.05}
          touches={{ ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN }}
        />
      )}
      <ResetCamera pos={camPos} target={center} active={!walk} trigger={view} />
    </Canvas>
  );
}

/** Ao mudar de vista (ou ao sair de «Dentro»), volta a pôr a câmara na posição da vista geral. */
function ResetCamera({ pos, target, active, trigger }: { pos: [number, number, number]; target: [number, number, number]; active: boolean; trigger: string }) {
  const { camera } = useThree();
  useEffect(() => {
    if (!active) return;
    camera.position.set(...pos);
    camera.rotation.order = "XYZ";
    camera.lookAt(...target);
    (camera as THREE.PerspectiveCamera).fov = 45;
    (camera as THREE.PerspectiveCamera).updateProjectionMatrix();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, trigger]);
  useEffect(() => {
    if (active) return;
    (camera as THREE.PerspectiveCamera).fov = 70;
    (camera as THREE.PerspectiveCamera).updateProjectionMatrix();
  }, [active, camera]);
  return null;
}
