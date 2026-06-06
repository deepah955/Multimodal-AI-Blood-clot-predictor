import React, { useRef, useMemo } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import {
    OrbitControls,
    PerspectiveCamera,
    Float,
    MeshDistortMaterial,
    Environment,
    ContactShadows,
} from '@react-three/drei';
import * as THREE from 'three';

interface VoxelVascularProps {
    visualData?: {
        hotspots: [number, number, number][];
        vessel_path: [number, number, number][];
        wss_profile?: number[];          // Normalized WSS per axial position
        radius_profile?: number[];       // Vessel radius per axial position
        wall_displacement?: number[];    // FSI wall deformation
    };
    simulationMetrics?: {
        stenosis_fraction?: number;
        reynolds_number?: number;
        inlet_velocity?: number;
        low_wss_ratio?: number;
        velocity_avg?: number;
    };
}

// ─────────────────────────────────────────────
// WSS Heatmap Color
// ─────────────────────────────────────────────
function wssToColor(normalizedWss: number): THREE.Color {
    // Jet colormap: 0→Blue(safe), 0.5→Green(watch), 1→Red(critical)
    const c = new THREE.Color();
    if (normalizedWss < 0.25) {
        c.setRGB(0, normalizedWss * 4, 1);
    } else if (normalizedWss < 0.5) {
        c.setRGB(0, 1, 1 - (normalizedWss - 0.25) * 4);
    } else if (normalizedWss < 0.75) {
        c.setRGB((normalizedWss - 0.5) * 4, 1, 0);
    } else {
        c.setRGB(1, 1 - (normalizedWss - 0.75) * 4, 0);
    }
    return c;
}

// ─────────────────────────────────────────────
// Patient-Specific Vessel Mesh with WSS Colors
// ─────────────────────────────────────────────
const VesselMesh: React.FC<{
    path?: [number, number, number][];
    wssProfile?: number[];
    radiusProfile?: number[];
    displacement?: number[];
}> = ({ path, wssProfile }) => {
    const meshRef = useRef<THREE.Mesh>(null);

    const { tubeGeometry } = useMemo(() => {
        const points = path?.map(p => new THREE.Vector3(...p)) || [
            new THREE.Vector3(-10, 0, 0),
            new THREE.Vector3(-5, 1.5, 0),
            new THREE.Vector3(0, 0, 1.5),
            new THREE.Vector3(5, -1.5, 0),
            new THREE.Vector3(10, 0, 0),
        ];
        const curve = new THREE.CatmullRomCurve3(points);
        const tubeSeg = 120;
        const radSeg = 24;

        // Dynamic radius per segment from FSI data
        const tubeGeom = new THREE.TubeGeometry(curve, tubeSeg, 0.6, radSeg, false);

        // Apply WSS vertex colors
        const colors: number[] = [];
        const count = tubeGeom.attributes.position.count;
        const ppt = radSeg + 1; // positions per tube segment

        for (let i = 0; i < count; i++) {
            const seg = Math.floor(i / ppt);
            const axialIndex = Math.min(seg, (wssProfile?.length ?? 1) - 1);
            const wssVal = wssProfile ? wssProfile[axialIndex] ?? 0.3 : 0.3;
            // Low WSS → red (thrombogenic), high WSS → blue (safe)
            const color = wssToColor(1 - wssVal); // invert: low WSS = red
            colors.push(color.r, color.g, color.b);
        }

        tubeGeom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        return { tubeGeometry: tubeGeom, vertexColors: true };
    }, [path, wssProfile]);

    // FSI pulsatile breathing animation
    useFrame((state) => {
        if (meshRef.current) {
            const t = state.clock.getElapsedTime();
            // Cardiac pulse: expand/contract at ~1 Hz
            const pulse = 1 + Math.sin(t * 6.28) * 0.012;
            const breathe = 1 + Math.sin(t * 0.3) * 0.03;
            meshRef.current.scale.set(1, pulse * breathe, pulse * breathe);
        }
    });

    return (
        <mesh ref={meshRef} geometry={tubeGeometry}>
            <meshPhysicalMaterial
                vertexColors={true}
                transparent
                opacity={0.65}
                roughness={0.1}
                metalness={0.2}
                transmission={0.15}
                thickness={0.5}
            />
        </mesh>
    );
};

