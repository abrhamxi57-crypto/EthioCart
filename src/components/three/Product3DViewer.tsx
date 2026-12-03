import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  RotateCcw,
  Maximize2,
  Minimize2,
  Layers,
  Ruler,
  Sun,
  Crosshair,
  ChevronDown,
  ChevronUp,
  Image as ImageIcon,
  Shirt,
} from 'lucide-react';
import { buildProceduralProduct, applyVariantToRig, ProceduralProductRig } from './proceduralModels';
import type { GarmentStyleKey, ProductHotspotDTO, VariantConfig3D } from '../../lib/api';

const CLOTHING_MODEL_KEYS = new Set(['habesha_kemis', 'habesha_mens_kuta', 'netela_shawl']);

const TRY_ON_OUTFITS: {
  id: string;
  label: string;
  modelKey: string;
  garmentStyle: GarmentStyleKey;
  accentHex: string;
  trimHex: string;
  hasShawl: boolean;
}[] = [
  {
    id: 'pleated',
    label: 'Pleated Kemis',
    modelKey: 'habesha_kemis',
    garmentStyle: 'kemis_netela',
    accentHex: '#9F6B54',
    trimHex: '#C9A472',
    hasShawl: true,
  },
  {
    id: 'sweetheart',
    label: 'Sweetheart',
    modelKey: 'habesha_kemis',
    garmentStyle: 'kemis_sweetheart',
    accentHex: '#9B2424',
    trimHex: '#D4A843',
    hasShawl: false,
  },
  {
    id: 'maroon',
    label: 'Maroon Gown',
    modelKey: 'habesha_kemis',
    garmentStyle: 'kemis_maroon_gown',
    accentHex: '#5B1422',
    trimHex: '#C89D3C',
    hasShawl: true,
  },
  {
    id: 'ruffle',
    label: 'Emerald Ruffle',
    modelKey: 'habesha_kemis',
    garmentStyle: 'kemis_emerald_ruffle',
    accentHex: '#18453B',
    trimHex: '#C89D3C',
    hasShawl: false,
  },
  {
    id: 'cross_tunic',
    label: "Men's Cross Tunic",
    modelKey: 'habesha_mens_kuta',
    garmentStyle: 'mens_cross_tunic',
    accentHex: '#6C7A3D',
    trimHex: '#C89D3C',
    hasShawl: false,
  },
  {
    id: 'kuta',
    label: "Men's Kuta",
    modelKey: 'habesha_mens_kuta',
    garmentStyle: 'kuta_tunic',
    accentHex: '#1F4E46',
    trimHex: '#C89D3C',
    hasShawl: true,
  },
  {
    id: 'netela',
    label: 'Netela Wrap',
    modelKey: 'netela_shawl',
    garmentStyle: 'netela_cross',
    accentHex: '#8E2424',
    trimHex: '#D4A843',
    hasShawl: true,
  },
];

const TIBEB_PRESETS = [
  { label: 'Rose-Gold Olive', accentHex: '#9F6B54', trimHex: '#C9A472' },
  { label: 'Emerald Gold', accentHex: '#1F4E46', trimHex: '#C89D3C' },
  { label: 'Aksum Crimson', accentHex: '#9B2424', trimHex: '#D4A843' },
  { label: 'Wine Maroon', accentHex: '#5B1422', trimHex: '#C89D3C' },
  { label: 'Adwa Indigo', accentHex: '#1F3A5F', trimHex: '#C8CED4' },
] as const;

interface Product3DViewerProps {
  modelKey: string;
  productName: string;
  variantConfig: VariantConfig3D;
  hotspots?: ProductHotspotDTO[];
  dimensions?: { widthMm: number; heightMm: number; depthMm: number; weightGrams: number };
  defaultCamera?: { pos: [number, number, number]; target: [number, number, number] };
  fallbackImageUrl?: string;
  glbUrl?: string | null;
  heightClass?: string;
  compact?: boolean;
  onSelectHotspot?: (hotspot: ProductHotspotDTO | null) => void;
}

type LightingPreset = 'studio' | 'warm' | 'dramatic';
type LodLevel = 'LOD0' | 'LOD1' | 'LOD2';

