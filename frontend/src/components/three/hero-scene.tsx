"use client";

/**
 * Scène 3D du hero : l'épingle Orea en relief, des cartes d'identité en orbite
 * et une poussière de particules. Tout est construit en code (aucun modèle à
 * télécharger) à partir du tracé SVG du logo.
 *
 * - Réagit au scroll (rotation, montée, recul de caméra) via `heroScroll`.
 * - Suit légèrement la souris (ordinateur uniquement).
 * - Version allégée sur mobile ; qualité réduite automatiquement si le rendu rame.
 * - Les géométries et matériaux déclarés en JSX sont libérés par React Three
 *   Fiber au démontage ; les textures et l'environnement créés à la main sont
 *   libérés explicitement.
 */

import { PerformanceMonitor } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

import { heroScroll } from "@/components/animation/gsap";
import { SCENE_3D } from "@/lib/motion-config";

/* ---------------------------------------------------------------------------
 * Formes
 * ------------------------------------------------------------------------- */

/** Silhouette de l'épingle, reprise du logo (viewBox 140×180, axe y inversé pour la 3D). */
function pinShape() {
  const s = new THREE.Shape();
  s.moveTo(70, 0);
  s.bezierCurveTo(108.66, 0, 140, -31.34, 140, -70);
  s.bezierCurveTo(140, -104.5, 109.6, -134, 79.6, -170.6);
  s.bezierCurveTo(74.6, -176.7, 65.4, -176.7, 60.4, -170.6);
  s.bezierCurveTo(30.4, -134, 0, -104.5, 0, -70);
  s.bezierCurveTo(0, -31.34, 31.34, 0, 70, 0);
  // Le trou de l'anneau blanc.
  const hole = new THREE.Path();
  hole.absarc(70, -70, 34, 0, Math.PI * 2, true);
  s.holes.push(hole);
  return s;
}

/** Rectangle aux coins arrondis, centré sur l'origine. */
function roundedRect(width: number, height: number, radius: number) {
  const x = -width / 2;
  const y = -height / 2;
  const s = new THREE.Shape();
  s.moveTo(x + radius, y);
  s.lineTo(x + width - radius, y);
  s.quadraticCurveTo(x + width, y, x + width, y + radius);
  s.lineTo(x + width, y + height - radius);
  s.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  s.lineTo(x + radius, y + height);
  s.quadraticCurveTo(x, y + height, x, y + height - radius);
  s.lineTo(x, y + radius);
  s.quadraticCurveTo(x, y, x + radius, y);
  return s;
}

/** Face d'une carte d'identité stylisée (dessinée une fois dans un canvas). */
function cardTexture(color: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 320;
  canvas.height = 200;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#FFFFFF";
  ctx.beginPath();
  ctx.roundRect(0, 0, 320, 200, 26);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.roundRect(0, 0, 320, 46, [26, 26, 0, 0]);
  ctx.fill();
  // Photo, puis lignes de texte floutées (aucune donnée réelle).
  ctx.fillStyle = "#E8F1FE";
  ctx.beginPath();
  ctx.roundRect(22, 66, 82, 104, 14);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  ctx.arc(63, 104, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#D9DADE";
  [[124, 76, 150], [124, 104, 120], [124, 132, 160], [124, 156, 90]].forEach(([x, y, w]) => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, 12, 6);
    ctx.fill();
  });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/* ---------------------------------------------------------------------------
 * Pointeur partagé (fenêtre entière, pas seulement le canvas)
 * ------------------------------------------------------------------------- */