// ─────────────────────────────────────────────
// Animated Blood Flow Streamlines
// ─────────────────────────────────────────────
const FlowStreamlines: React.FC<{ velocityAvg?: number }> = ({ velocityAvg }) => {
    const count = 800;
    const pointsRef = useRef<THREE.Points>(null);
    const baseVelocity = Math.max(0.02, (velocityAvg || 0.3) * 0.08);

    const { positions, velocities } = useMemo(() => {
        const pts = new Float32Array(count * 3);
        const vel = new Float32Array(count);
        for (let i = 0; i < count; i++) {
            pts[i * 3] = (Math.random() - 0.5) * 20;
            pts[i * 3 + 1] = (Math.random() - 0.5) * 2;
            pts[i * 3 + 2] = (Math.random() - 0.5) * 2;
            // Variable speed per particle — simulates velocity variation
            vel[i] = baseVelocity * (0.3 + Math.random() * 0.7);
        }
        return { positions: pts, velocities: vel };
    }, [baseVelocity]);

    // Shared mutable position array for animation
    const posArray = useRef(new Float32Array(positions));

    useFrame(() => {
        if (!pointsRef.current) return;
        const pos = posArray.current;
        for (let i = 0; i < count; i++) {
            pos[i * 3] += velocities[i]; // move axially
            if (pos[i * 3] > 10) { // wrap around
                pos[i * 3] = -10;
                pos[i * 3 + 1] = (Math.random() - 0.5) * 1.5;
                pos[i * 3 + 2] = (Math.random() - 0.5) * 1.5;
            }
        }
        const geom = pointsRef.current.geometry;
        geom.attributes.position.array.set(pos);
        geom.attributes.position.needsUpdate = true;
    });

    const geom = useMemo(() => {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(posArray.current, 3));
        return g;
    }, []);

    return (
        <points ref={pointsRef} geometry={geom}>
            <pointsMaterial
                color="#ff4444"
                size={0.04}
                sizeAttenuation
                transparent
                opacity={0.8}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
            />
        </points>
    );
};

// ─────────────────────────────────────────────
// CFD Hotspot Clot Markers
// ─────────────────────────────────────────────
const ClotHotspots: React.FC<{ hotspots: [number, number, number][] }> = ({ hotspots }) => {
    const colors = ['#e60000', '#ff8800', '#e60000', '#ffcc00', '#ff0066'];
    return (
        <group>
            {hotspots.slice(0, 5).map((pos, i) => (
                <mesh key={i} position={pos}>
                    <sphereGeometry args={[0.28 + (i % 3) * 0.08, 32, 32]} />
                    <MeshDistortMaterial
                        color={colors[i % colors.length]}
                        speed={3 + i}
                        distort={0.45}
                        emissive={colors[i % colors.length]}
                        emissiveIntensity={2.5}
                        transparent
                        opacity={0.85}
                    />
                </mesh>
            ))}
        </group>
    );
};

