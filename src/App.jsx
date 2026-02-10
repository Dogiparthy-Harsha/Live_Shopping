import { useState, useRef, useEffect, Suspense } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls, PerspectiveCamera, Environment } from '@react-three/drei';
import * as THREE from 'three';
import HandTracker from './components/HandTracker';
import './index.css';

// Global refs for real-time updates
const rotationRef = { current: { x: 0, y: 0 } };
const scaleRef = { current: 1 };
const positionRef = { current: { x: 0, y: 0 } };
const isGrabbingRef = { current: false };

// Rotating, scaling, and moving cube
function RotatingCube() {
  const meshRef = useRef();
  const smoothRotation = useRef({ x: 0, y: 0 });
  const smoothScale = useRef(1);
  const smoothPosition = useRef({ x: 0, y: 0 });
  const lerpFactor = 0.1;

  useFrame(() => {
    if (meshRef.current) {
      smoothRotation.current.x = THREE.MathUtils.lerp(
        smoothRotation.current.x,
        rotationRef.current.x,
        lerpFactor
      );
      smoothRotation.current.y = THREE.MathUtils.lerp(
        smoothRotation.current.y,
        rotationRef.current.y,
        lerpFactor
      );

      smoothScale.current = THREE.MathUtils.lerp(
        smoothScale.current,
        scaleRef.current,
        lerpFactor * 0.8
      );

      if (isGrabbingRef.current) {
        smoothPosition.current.x = THREE.MathUtils.lerp(
          smoothPosition.current.x,
          positionRef.current.x,
          lerpFactor
        );
        smoothPosition.current.y = THREE.MathUtils.lerp(
          smoothPosition.current.y,
          positionRef.current.y,
          lerpFactor
        );
      }

      meshRef.current.rotation.x = smoothRotation.current.x;
      meshRef.current.rotation.y = smoothRotation.current.y;
      meshRef.current.scale.setScalar(smoothScale.current);
      meshRef.current.position.x = smoothPosition.current.x;
      meshRef.current.position.y = smoothPosition.current.y;
    }
  });

  return (
    <group>
      <mesh ref={meshRef} castShadow receiveShadow>
        <boxGeometry args={[2, 1.2, 3]} />
        <meshPhysicalMaterial
          color="#8b5cf6"
          metalness={0.4}
          roughness={0.1}
          clearcoat={1}
          clearcoatRoughness={0.1}
          envMapIntensity={2}
          transparent={true}
          opacity={0.95}
        />
      </mesh>

      <ambientLight intensity={0.6} />
      <spotLight position={[10, 10, 10]} angle={0.3} penumbra={1} intensity={2.5} castShadow />
      <spotLight position={[-10, 5, -10]} angle={0.3} penumbra={1} intensity={1.2} color="#a855f7" />
      <pointLight position={[0, 5, -10]} intensity={1.2} color="#0ea5e9" />
      <Environment preset="city" />
    </group>
  );
}

function LoadingOverlay() {
  return (
    <div className="loading-overlay">
      <div className="loading-spinner"></div>
      <p className="loading-text">Loading...</p>
    </div>
  );
}

function CanvasLoader() {
  return (
    <mesh>
      <boxGeometry args={[1, 1, 1]} />
      <meshStandardMaterial color="#8b5cf6" wireframe />
    </mesh>
  );
}

function WebcamBackground({ videoRef }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    const ctx = canvas.getContext('2d');
    let animationFrameId;

    const drawFrame = () => {
      if (video.readyState >= 2) {
        ctx.save();
        ctx.scale(-1, 1);
        ctx.drawImage(video, -canvas.width, 0, canvas.width, canvas.height);
        ctx.restore();
      }
      animationFrameId = requestAnimationFrame(drawFrame);
    };

    drawFrame();

    return () => {
      if (animationFrameId) cancelAnimationFrame(animationFrameId);
    };
  }, [videoRef]);

  return (
    <canvas ref={canvasRef} className="webcam-background" width={1280} height={720} />
  );
}