function usePointer(enabled: boolean) {
  const pointer = useRef({ x: 0, y: 0 });
  useEffect(() => {
    if (!enabled) return;
    const onMove = (event: PointerEvent) => {
      pointer.current.x = (event.clientX / window.innerWidth) * 2 - 1;
      pointer.current.y = (event.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, [enabled]);
  return pointer;
}

/* ---------------------------------------------------------------------------
 * Éléments de la scène
 * ------------------------------------------------------------------------- */

/** Reflets réalistes sans fichier HDR : environnement « pièce » généré par Three.js. */
function Environment() {
  const gl = useThree((state) => state.gl);
  const envMap = useMemo(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const texture = pmrem.fromScene(room, 0.04).texture;
    // Le générateur et la pièce ne servent qu'au calcul : la texture, elle, est gardée.
    pmrem.dispose();
    room.dispose();
    return texture;
  }, [gl]);
  useEffect(() => () => envMap.dispose(), [envMap]);
  // Attaché à `scene.environment` (et détaché au démontage) par React Three Fiber.
  return <primitive object={envMap} attach="environment" />;
}

const PIN_SCALE = 0.0125;
// Centre de l'anneau par rapport au centre de la forme, une fois centrée (unités du SVG).
const RING_OFFSET_Y = 18.35;

function OreaPin({ mobile }: { mobile: boolean }) {
  // Géométrie créée et centrée une fois (l'anneau est placé par rapport à ce centre).
  const geometry = useMemo(() => {
    const geo = new THREE.ExtrudeGeometry(pinShape(), {
      depth: 26,
      bevelEnabled: true,
      bevelThickness: 8,
      bevelSize: 6,
      bevelSegments: mobile ? 3 : 8,
      curveSegments: mobile ? 24 : 56,
    });
    geo.center();
    return geo;
  }, [mobile]);
  // Créée hors JSX : à libérer nous-mêmes.
  useEffect(() => () => geometry.dispose(), [geometry]);

  return (
    <group scale={PIN_SCALE}>
      <mesh geometry={geometry}>
        <meshPhysicalMaterial color={SCENE_3D.colors.pin} roughness={0.22} metalness={0.15} clearcoat={1} clearcoatRoughness={0.12} envMapIntensity={0.7} />
      </mesh>
      {/* Anneau blanc, puis le point bleu « la pièce retrouvée ». */}
      <mesh position={[0, RING_OFFSET_Y, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[34, 34, 22, mobile ? 32 : 64]} />
        <meshStandardMaterial color={SCENE_3D.colors.ring} roughness={0.35} />
      </mesh>
      <mesh position={[0, RING_OFFSET_Y, 10]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[16, 16, 30, mobile ? 24 : 48]} />
        <meshPhysicalMaterial color={SCENE_3D.colors.pinDeep} roughness={0.2} clearcoat={1} />
      </mesh>
    </group>
  );
}

function OrbitingCards({ mobile }: { mobile: boolean }) {
  const colors = useMemo(() => (mobile ? SCENE_3D.cardColors.slice(0, 4) : [...SCENE_3D.cardColors]), [mobile]);
  const textures = useMemo(() => colors.map(cardTexture), [colors]);
  useEffect(() => () => textures.forEach((t) => t.dispose()), [textures]);
  const body = useMemo(() => roundedRect(0.64, 0.4, 0.06), []);
  const refs = useRef<(THREE.Group | null)[]>([]);
  const progress = useRef(0);

  useFrame((state, delta) => {
    progress.current += (heroScroll.progress - progress.current) * Math.min(1, delta * 5);
    const t = state.clock.elapsedTime;
    const p = progress.current;
    refs.current.forEach((group, index) => {
      if (!group) return;
      const phase = (index / colors.length) * Math.PI * 2;
      const angle = phase + t * 0.22 + p * 1.6;
      const radius = 1.85 * (1 + p * 0.55);
      group.position.set(Math.cos(angle) * radius, Math.sin(angle * 2 + index) * 0.35 + Math.sin(phase) * 0.25, Math.sin(angle) * radius * 0.55);
      group.rotation.set(Math.sin(t * 0.6 + index) * 0.25, -angle + Math.PI / 2, Math.cos(t * 0.5 + index) * 0.2);
    });
  });

  return (
    <>
      {colors.map((color, index) => (
        <group key={color} ref={(el) => { refs.current[index] = el; }}>
          <mesh>
            <extrudeGeometry args={[body, { depth: 0.04, bevelEnabled: false, curveSegments: 6 }]} />
            <meshStandardMaterial color={color} roughness={0.4} />
          </mesh>
          <mesh position={[0, 0, 0.042]}>
            <planeGeometry args={[0.62, 0.38]} />
            <meshStandardMaterial map={textures[index]} transparent roughness={0.6} />
          </mesh>
        </group>
      ))}
    </>
  );
}

/** Tirage pseudo-aléatoire déterministe (mulberry32) : même nuage à chaque rendu. */
function seededRandom(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function Particles({ count }: { count: number }) {
  const positions = useMemo(() => {
    const random = seededRandom(20261130);
    const array = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      // Coquille sphérique aplatie autour de l'épingle.
      const r = 2.4 + random() * 1.6;
      const theta = random() * Math.PI * 2;
      const phi = Math.acos(2 * random() - 1);
      array[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      array[i * 3 + 1] = r * Math.cos(phi) * 0.6;
      array[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta) * 0.6;
    }
    return array;
  }, [count]);
  const ref = useRef<THREE.Points>(null);
  useFrame((_, delta) => {
    if (ref.current) ref.current.rotation.y += delta * 0.04;
  });
  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute attach="attributes-position" args={[positions, 3]} />
      </bufferGeometry>
      <pointsMaterial color={SCENE_3D.colors.particles} size={0.025} sizeAttenuation transparent opacity={0.55} depthWrite={false} />
    </points>
  );
}

/** Mouvements de l'épingle et de la caméra, liés au scroll et à la souris. */
function Rig({ mobile, children }: { mobile: boolean; children: React.ReactNode }) {
  const group = useRef<THREE.Group>(null);
  const pointer = usePointer(!mobile);
  const smooth = useRef({ progress: 0, x: 0, y: 0 });

  useFrame((state, delta) => {
    const s = smooth.current;
    const k = Math.min(1, delta * 5);
    s.progress += (heroScroll.progress - s.progress) * k;
    s.x += (pointer.current.x - s.x) * k;
    s.y += (pointer.current.y - s.y) * k;
    const t = state.clock.elapsedTime;

    if (group.current) {
      group.current.rotation.y = t * 0.25 + s.progress * SCENE_3D.scrollTurns * Math.PI * 2 + s.x * SCENE_3D.pointerTilt;
      group.current.rotation.x = 0.08 + s.y * SCENE_3D.pointerTilt * 0.5;
      group.current.position.y = Math.sin(t * 1.2) * 0.08 + s.progress * 0.5;
      group.current.scale.setScalar(1 + s.progress * 0.18);
    }
    // La caméra se rapproche au fil du scroll.
    state.camera.position.z = 6.2 - s.progress * 1.3;
    state.camera.lookAt(0, 0.1, 0);
  });

  return <group ref={group}>{children}</group>;
}

/* ---------------------------------------------------------------------------
 * Scène
 * ------------------------------------------------------------------------- */
export default function HeroScene({
  active,
  mobile,
  onReady,
}: {
  active: boolean;
  mobile: boolean;
  onReady: () => void;
}) {
  const maxDpr = mobile ? SCENE_3D.mobileMaxDpr : SCENE_3D.maxDpr;
  const [dpr, setDpr] = useState(Math.min(maxDpr, typeof window === "undefined" ? 1 : window.devicePixelRatio));

  return (
    <Canvas
      dpr={dpr}
      // « never » : boucle de rendu arrêtée (hors écran ou onglet inactif).
      frameloop={active ? "always" : "never"}
      camera={{ position: [0, 0, 6.2], fov: 35 }}
      // Rendu « Neutral » : garde la teinte et la saturation du bleu de la marque.
      gl={{ antialias: !mobile, alpha: true, powerPreference: "high-performance", toneMapping: THREE.NeutralToneMapping }}
      onCreated={() => onReady()}
    >
      {/* Si le rendu passe sous ~45 i/s, on baisse la résolution ; s'il remonte, on la rétablit. */}
      <PerformanceMonitor onDecline={() => setDpr(1)} onIncline={() => setDpr(maxDpr)} />
      <Environment />
      <ambientLight intensity={0.55} />
      <directionalLight position={[3, 4, 5]} intensity={2.2} />
      <directionalLight position={[-4, -1, -3]} intensity={1.4} color={SCENE_3D.colors.rim} />
      <pointLight position={[0, -2, 3]} intensity={6} color={SCENE_3D.colors.particles} />
      <Rig mobile={mobile}>
        <OreaPin mobile={mobile} />
        <OrbitingCards mobile={mobile} />
      </Rig>
      <Particles count={mobile ? SCENE_3D.particles.mobile : SCENE_3D.particles.desktop} />
    </Canvas>
  );
}