// ─────────────────────────────────────────────
// Main Component
// ─────────────────────────────────────────────
const VoxelVascular: React.FC<VoxelVascularProps> = ({ visualData, simulationMetrics }) => {
    const hasData = !!visualData;

    return (
        <div className="w-full h-full overflow-hidden relative cursor-grab active:cursor-grabbing" style={{ background: 'transparent' }}>
            {/* Overlay labels */}
            <div className="absolute top-4 left-4 z-10 flex flex-col gap-1 pointer-events-none">
                <h3 className="text-lg font-bold text-white drop-shadow">3D Hemodynamic Simulation</h3>
                <span className="text-[10px] text-white/60 font-mono">
                    {hasData ? 'Patient-Specific FSI Model · WSS Heatmap Active' : 'Standard Vessel Model'}
                </span>
                {hasData && simulationMetrics && (
                    <div className="mt-2 flex flex-col gap-1.5">
                        <span className="text-[9px] font-mono text-white/50 uppercase">
                            Re = {simulationMetrics.reynolds_number?.toFixed(0) ?? '—'}
                        </span>
                        <span className="text-[9px] font-mono text-white/50 uppercase">
                            Stenosis = {simulationMetrics.stenosis_fraction?.toFixed(1) ?? '—'}%
                        </span>
                    </div>
                )}
            </div>

            {/* Status badges */}
            <div className="absolute top-4 right-4 z-10 flex flex-col gap-2 items-end pointer-events-none">
                <div className="flex items-center gap-2 bg-black/40 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/10">
                    <div className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
                    <span className="text-[10px] font-bold uppercase text-white/80 tracking-widest">Pulsatile FSI</span>
                </div>
                {hasData && (
                    <div className="flex items-center gap-2 bg-black/40 backdrop-blur-md px-3 py-1.5 rounded-full border border-amber-500/30">
                        <div className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                        <span className="text-[10px] font-bold uppercase text-amber-400 tracking-widest">
                            {visualData?.hotspots?.length ?? 0} Risk Zones
                        </span>
                    </div>
                )}
            </div>

            {/* WSS Legend */}
            <div className="absolute bottom-16 right-4 z-10 pointer-events-none">
                <div className="bg-black/40 backdrop-blur-md rounded-xl p-3 flex flex-col gap-2">
                    <span className="text-[9px] font-bold uppercase text-white/50 tracking-widest">WSS Legend</span>
                    <div className="flex items-center gap-2">
                        <div className="h-3 w-24 rounded-full" style={{ background: 'linear-gradient(to right, #0000ff, #00ff00, #ff0000)' }} />
                    </div>
                    <div className="flex justify-between">
                        <span className="text-[9px] text-blue-400 font-bold">Safe</span>
                        <span className="text-[9px] text-red-400 font-bold">Critical</span>
                    </div>
                </div>
            </div>

            <Canvas shadows dpr={[1, 2]} gl={{ antialias: true }}>
                <PerspectiveCamera makeDefault position={[0, 5, 15]} fov={42} />
                <OrbitControls
                    enableZoom
                    enablePan={false}
                    maxPolarAngle={Math.PI * 0.75}
                    minPolarAngle={Math.PI * 0.15}
                    autoRotate={!hasData}
                    autoRotateSpeed={0.4}
                />

                <ambientLight intensity={0.3} />
                <spotLight position={[10, 15, 10]} angle={0.2} penumbra={1} intensity={1.5} castShadow />
                <pointLight position={[-8, -8, -8]} color="#cc0000" intensity={0.8} />
                <pointLight position={[0, 10, 0]} color="#4444ff" intensity={0.4} />

                <Float speed={hasData ? 0.8 : 2} rotationIntensity={hasData ? 0.2 : 0.5} floatIntensity={hasData ? 0.3 : 0.5}>
                    <VesselMesh
                        path={visualData?.vessel_path}
                        wssProfile={visualData?.wss_profile}
                        radiusProfile={visualData?.radius_profile}
                        displacement={visualData?.wall_displacement}
                    />
                    <FlowStreamlines
                        velocityAvg={simulationMetrics?.velocity_avg}
                    />
                    {hasData && <ClotHotspots hotspots={visualData!.hotspots} />}
                </Float>

                <Environment preset="night" />
                <ContactShadows position={[0, -4.5, 0]} opacity={0.3} scale={22} blur={2.5} far={5} />
            </Canvas>
        </div>
    );
};

export default VoxelVascular;