export default function App() {
  const [isTracking, setIsTracking] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [currentScale, setCurrentScale] = useState(1);
  const [isGrabbing, setIsGrabbing] = useState(false);
  const [isZoomLocked, setIsZoomLocked] = useState(false);
  const videoRef = useRef(null);

  const handleHandMove = (newRotation) => {
    rotationRef.current.x = newRotation.x;
    rotationRef.current.y = newRotation.y;
  };

  const handlePinchChange = (scale) => {
    scaleRef.current = scale;
    setCurrentScale(scale);
  };

  const handlePositionChange = (position) => {
    positionRef.current.x = position.x;
    positionRef.current.y = position.y;
  };

  const handleGrabChange = (grabbing) => {
    isGrabbingRef.current = grabbing;
    setIsGrabbing(grabbing);
  };

  const handleZoomLockChange = (locked) => {
    setIsZoomLocked(locked);
  };

  const handleTrackingChange = (tracking) => {
    setIsTracking(tracking);
  };

  return (
    <>
      {isLoading && <LoadingOverlay />}

      <WebcamBackground videoRef={videoRef} />

      <div className="title-overlay">
        <h1 className="title-text">Hand-Tracked 3D</h1>
        <p className="title-subtitle">
          {isGrabbing ? '✊ Grabbing - Move to drag' :
            isZoomLocked ? '🔒 Zoom locked - Show 2nd hand to unlock' :
              'Open hand → Rotate • Pinch → Zoom • Fist → Grab'}
        </p>
      </div>

      <div className="instructions">
        <div className="instruction-item" style={{ marginBottom: '8px', opacity: 0.7, fontSize: '12px' }}>
          <span>Right hand controls:</span>
        </div>
        <div className="instruction-item">
          <span className="instruction-icon">👋</span>
          <span>Open → Rotate</span>
        </div>
        <div className="instruction-item">
          <span className="instruction-icon">🤏</span>
          <span>Pinch → Zoom</span>
        </div>
        <div className="instruction-item">
          <span className="instruction-icon">✊</span>
          <span>Fist → Grab & Move</span>
        </div>
        <div className="instruction-item" style={{ marginTop: '8px', marginBottom: '4px', opacity: 0.7, fontSize: '12px' }}>
          <span>Left hand:</span>
        </div>
        <div className="instruction-item">
          <span className="instruction-icon">✋</span>
          <span>Show → Lock/Unlock zoom</span>
        </div>
        {isTracking && (
          <>
            <div className="instruction-item" style={{ marginTop: '8px', opacity: 0.8 }}>
              <span className="instruction-icon">📐</span>
              <span>Scale: {(currentScale * 100).toFixed(0)}%</span>
            </div>
            {isZoomLocked && (
              <div className="instruction-item" style={{
                marginTop: '4px',
                background: 'rgba(59, 130, 246, 0.2)',
                padding: '4px 8px',
                borderRadius: '4px'
              }}>
                <span className="instruction-icon">🔒</span>
                <span style={{ color: '#3b82f6', fontWeight: 'bold' }}>ZOOM LOCKED</span>
              </div>
            )}
            {isGrabbing && (
              <div className="instruction-item" style={{
                marginTop: '4px',
                background: 'rgba(34, 197, 94, 0.2)',
                padding: '4px 8px',
                borderRadius: '4px'
              }}>
                <span className="instruction-icon">✊</span>
                <span style={{ color: '#22c55e', fontWeight: 'bold' }}>GRAB MODE</span>
              </div>
            )}
          </>
        )}
      </div>

      <Canvas
        shadows
        dpr={[1, 2]}
        onCreated={() => setIsLoading(false)}
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          width: '100%',
          height: '100%',
          zIndex: 10
        }}
        gl={{ alpha: true }}
      >
        <PerspectiveCamera makeDefault position={[0, 0, 8]} fov={45} />

        <Suspense fallback={<CanvasLoader />}>
          <RotatingCube />
        </Suspense>

        <OrbitControls
          enablePan={false}
          enableZoom={true}
          minDistance={4}
          maxDistance={15}
          enabled={!isTracking}
        />
      </Canvas>

      <HandTracker
        onHandMove={handleHandMove}
        onTrackingChange={handleTrackingChange}
        onPinchChange={handlePinchChange}
        onPositionChange={handlePositionChange}
        onGrabChange={handleGrabChange}
        onZoomLockChange={handleZoomLockChange}
        videoRef={videoRef}
      />

      <div
        className="tracking-indicator"
        style={{
          position: 'fixed',
          bottom: 28,
          right: 140,
          zIndex: 101
        }}
      >
        <div className={`tracking-dot ${isTracking ? 'active' : ''}`}></div>
        <span>{isTracking ? (isGrabbing ? 'Grabbing' : (isZoomLocked ? 'Zoom Locked' : 'Tracking')) : 'No hand detected'}</span>
      </div>
    </>
  );
}