// Module-scope reusable vector to avoid GC allocations inside render frames
const _projVec = new THREE.Vector3();

function detectSoftwareWebGL(): { supported: boolean; isSoftwareGl: boolean } {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return { supported: false, isSoftwareGl: true };
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return { supported: true, isSoftwareGl };
  } catch {
    return { supported: false, isSoftwareGl: true };
  }
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 14, 128, 128, 120);
  grad.addColorStop(0, 'rgba(15, 18, 17, 0.36)');
  grad.addColorStop(0.55, 'rgba(15, 18, 17, 0.14)');
  grad.addColorStop(1, 'rgba(15, 18, 17, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function Product3DViewer({
  modelKey,
  productName,
  variantConfig,
  hotspots = [],
  dimensions,
  defaultCamera = { pos: [2.4, 1.25, 3.1], target: [0, 0.05, 0] },
  fallbackImageUrl,
  glbUrl,
  heightClass = 'h-[520px] lg:h-[600px]',
  compact = false,
  onSelectHotspot,
}: Product3DViewerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasMountRef = useRef<HTMLDivElement | null>(null);

  const [webglFailed, setWebglFailed] = useState(false);
  const [loadingProgress, setLoadingProgress] = useState(100);
  const [showHotspots, setShowHotspots] = useState(true);
  const [showDimensions, setShowDimensions] = useState(false);
  const [explodeFactor, setExplodeFactor] = useState(0);
  const [lightingPreset, setLightingPreset] = useState<LightingPreset>('studio');
  const [lodLevel, setLodLevel] = useState<LodLevel>('LOD0');
  const [activeHotspot, setActiveHotspot] = useState<ProductHotspotDTO | null>(null);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [projectedPins, setProjectedPins] = useState<
    { id: number; x: number; y: number; visible: boolean; hotspot: ProductHotspotDTO }[]
  >([]);

  // Live 3D clothing try-on overrides (sync whenever parent modelKey or variantConfig changes)
  const [tryOnModelKey, setTryOnModelKey] = useState(modelKey);
  const [tryOnConfig, setTryOnConfig] = useState<VariantConfig3D>(variantConfig);

  useEffect(() => {
    setTryOnModelKey(modelKey);
  }, [modelKey]);

  useEffect(() => {
    setTryOnConfig(variantConfig);
  }, [variantConfig]);

  const isClothingTryOn = CLOTHING_MODEL_KEYS.has(modelKey);
  const activeModelKey = isClothingTryOn ? tryOnModelKey : modelKey;
  const activeConfig = isClothingTryOn ? tryOnConfig : variantConfig;

  // Refs synced to imperative Three.js controller so React state updates never recreate WebGL context
  const stateRef = useRef({
    explodeTarget: 0,
    explodeCurrent: 0,
    lightingPreset: 'studio' as LightingPreset,
    hotspots,
    showHotspots: true,
    camTargetPos: null as THREE.Vector3 | null,
    camTargetLook: null as THREE.Vector3 | null,
  });

  const controllerRef = useRef<{
    rig: ProceduralProductRig | null;
    requestRender: () => void;
    applyLighting: (preset: LightingPreset) => void;
    resetCamera: () => void;
    focusHotspot: (h: ProductHotspotDTO) => void;
  } | null>(null);

  stateRef.current.explodeTarget = explodeFactor;
  stateRef.current.lightingPreset = lightingPreset;
  stateRef.current.hotspots = hotspots;
  stateRef.current.showHotspots = showHotspots;

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const probe = detectSoftwareWebGL();
    if (!probe.supported) {
      setWebglFailed(true);
      return;
    }

    const isSoftwareGl = probe.isSoftwareGl;
    const width = mount.clientWidth || 720;
    const height = mount.clientHeight || 520;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#EFEFEA');
    scene.fog = new THREE.Fog('#EFEFEA', 9, 22);

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 60);
    camera.position.set(...defaultCamera.pos);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    mount.innerHTML = '';
    mount.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setWebglFailed(true);
    };
    const onContextRestored = () => {
      setWebglFailed(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    // Mandatory studio environment reflections via RoomEnvironment on every device
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();

    // 3-Point Studio Lighting Rig (warm key + cool Hemisphere fill + crisp rim)
    const hemiLight = new THREE.HemisphereLight('#DCE8F2', '#B7B2A8', 0.72);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#FFF5E8', 1.65);
    keyLight.position.set(4.5, 6.2, 4.8);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 18;
    const d = 3.2;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#D6E4F0', 0.78);
    rimLight.position.set(-4.2, 3.6, -4.5);
    scene.add(rimLight);

    // Subtle grounded radial contact shadow plane
    const shadowTex = createContactShadowTexture();
    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(3.8, 3.8),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.7,
      })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = -0.99;
    scene.add(shadowPlane);

    // Studio floor catcher
    const floorGeo = new THREE.CircleGeometry(7, 48);
    const floorMat = new THREE.ShadowMaterial({ opacity: 0.14 });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1.01;
    floor.receiveShadow = !isSoftwareGl;
    scene.add(floor);

    // Build primary composite procedural model
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const rig = buildProceduralProduct(activeModelKey, activeConfig, maxAniso, isSoftwareGl);
    scene.add(rig.root);

    // Optional uploaded GLB overlay when a custom uploaded GLB file URL exists
    let customGlbRoot: THREE.Object3D | null = null;
    if (glbUrl && glbUrl.startsWith('/api/storage/public/')) {
      setLoadingProgress(15);
      const loader = new GLTFLoader();
      loader.load(
        glbUrl,
        (gltf) => {
          const box = new THREE.Box3().setFromObject(gltf.scene);
          const size = box.getSize(new THREE.Vector3());
          const maxDim = Math.max(size.x, size.y, size.z) || 1;
          const scale = 1.9 / maxDim;
          gltf.scene.scale.setScalar(scale);
          const center = box.getCenter(new THREE.Vector3()).multiplyScalar(scale);
          gltf.scene.position.sub(center);
          scene.remove(rig.root);
          customGlbRoot = gltf.scene;
          scene.add(customGlbRoot);
          setLoadingProgress(100);
          requestRender();
        },
        (evt) => {
          if (evt.total > 0) {
            setLoadingProgress(Math.min(99, Math.round((evt.loaded / evt.total) * 100)));
          }
        },
        () => {
          // Graceful fallback to procedural model if external GLB fails
          setLoadingProgress(100);
        }
      );
    }

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...defaultCamera.target);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 1.35;
    controls.maxDistance = 7.2;
    controls.maxPolarAngle = Math.PI * 0.56;
    controls.update();

    // Cancel scripted camera fly-to whenever the user grabs the model
    const onControlStart = () => {
      stateRef.current.camTargetPos = null;
      stateRef.current.camTargetLook = null;
    };
    controls.addEventListener('start', onControlStart);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // On-demand coalesced rendering + software-GL fence pacing
    let frameId = 0;
    let renderBusy = false;
    let renderDirty = false;
    let disposed = false;
    let lastTime = performance.now();

    const projectHotspots = () => {
      if (!stateRef.current.showHotspots || stateRef.current.hotspots.length === 0) {
        return;
      }
      const w = renderer.domElement.clientWidth;
      const h = renderer.domElement.clientHeight;
      const nextPins = stateRef.current.hotspots.map((hs) => {
        _projVec.set(hs.posX, hs.posY, hs.posZ);
        _projVec.project(camera);
        const visible = _projVec.z >= -1 && _projVec.z <= 1;
        return {
          id: hs.id,
          x: (_projVec.x * 0.5 + 0.5) * w,
          y: (-_projVec.y * 0.5 + 0.5) * h,
          visible,
          hotspot: hs,
        };
      });
      setProjectedPins(nextPins);
    };

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) return;
          const st = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (st === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      } else {
        frameId = window.setTimeout(cb, 80);
      }
    };

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = requestAnimationFrame((now) => {
        if (disposed) return;
        renderDirty = false;
        const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        let needsFollowup = false;

        // Smooth exponential damping for exploded-view assembly
        const curExp = stateRef.current.explodeCurrent;
        const tgtExp = stateRef.current.explodeTarget;
        if (Math.abs(tgtExp - curExp) > 0.0015) {
          const nextExp = THREE.MathUtils.damp(curExp, tgtExp, 9, dt);
          stateRef.current.explodeCurrent = nextExp;
          for (const part of rig.explodableParts) {
            part.object.position
              .copy(part.basePos)
              .addScaledVector(part.explodeOffset, nextExp);
          }
          needsFollowup = true;
        }

        // Smooth camera fly-to for hotspot inspection or camera reset
        if (stateRef.current.camTargetPos && stateRef.current.camTargetLook) {
          const lambda = 7.5;
          camera.position.x = THREE.MathUtils.damp(camera.position.x, stateRef.current.camTargetPos.x, lambda, dt);
          camera.position.y = THREE.MathUtils.damp(camera.position.y, stateRef.current.camTargetPos.y, lambda, dt);
          camera.position.z = THREE.MathUtils.damp(camera.position.z, stateRef.current.camTargetPos.z, lambda, dt);
          controls.target.x = THREE.MathUtils.damp(controls.target.x, stateRef.current.camTargetLook.x, lambda, dt);
          controls.target.y = THREE.MathUtils.damp(controls.target.y, stateRef.current.camTargetLook.y, lambda, dt);
          controls.target.z = THREE.MathUtils.damp(controls.target.z, stateRef.current.camTargetLook.z, lambda, dt);

          const distPos = camera.position.distanceTo(stateRef.current.camTargetPos);
          const distLook = controls.target.distanceTo(stateRef.current.camTargetLook);
          if (distPos < 0.015 && distLook < 0.015) {
            camera.position.copy(stateRef.current.camTargetPos);
            controls.target.copy(stateRef.current.camTargetLook);
            stateRef.current.camTargetPos = null;
            stateRef.current.camTargetLook = null;
          } else {
            needsFollowup = true;
          }
        }

        const dampingMoved = controls.update();
        if (dampingMoved && !isSoftwareGl) {
          needsFollowup = true;
        }

        renderer.render(scene, camera);
        projectHotspots();

        const finish = () => {
          renderBusy = false;
          if (renderDirty || needsFollowup) {
            requestRender();
          }
        };

        if (isSoftwareGl) afterDraw(finish);
        else finish();
      });
    };

    const onControlsChange = () => requestRender();
    controls.addEventListener('change', onControlsChange);

    const applyLighting = (preset: LightingPreset) => {
      if (preset === 'warm') {
        scene.background = new THREE.Color('#F2EEE7');
        scene.fog = new THREE.Fog('#F2EEE7', 9, 22);
        keyLight.color.set('#FFE6C4');
        keyLight.intensity = 1.8;
        hemiLight.color.set('#FFF5E4');
        hemiLight.groundColor.set('#9E9180');
        rimLight.intensity = 0.65;
      } else if (preset === 'dramatic') {
        scene.background = new THREE.Color('#1B1D1C');
        scene.fog = new THREE.Fog('#1B1D1C', 9, 22);
        keyLight.color.set('#FFF4E6');
        keyLight.intensity = 2.05;
        hemiLight.color.set('#5C6A75');
        hemiLight.groundColor.set('#1F2120');
        rimLight.color.set('#C6DCF0');
        rimLight.intensity = 1.45;
      } else {
        scene.background = new THREE.Color('#EFEFEA');
        scene.fog = new THREE.Fog('#EFEFEA', 9, 22);
        keyLight.color.set('#FFF5E8');
        keyLight.intensity = 1.65;
        hemiLight.color.set('#DCE8F2');
        hemiLight.groundColor.set('#B7B2A8');
        rimLight.color.set('#D6E4F0');
        rimLight.intensity = 0.78;
      }
      requestRender();
    };

    const resetCamera = () => {
      stateRef.current.camTargetPos = new THREE.Vector3(...defaultCamera.pos);
      stateRef.current.camTargetLook = new THREE.Vector3(...defaultCamera.target);
      requestRender();
    };

    const focusHotspot = (h: ProductHotspotDTO) => {
      stateRef.current.camTargetPos = new THREE.Vector3(h.cameraX, h.cameraY, h.cameraZ);
      stateRef.current.camTargetLook = new THREE.Vector3(h.posX, h.posY, h.posZ);
      requestRender();
    };

    controllerRef.current = {
      rig,
      requestRender,
      applyLighting,
      resetCamera,
      focusHotspot,
    };

    const resizeObserver = new ResizeObserver(() => {
      if (!mount || disposed) return;
      const w = mount.clientWidth || 640;
      const h = mount.clientHeight || 480;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      requestRender();
    });
    resizeObserver.observe(mount);

    requestRender();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      resizeObserver.disconnect();
      controls.removeEventListener('change', onControlsChange);
      controls.removeEventListener('start', onControlStart);
      controls.dispose();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      rig.dispose();
      shadowTex.dispose();
      shadowPlane.geometry.dispose();
      (shadowPlane.material as THREE.Material).dispose();
      floorGeo.dispose();
      floorMat.dispose();
      envTarget.dispose();
      renderer.dispose();
      controllerRef.current = null;
    };
    // Only recreate WebGL scene when the underlying product modelKey or uploaded GLB changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeModelKey, glbUrl]);

  // Live variant customization update (material color/metalness/roughness/scale without recreating WebGL)
  useEffect(() => {
    const ctrl = controllerRef.current;
    if (!ctrl?.rig) return;
    applyVariantToRig(ctrl.rig, activeConfig);
    ctrl.requestRender();
  }, [activeConfig]);

  // Exploded view slider sync
  useEffect(() => {
    controllerRef.current?.requestRender();
  }, [explodeFactor, showHotspots]);

  // Lighting preset sync
  useEffect(() => {
    controllerRef.current?.applyLighting(lightingPreset);
  }, [lightingPreset]);

  // Keyboard shortcut 'H' to toggle HUD dock
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.key.toLowerCase() === 'h' && !compact) {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [compact]);

  const handleToggleFullscreen = async () => {
    if (!containerRef.current) return;
    try {
      if (!document.fullscreenElement) {
        await containerRef.current.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // Ignore fullscreen denial in restricted iframes
    }
  };

  const handleHotspotClick = (hs: ProductHotspotDTO) => {
    setActiveHotspot(hs);
    onSelectHotspot?.(hs);
    controllerRef.current?.focusHotspot(hs);
  };

  const handleReset = () => {
    setExplodeFactor(0);
    setActiveHotspot(null);
    onSelectHotspot?.(null);
    controllerRef.current?.resetCamera();
  };

  if (webglFailed) {
    return (
      <div
        className={`relative w-full ${heightClass} rounded-xl border border-[#E4E4E0] bg-[#EFEFEA] overflow-hidden flex flex-col items-center justify-center p-6 text-center`}
      >
        {fallbackImageUrl ? (
          <img
            src={fallbackImageUrl}
            alt={productName}
            referrerPolicy="no-referrer"
            className="max-h-[76%] w-auto object-contain rounded-lg mb-4"
          />
        ) : (
          <ImageIcon className="w-10 h-10 text-[#5A5D5A] mb-3" />
        )}
        <p className="text-sm font-medium text-[#141514]">
          Interactive 3D unavailable on this browser context
        </p>
        <p className="text-xs text-[#5A5D5A] mt-1 max-w-md">
          Showing high-resolution studio photography fallback. All customization, inventory checks, and checkout functions remain fully available.
        </p>
      </div>
    );
  }

  const isDarkStage = lightingPreset === 'dramatic';

  return (
    <div
      ref={containerRef}
      className={`relative w-full ${isFullscreen ? 'h-screen' : heightClass} rounded-xl border border-[#E4E4E0] overflow-hidden select-none ${
        isDarkStage ? 'bg-[#1B1D1C]' : 'bg-[#EFEFEA]'
      }`}
    >
      {/* Isolated WebGL canvas mount container */}
      <div
        ref={canvasMountRef}
        className="w-full h-full cursor-grab active:cursor-grabbing"
        aria-label={`Interactive 3D model of ${productName}. Drag to orbit, scroll to zoom.`}
      />

      {/* Top-Left Minimal Context Spec Bar (No Pill Enclosures, No Pulsating Dots) */}
      <div className="pointer-events-none absolute top-4 left-4 right-4 flex items-start justify-between gap-4">
        <div
          className={`pointer-events-auto px-3 py-1.5 rounded-lg text-xs ${
            isDarkStage
              ? 'bg-[#141514]/85 text-[#F2F2EE] border border-white/15'
              : 'bg-white/90 text-[#141514] border border-[#E4E4E0]'
          }`}
        >
          <span className="font-medium">{productName}</span>
          <span className="mx-2 opacity-40">·</span>
          <span className="font-mono tabular-nums opacity-75">
            {lodLevel} · Interactive 3D
          </span>
        </div>

        {/* Dimensions measurement readout when enabled */}
        {showDimensions && dimensions && (
          <div
            className={`pointer-events-auto px-3 py-2 rounded-lg text-xs font-mono tabular-nums ${
              isDarkStage
                ? 'bg-[#141514]/90 text-[#F2F2EE] border border-white/15'
                : 'bg-white/95 text-[#141514] border border-[#E4E4E0]'
            }`}
          >
            <div>
              W {dimensions.widthMm} mm · H {dimensions.heightMm} mm · D {dimensions.depthMm} mm
            </div>
            <div className="opacity-70 mt-0.5">
              Mass {(dimensions.weightGrams / 1000).toFixed(2)} kg
            </div>
          </div>
        )}
      </div>

      {/* Loading indicator if loading custom uploaded GLB */}
      {loadingProgress < 100 && (
        <div className="absolute inset-0 bg-[#EFEFEA]/90 flex flex-col items-center justify-center z-20">
          <p className="text-sm font-medium text-[#141514]">Loading GLB geometry</p>
          <div className="w-48 h-1.5 bg-[#DFDFD9] rounded-full overflow-hidden mt-3">
            <div
              className="h-full bg-[#1F4E46] transition-all duration-150"
              style={{ width: `${loadingProgress}%` }}
            />
          </div>
          <p className="text-xs font-mono tabular-nums text-[#5A5D5A] mt-2">{loadingProgress}%</p>
        </div>
      )}

      {/* Projected Interactive 3D Hotspot Pins */}
      {showHotspots &&
        projectedPins.map((pin, idx) =>
          pin.visible ? (
            <button
              key={pin.id}
              type="button"
              onClick={() => handleHotspotClick(pin.hotspot)}
              style={{
                transform: `translate(${Math.round(pin.x)}px, ${Math.round(pin.y)}px) translate(-50%, -50%)`,
              }}
              className={`absolute top-0 left-0 z-10 w-7 h-7 rounded-full flex items-center justify-center text-xs font-mono font-medium transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-[#1F4E46] ${
                activeHotspot?.id === pin.id
                  ? 'bg-[#1F4E46] text-white ring-4 ring-[#1F4E46]/25'
                  : 'bg-[#141514] text-white border border-white/80'
              }`}
              title={pin.hotspot.label}
              aria-label={`Inspect ${pin.hotspot.label}`}
            >
              {idx + 1}
            </button>
          ) : null
        )}

      {/* Selected Hotspot Detail Drawer (Anchored cleanly at top-right only when actively inspecting) */}
      {activeHotspot && (
        <div
          className={`absolute top-14 right-4 z-20 w-72 rounded-xl p-4 border shadow-sm ${
            isDarkStage
              ? 'bg-[#1A1C1B] text-[#F2F2EE] border-white/15'
              : 'bg-white text-[#141514] border-[#E4E4E0]'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs opacity-65">
                {activeHotspot.componentCategory}
                {activeHotspot.measurementLabel ? ` · ${activeHotspot.measurementLabel}` : ''}
              </p>
              <h4 className="text-sm font-semibold mt-0.5">{activeHotspot.label}</h4>
            </div>
            <button
              type="button"
              onClick={() => {
                setActiveHotspot(null);
                onSelectHotspot?.(null);
              }}
              className="text-xs opacity-65 hover:opacity-100 px-1.5 py-0.5"
              aria-label="Close annotation"
            >
              Close
            </button>
          </div>
          <p className="text-xs leading-relaxed opacity-80 mt-2">{activeHotspot.description}</p>
          {activeHotspot.materialSpec && (
            <p className="text-[11px] font-mono opacity-65 mt-2.5 pt-2 border-t border-current/10">
              Material: {activeHotspot.materialSpec}
            </p>
          )}
        </div>
      )}

      {/* Collapsible Unified Bottom Control Dock (Zero Viewport Occlusion, No backdrop-filter) */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center max-w-[94%]">
        {isClothingTryOn && !dockCollapsed && (
          <div
            className={`mb-1.5 flex flex-wrap items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl border shadow-sm text-[11px] ${
              isDarkStage
                ? 'bg-[#161817] text-[#F2F2EE] border-white/15'
                : 'bg-white text-[#141514] border-[#E4E4E0]'
            }`}
          >
            <span className="inline-flex items-center gap-1 font-semibold px-1.5 opacity-80">
              <Shirt className="w-3.5 h-3.5 text-[#1F4E46]" />
              <span>3D Try-On:</span>
            </span>

            {TRY_ON_OUTFITS.map((opt) => {
              const isSelected =
                activeModelKey === opt.modelKey &&
                (activeConfig.garmentStyle || opt.garmentStyle) === opt.garmentStyle;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setTryOnModelKey(opt.modelKey);
                    setTryOnConfig((prev) => ({
                      ...prev,
                      garmentStyle: opt.garmentStyle,
                      accentHex: opt.accentHex,
                      trimHex: opt.trimHex,
                      hasShawl: opt.hasShawl,
                    }));
                  }}
                  className={`px-2 py-1 rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    isSelected ? 'bg-[#141514] text-white' : 'hover:bg-black/5 opacity-80'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}

            <span className="h-3.5 w-px bg-current opacity-15" />

            {activeModelKey !== 'netela_shawl' && (
              <button
                type="button"
                onClick={() =>
                  setTryOnConfig((prev) => ({ ...prev, hasShawl: prev.hasShawl === false }))
                }
                className={`px-2 py-1 rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  activeConfig.hasShawl !== false
                    ? 'bg-[#1F4E46] text-white'
                    : 'hover:bg-black/5 opacity-80'
                }`}
              >
                {activeModelKey === 'habesha_mens_kuta'
                  ? `Kuta: ${activeConfig.hasShawl !== false ? 'On' : 'Off'}`
                  : `Shawl: ${activeConfig.hasShawl !== false ? 'On' : 'Off'}`}
              </button>
            )}

            {activeModelKey === 'habesha_mens_kuta' && (
              <button
                type="button"
                onClick={() =>
                  setTryOnConfig((prev) => ({
                    ...prev,
                    garmentStyle:
                      prev.garmentStyle === 'bernos_cloak' ? 'kuta_tunic' : 'bernos_cloak',
                  }))
                }
                className={`px-2 py-1 rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  activeConfig.garmentStyle === 'bernos_cloak'
                    ? 'bg-[#1F4E46] text-white'
                    : 'hover:bg-black/5 opacity-80'
                }`}
              >
                {activeConfig.garmentStyle === 'bernos_cloak' ? 'Bernos: On' : 'Add Bernos'}
              </button>
            )}

            <span className="h-3.5 w-px bg-current opacity-15" />

            <div className="flex items-center gap-1 px-1" title="Change Tibeb weave pattern on 3D model">
              {TIBEB_PRESETS.map((preset) => {
                const selected =
                  activeConfig.accentHex?.toLowerCase() === preset.accentHex.toLowerCase();
                return (
                  <button
                    key={preset.label}
                    type="button"
                    title={`Tibeb: ${preset.label}`}
                    aria-label={`Tibeb ${preset.label}`}
                    onClick={() =>
                      setTryOnConfig((prev) => ({
                        ...prev,
                        accentHex: preset.accentHex,
                        trimHex: preset.trimHex,
                      }))
                    }
                    className={`w-4 h-4 rounded-full border cursor-pointer transition-transform ${
                      selected ? 'scale-125 ring-2 ring-[#1F4E46] border-white' : 'border-black/25'
                    }`}
                    style={{
                      background: `linear-gradient(135deg, ${preset.accentHex} 55%, ${preset.trimHex} 55%)`,
                    }}
                  />
                );
              })}
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={() => setDockCollapsed((c) => !c)}
          className={`mb-1 px-2.5 py-1 rounded-md text-[11px] font-medium flex items-center gap-1 border transition-colors ${
            isDarkStage
              ? 'bg-[#181A19] text-[#E5E7E5] border-white/15 hover:bg-[#232624]'
              : 'bg-white text-[#3F4240] border-[#E4E4E0] hover:bg-[#F5F5F2]'
          }`}
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              <span>Show Controls</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              <span>Hide Controls</span>
            </>
          )}
        </button>

        {!dockCollapsed && (
          <div
            className={`flex flex-wrap items-center justify-center gap-2 px-3 py-2 rounded-xl border shadow-sm ${
              isDarkStage
                ? 'bg-[#161817] text-[#F2F2EE] border-white/15'
                : 'bg-white text-[#141514] border-[#E4E4E0]'
            }`}
          >
            {/* Exploded View Slider */}
            <label className="flex items-center gap-2 px-2 text-xs whitespace-nowrap">
              <Layers className="w-3.5 h-3.5 opacity-70" />
              <span className="opacity-75">Explode</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={explodeFactor}
                onChange={(e) => setExplodeFactor(Number(e.target.value))}
                className="w-20 accent-[#1F4E46] cursor-pointer"
                aria-label="Exploded view separation"
              />
            </label>

            <span className="h-4 w-px bg-current opacity-15 hidden sm:block" />

            {/* Lighting Preset Cycle */}
            <button
              type="button"
              onClick={() =>
                setLightingPreset((prev) =>
                  prev === 'studio' ? 'warm' : prev === 'warm' ? 'dramatic' : 'studio'
                )
              }
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 hover:bg-black/5 whitespace-nowrap shrink-0"
              title="Switch studio lighting environment"
            >
              <Sun className="w-3.5 h-3.5" />
              <span>
                {lightingPreset === 'studio'
                  ? 'Daylight'
                  : lightingPreset === 'warm'
                    ? 'Warm Studio'
                    : 'Dark Rim'}
              </span>
            </button>

            {/* LOD Selector */}
            {!compact && (
              <div className="flex items-center rounded-lg bg-black/5 p-0.5 text-[11px] font-mono">
                {(['LOD0', 'LOD1', 'LOD2'] as LodLevel[]).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setLodLevel(lvl)}
                    className={`px-2 py-1 rounded-md transition-colors whitespace-nowrap ${
                      lodLevel === lvl
                        ? 'bg-[#1F4E46] text-white'
                        : 'opacity-70 hover:opacity-100'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            )}

            {/* Hotspots Toggle */}
            {hotspots.length > 0 && (
              <button
                type="button"
                onClick={() => setShowHotspots((v) => !v)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                  showHotspots ? 'bg-[#1F4E46] text-white' : 'hover:bg-black/5'
                }`}
              >
                <Crosshair className="w-3.5 h-3.5" />
                <span>Hotspots</span>
              </button>
            )}

            {/* Dimensions Toggle */}
            {dimensions && !compact && (
              <button
                type="button"
                onClick={() => setShowDimensions((v) => !v)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                  showDimensions ? 'bg-[#1F4E46] text-white' : 'hover:bg-black/5'
                }`}
              >
                <Ruler className="w-3.5 h-3.5" />
                <span>Dimensions</span>
              </button>
            )}

            {/* Reset & Fullscreen */}
            <button
              type="button"
              onClick={handleReset}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium flex items-center gap-1 hover:bg-black/5 whitespace-nowrap shrink-0"
              title="Reset camera and assembly"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>

            {!compact && (
              <button
                type="button"
                onClick={handleToggleFullscreen}
                className="p-1.5 rounded-lg hover:bg-black/5 shrink-0"
                title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen inspection'}
                aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen inspection'}
              >
                {isFullscreen ? (
                  <Minimize2 className="w-3.5 h-3.5" />
                ) : (
                  <Maximize2 className="w-3.5 h-3.5" />
                )}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
