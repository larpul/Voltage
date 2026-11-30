import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import type { Installation } from './installationData'
import { getHomeStyleConfig } from './installationData'
import PowerMetricsOverlay from './PowerMetricsOverlay'
import RoofOutlineView from './RoofOutlineView'
import DesignSidebar, { type DrawTool } from './DesignSidebar'
import SmartRoofPanel, { type RoofProps } from './SmartRoofPanel'
import DownloadMenu from './DownloadMenu'
import { createAerialTexture, createSolarPanelTexture } from './houseTextures'

interface Props {
  installation: Installation
  onPanelChange?: (count: number) => void
}

const isFlatRoof = (roofType: string) => /flat|membrane|tpo/i.test(roofType)

const getAzimuth = (orientation: string) => {
  const match = orientation.match(/(\d+(?:\.\d+)?)\s*°/)
  if (match) return Number(match[1])
  if (/east/i.test(orientation)) return 90
  if (/west/i.test(orientation)) return 270
  return 180
}

/**
 * Architectural 3D view of an installation's home. The house style — Modern,
 * Classic or Ranch — is chosen from the customer type and drives the colors,
 * footprint size, roof pitch and features (terrace, balcony, porch, foundation).
 * Geometry still follows the project's own data: the footprint tracks panel
 * count, the array is rotated to the real compass orientation.
 */
const HouseViewer3D = ({ installation, onPanelChange }: Props) => {
  const mountRef = useRef<HTMLDivElement>(null)
  const [adding, setAdding] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [outline, setOutline] = useState(false)
  const [addedCount, setAddedCount] = useState(0)
  const [removedCount, setRemovedCount] = useState(0)
  const [tab, setTab] = useState<'Site' | 'System'>('Site')
  const [aiState, setAiState] = useState<'idle' | 'processing' | 'done'>('idle')
  const [roofPanelOpen, setRoofPanelOpen] = useState(false)
  const [drawTool, setDrawTool] = useState<DrawTool>('none')
  const [obstructionCount, setObstructionCount] = useState(0)
  const [moveMode, setMoveMode] = useState(false)
  const [exploded, setExploded] = useState(false)
  const [roofProps, setRoofProps] = useState<RoofProps>(() => {
    const cfg = getHomeStyleConfig(installation)
    const flat = isFlatRoof(installation.roofType)
    const dims = installation.roofDims
    const panelCount = Math.min(installation.panelCount, 36)
    const base = 4 + panelCount / 12
    const FT = 7
    const wU = dims ? dims.spanFt / FT : base * cfg.widthScale
    const dU = dims ? dims.lengthFt / FT : base * 0.72 * cfg.depthScale
    const eaveFt = dims ? dims.eaveFt : cfg.wallHeight * FT
    const pitch = flat ? 0 : installation.roofSlopeDeg
      ? Math.tan(THREE.MathUtils.degToRad(installation.roofSlopeDeg))
      : cfg.pitch
    const oh = 0.34
    const halfSpanU = wU / 2 + oh
    const slopeLenU = flat ? 0 : Math.hypot(halfSpanU, halfSpanU * pitch)
    const surface = flat
      ? Math.round((wU + oh * 2) * (dU + oh * 2) * FT * FT)
      : Math.round(2 * halfSpanU * slopeLenU * (dU + oh * 2) * FT * FT)
    return {
      roofType: flat ? 'flat' : 'pitched',
      height: eaveFt.toFixed(1),
      stories: '1',
      roofSurface: String(surface),
      framingType: 'Truss',
      framingSize: '2x6',
      framingSpacing: '16',
    }
  })
  const drawToolRef = useRef<DrawTool>('none')
  const moveModeRef = useRef(false)
  const explodedRef = useRef(false)
  const viewerApiRef = useRef<{
    autoFill: () => void
    clearAdded: () => void
    clearObstructions: () => void
    fitToView: () => void
    captureImage: () => string | null
  } | null>(null)

  const runAISmartRoof = () => {
    setAiState('processing')
    window.setTimeout(() => {
      viewerApiRef.current?.autoFill()
      setAiState('done')
    }, 1500)
  }
  const addModeRef = useRef(false)
  const removeModeRef = useRef(false)
  const addedRef = useRef(0)
  const removedRef = useRef(0)
  const controlsRef = useRef<OrbitControls | null>(null)

  useEffect(() => {
    const mount = mountRef.current
    if (!mount) return

    addedRef.current = 0
    removedRef.current = 0
    setAddedCount(0)
    setRemovedCount(0)

    // --- dimensions derived from this installation's system + style ---
    const cfg = getHomeStyleConfig(installation)
    const panelCount = Math.min(installation.panelCount, 36)
    // When the plan set gives real house dimensions, scale the 3D model to match
    // (1 scene unit ≈ 7 ft). Otherwise fall back to the style-driven footprint.
    const FT_PER_UNIT = 7
    const dims = installation.roofDims
    const base = 4 + panelCount / 12
    const width = dims ? dims.spanFt / FT_PER_UNIT : base * cfg.widthScale
    const depth = dims ? dims.lengthFt / FT_PER_UNIT : base * 0.72 * cfg.depthScale
    // Wall height driven by the SmartRoof panel: height (ft) × stories, converted to scene units
    const heightFt = parseFloat(roofProps.height) || (dims ? dims.eaveFt : cfg.wallHeight * 7)
    const storiesNum = parseFloat(roofProps.stories) || 1
    const wallHeight = (heightFt * storiesNum) / FT_PER_UNIT
    // Roof type override from the SmartRoof panel
    const flatRoof = roofProps.roofType === 'flat'
    // Roof thickness driven by framing size
    const framingThickness: Record<string, number> = { '2x4': 0.08, '2x6': 0.16, '2x8': 0.24, '2x10': 0.32 }
    const roofThickness = framingThickness[roofProps.framingSize] ?? 0.16
    // Roof surface area override: scale the overhang to match the target surface
    const baseSurface = flatRoof
      ? (width + 0.68) * (depth + 0.68) * FT_PER_UNIT * FT_PER_UNIT
      : 2 * (width / 2 + 0.34) * Math.hypot(width / 2 + 0.34, (width / 2 + 0.34) * (flatRoof ? 0 : cfg.pitch)) * (depth + 0.68) * FT_PER_UNIT * FT_PER_UNIT
    const targetSurface = parseFloat(roofProps.roofSurface) || baseSurface
    const surfaceScale = Math.max(0.5, Math.sqrt(targetSurface / baseSurface))
    const pitch = flatRoof
      ? 0
      : installation.roofSlopeDeg
        ? Math.tan(THREE.MathUtils.degToRad(installation.roofSlopeDeg))
        : cfg.pitch
    const overhang = 0.34 * surfaceScale
    const halfSpan = width / 2 + overhang
    const roofRise = flatRoof ? 0 : halfSpan * pitch
    const slopeLength = flatRoof ? 0 : Math.hypot(halfSpan, roofRise)
    const slopeAngle = flatRoof ? 0 : Math.atan2(roofRise, halfSpan)
    const atticRise = flatRoof ? 0 : (width / 2) * pitch
    const maxSpan = Math.max(width, depth)
    const azimuth = getAzimuth(installation.orientation)

    // --- compass: +Z is treated as south ---
    const azRad = THREE.MathUtils.degToRad(azimuth)
    const facing = new THREE.Vector3(Math.sin(azRad), 0, -Math.cos(azRad))
    const frontDir = new THREE.Vector3(Math.cos(azRad), 0, Math.sin(azRad))

    const scene = new THREE.Scene()

    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 500)
    const viewDir = new THREE.Vector3(
      facing.x * 0.95 + frontDir.x * 0.85,
      0.9,
      facing.z * 0.95 + frontDir.z * 0.85,
    ).normalize()
    camera.position.copy(viewDir.multiplyScalar(maxSpan * 2.35))

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    renderer.outputColorSpace = THREE.SRGBColorSpace
    renderer.toneMapping = THREE.ACESFilmicToneMapping
    renderer.toneMappingExposure = 0.95
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = THREE.PCFSoftShadowMap
    renderer.domElement.style.display = 'block'
    mount.appendChild(renderer.domElement)

    // soft studio reflections for glass, metal and panel surfaces
    const pmrem = new THREE.PMREMGenerator(renderer)
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04)
    scene.environment = envRT.texture
    pmrem.dispose()

    // --- textures & materials (style-driven colors) ---
    const panelTexture = createSolarPanelTexture()
    const aerialTexture = createAerialTexture(width, depth)

    const wallMat = new THREE.MeshStandardMaterial({ color: cfg.wallColor, roughness: 0.82, metalness: 0.02 })
    const roofMat = new THREE.MeshStandardMaterial({ color: cfg.roofColor, roughness: 0.5, metalness: 0.08 })
    const roofEdgeMat = new THREE.MeshStandardMaterial({ color: cfg.roofEdgeColor, roughness: 0.55, metalness: 0.08 })
    const panelFrameMat = new THREE.MeshStandardMaterial({ color: '#343a41', roughness: 0.4, metalness: 0.72 })
    const panelMat = new THREE.MeshStandardMaterial({
      map: panelTexture,
      roughness: 0.18,
      metalness: 0.55,
      envMapIntensity: 1.15,
    })
    const glassMat = new THREE.MeshStandardMaterial({
      color: '#1e2c35',
      roughness: 0.07,
      metalness: 0.9,
      envMapIntensity: 1.35,
    })
    const frameMat = new THREE.MeshStandardMaterial({ color: cfg.trimColor, roughness: 0.5, metalness: 0.25 })
    const metalMat = new THREE.MeshStandardMaterial({ color: '#c2c7cc', roughness: 0.2, metalness: 0.95, envMapIntensity: 1.2 })
    const chimneyMat = new THREE.MeshStandardMaterial({ color: cfg.chimneyColor, roughness: 0.85, metalness: 0.03 })
    const foundationMat = cfg.foundationColor
      ? new THREE.MeshStandardMaterial({ color: cfg.foundationColor, roughness: 0.95, metalness: 0.0 })
      : null
    const railGlassMat = new THREE.MeshStandardMaterial({
      color: '#dbe8ef',
      roughness: 0.04,
      metalness: 0.15,
      transparent: true,
      opacity: 0.22,
      envMapIntensity: 1.5,
    })
    const doorMat = new THREE.MeshStandardMaterial({ color: cfg.doorColor, roughness: 0.5, metalness: 0.25 })
    const recessMat = new THREE.MeshStandardMaterial({ color: '#191c20', roughness: 0.9 })
    const groundMat = new THREE.MeshStandardMaterial({ map: aerialTexture, roughness: 0.96, metalness: 0 })

    const house = new THREE.Group()
    const add = (mesh: THREE.Mesh, parent: THREE.Object3D = house) => {
      mesh.castShadow = true
      mesh.receiveShadow = true
      parent.add(mesh)
      return mesh
    }

    // --- site plan & ground ---
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(maxSpan * 16, maxSpan * 16), groundMat)
    ground.rotation.x = -Math.PI / 2
    ground.receiveShadow = true
    house.add(ground)

    // --- walls ---
    const walls = add(new THREE.Mesh(new THREE.BoxGeometry(width, wallHeight, depth), wallMat))
    walls.position.y = wallHeight / 2

    // --- stone foundation skirting (classic style) ---
    if (foundationMat) {
      const foundation = add(new THREE.Mesh(new THREE.BoxGeometry(width + 0.28, 0.42, depth + 0.28), foundationMat))
      foundation.position.y = 0.21
    }

    // --- roof ---
    let mainSlope: THREE.Group | null = null
    let mainSlab: THREE.Mesh | null = null
    let flatSlab: THREE.Mesh | null = null
    if (flatRoof) {
      const slab = add(
        new THREE.Mesh(new THREE.BoxGeometry(width + overhang * 2, 0.3, depth + overhang * 2), roofMat),
      )
      slab.position.y = wallHeight + 0.15
      flatSlab = slab
      const lip = add(
        new THREE.Mesh(new THREE.BoxGeometry(width + overhang * 2, 0.08, depth + overhang * 2), roofEdgeMat),
      )
      lip.position.y = wallHeight + 0.32
      lip.scale.set(1.01, 1, 1.01)
    } else {
      const triangle = new THREE.Shape()
      triangle.moveTo(-width / 2, 0)
      triangle.lineTo(width / 2, 0)
      triangle.lineTo(0, atticRise)
      triangle.closePath()
      const atticGeo = new THREE.ExtrudeGeometry(triangle, { depth, bevelEnabled: false })
      atticGeo.translate(0, wallHeight, -depth / 2)
      add(new THREE.Mesh(atticGeo, wallMat))

      for (const side of [1, -1]) {
        const slope = new THREE.Group()
        slope.position.set((side * halfSpan) / 2, wallHeight + roofRise / 2, 0)
        slope.rotation.z = -side * slopeAngle
        const slab = add(
          new THREE.Mesh(new THREE.BoxGeometry(slopeLength + 0.05, roofThickness, depth + overhang * 2), roofMat),
          slope,
        )
        slab.position.y = 0
        house.add(slope)
        if (side === 1) {
          mainSlope = slope
          mainSlab = slab
        }
      }

      const ridge = add(new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, depth + overhang * 2 + 0.02), roofEdgeMat))
      ridge.position.set(0, wallHeight + roofRise + 0.02, 0)
    }

    // --- exposed rafter tails driven by framing type & spacing ---
    // Truss = closed boxed eave (no tails); Rafter = thin exposed tails; Beam = thick exposed beams
    const ft = roofProps.framingType
    if (ft === 'Rafter' || ft === 'Beam') {
      const isBeam = ft === 'Beam'
      const tailThick = isBeam ? 0.14 : 0.06
      const tailDepth = isBeam ? 0.42 : 0.28
      const tailMat = new THREE.MeshStandardMaterial({ color: cfg.trimColor, roughness: 0.75, metalness: 0.05 })
      const spacingFt = (parseFloat(roofProps.framingSpacing) || 16) / 12
      const spacingUnits = Math.max(0.15, spacingFt / FT_PER_UNIT)
      const eaveY = wallHeight - tailThick / 2
      const span = depth + overhang * 2
      const tailCount = Math.max(3, Math.floor(span / spacingUnits))
      for (let i = 0; i <= tailCount; i++) {
        const z = -span / 2 + (i / tailCount) * span
        for (const side of [1, -1]) {
          const tail = new THREE.Mesh(new THREE.BoxGeometry(tailDepth, tailThick, 0.08), tailMat)
          tail.position.set(side * (width / 2 + overhang - tailDepth / 2), eaveY, z)
          tail.castShadow = true
          house.add(tail)
        }
      }
    }

    // --- lower wing with the entry ---
    // For a plan-set house the lower wing forms the L-shaped footprint from the
    // drawing (front-left, single-story); otherwise it stays as the entry wing.
    const wingW = width * 0.5
    const wingD = dims ? depth * 0.32 : depth * 0.52
    const wingH = dims ? wallHeight * 0.58 : wallHeight * 0.78
    const wingX = dims ? -width * 0.25 : width * 0.21
    const wingBack = depth / 2 - 0.1
    const wingFront = depth / 2 + wingD
    const wingLen = wingFront - wingBack
    const wingFlat = flatRoof || cfg.terrace
    const wingRise = wingFlat ? 0 : wingD * 0.28
    const wingRoofLen = wingLen + overhang
    const wingRoofZ = wingBack + wingRoofLen / 2 - 0.05
    const wingAngle = wingFlat ? 0 : Math.atan2(wingRise, wingRoofLen)

    const wingWalls = add(new THREE.Mesh(new THREE.BoxGeometry(wingW, wingH, wingLen), wallMat))
    wingWalls.position.set(wingX, wingH / 2, wingBack + wingLen / 2)

    const wingRoof = new THREE.Group()
    wingRoof.position.set(wingX, wingFlat ? wingH + roofThickness / 2 : wingH + wingRise / 2, wingRoofZ)
    wingRoof.rotation.x = wingAngle
    const wingSlopeLen = wingFlat ? wingRoofLen : Math.hypot(wingRoofLen, wingRise)
    const wingSlab = add(
      new THREE.Mesh(new THREE.BoxGeometry(wingW + overhang * 2, roofThickness, wingSlopeLen), roofMat),
      wingRoof,
    )
    const wingFascia = add(
      new THREE.Mesh(new THREE.BoxGeometry(wingW + overhang * 2 + 0.02, 0.1, 0.08), roofEdgeMat),
      wingRoof,
    )
    wingFascia.position.set(0, 0, wingSlopeLen / 2 - 0.04)
    house.add(wingRoof)

    // --- glass terrace railing on the flat modern wing roof ---
    if (cfg.terrace) {
      const railH = 0.5
      const rW = wingW + overhang * 2
      const rD = wingSlopeLen
      const railMat = new THREE.MeshStandardMaterial({ color: '#cdd2d6', roughness: 0.3, metalness: 0.6 })
      const frontRail = new THREE.Mesh(new THREE.BoxGeometry(rW, railH, 0.03), railMat)
      frontRail.position.set(0, roofThickness / 2 + railH / 2, rD / 2 - 0.02)
      wingRoof.add(frontRail)
      for (const s of [1, -1]) {
        const sideRail = new THREE.Mesh(new THREE.BoxGeometry(0.03, railH, rD), railMat)
        sideRail.position.set((s * rW) / 2, roofThickness / 2 + railH / 2, 0)
        wingRoof.add(sideRail)
      }
    }

    // --- solar modules ---
    const addPanel = (parent: THREE.Object3D, w: number, h: number, x: number, y: number, z: number) => {
      const group = new THREE.Group()
      group.position.set(x, y, z)
      const frame = add(new THREE.Mesh(new THREE.BoxGeometry(w, 0.045, h), panelFrameMat), group)
      frame.castShadow = true
      const glass = new THREE.Mesh(new THREE.BoxGeometry(w * 0.94, 0.022, h * 0.94), panelMat)
      glass.position.y = 0.028
      group.add(glass)
      parent.add(group)
      return group
    }

    type RoofTarget = {
      parent: THREE.Object3D
      slab: THREE.Mesh
      originX: number
      originZ: number
      cellW: number
      cellD: number
      panelW: number
      panelH: number
      placeY: number
      halfX: number
      halfZ: number
      occupied: Set<string>
    }
    const roofTargets: RoofTarget[] = []
    const slabMeshes: THREE.Mesh[] = []

    type PanelDesc = { group: THREE.Group; target: RoofTarget; key: string; isAdded: boolean }
    const panels: PanelDesc[] = []
    const panelByGroup = new Map<THREE.Object3D, PanelDesc>()
    const registerPanel = (group: THREE.Group, target: RoofTarget, key: string, isAdded: boolean) => {
      const desc = { group, target, key, isAdded }
      panels.push(desc)
      panelByGroup.set(group, desc)
    }

    // When the plan set specifies a column layout, place every panel on the main roof.
    const wingPanelCount = installation.panelCols
      ? 0
      : Math.min(4, Math.max(0, Math.round(panelCount * 0.18)))
    const mainPanelCount = panelCount - wingPanelCount

    if (mainSlope) {
      const gap = 0.06
      // Plan-set arrays use real module proportions (67.8" up-slope × 44.6" across)
      // laid out in the specified columns; otherwise auto-grid from the count.
      const forcedCols = installation.panelCols
      const panelLen = forcedCols ? 5.65 / FT_PER_UNIT : 0.58 // up the slope
      const availableZ = depth + overhang * 2 - 0.5
      const rowsAvailable = THREE.MathUtils.clamp(Math.floor((slopeLength - 0.45) / (panelLen + gap)), 1, 6)
      let rows: number
      let cols: number
      let panelWidth: number
      if (forcedCols) {
        cols = forcedCols
        rows = Math.min(rowsAvailable, Math.ceil(mainPanelCount / cols))
        panelWidth = 3.72 / FT_PER_UNIT
      } else {
        rows = THREE.MathUtils.clamp(Math.round(Math.sqrt(mainPanelCount * 0.55)), 2, rowsAvailable)
        cols = Math.ceil(mainPanelCount / rows)
        const maxCols = Math.max(1, Math.floor((availableZ + gap) / 0.56))
        if (cols > maxCols) {
          cols = maxCols
          rows = Math.min(rowsAvailable, Math.ceil(mainPanelCount / cols))
        }
        panelWidth = Math.min(0.92, (availableZ - gap * (cols - 1)) / cols)
      }
      const rowsLen = rows * panelLen + (rows - 1) * gap
      const colsLen = cols * panelWidth + (cols - 1) * gap
      const startX = -rowsLen / 2 + panelLen / 2
      const startZ = -colsLen / 2 + panelWidth / 2

      const occupied = new Set<string>()
      const placedGroups: THREE.Group[] = []
      let placed = 0
      for (let r = 0; r < rows && placed < mainPanelCount; r++) {
        for (let c = 0; c < cols && placed < mainPanelCount; c++) {
          placedGroups.push(
            addPanel(
              mainSlope,
              panelLen,
              panelWidth,
              startX + r * (panelLen + gap),
              roofThickness / 2 + 0.035,
              startZ + c * (panelWidth + gap),
            ),
          )
          occupied.add(`${r},${c}`)
          placed++
        }
      }
      const mainTarget: RoofTarget = {
        parent: mainSlope,
        slab: mainSlab!,
        originX: startX,
        originZ: startZ,
        cellW: panelLen + gap,
        cellD: panelWidth + gap,
        panelW: panelLen,
        panelH: panelWidth,
        placeY: roofThickness / 2 + 0.035,
        halfX: (slopeLength + 0.05) / 2 - 0.05,
        halfZ: (depth + overhang * 2) / 2 - 0.05,
        occupied,
      }
      roofTargets.push(mainTarget)
      slabMeshes.push(mainSlab!)
      placedGroups.forEach((g, idx) =>
        registerPanel(g, mainTarget, `${Math.floor(idx / cols)},${idx % cols}`, false),
      )
    } else {
      // ballasted array lying flat on the membrane roof
      const gap = 0.06
      const panelLen = 0.62
      const panelWidth = 0.7
      const cols = Math.max(1, Math.floor((depth + overhang * 2 - 0.6) / (panelWidth + gap)))
      const rows = Math.max(1, Math.ceil(mainPanelCount / cols))
      const rowsLen = rows * panelLen + (rows - 1) * gap
      const colsLen = cols * panelWidth + (cols - 1) * gap
      const startX = -rowsLen / 2 + panelLen / 2
      const startZ = -colsLen / 2 + panelWidth / 2
      const occupied = new Set<string>()
      const placedGroups: THREE.Group[] = []
      let placed = 0
      for (let r = 0; r < rows && placed < mainPanelCount; r++) {
        for (let c = 0; c < cols && placed < mainPanelCount; c++) {
          placedGroups.push(
            addPanel(
              house,
              panelLen,
              panelWidth,
              startX + r * (panelLen + gap),
              wallHeight + 0.34,
              startZ + c * (panelWidth + gap),
            ),
          )
          occupied.add(`${r},${c}`)
          placed++
        }
      }
      const flatTarget: RoofTarget = {
        parent: house,
        slab: flatSlab!,
        originX: startX,
        originZ: startZ,
        cellW: panelLen + gap,
        cellD: panelWidth + gap,
        panelW: panelLen,
        panelH: panelWidth,
        placeY: wallHeight + 0.34,
        halfX: (width + overhang * 2) / 2 - 0.05,
        halfZ: (depth + overhang * 2) / 2 - 0.05,
        occupied,
      }
      roofTargets.push(flatTarget)
      slabMeshes.push(flatSlab!)
      placedGroups.forEach((g, idx) =>
        registerPanel(g, flatTarget, `${Math.floor(idx / cols)},${idx % cols}`, false),
      )
    }

    {
      const gap = 0.07
      const panelW = 0.6
      const panelLen = 0.5
      const total = wingPanelCount > 0 ? wingPanelCount * panelW + (wingPanelCount - 1) * gap : 0
      const startX = -total / 2 + panelW / 2
      const occupied = new Set<string>()
      const placedGroups: THREE.Group[] = []
      for (let i = 0; i < wingPanelCount; i++) {
        placedGroups.push(
          addPanel(
            wingRoof,
            panelW,
            panelLen,
            startX + i * (panelW + gap),
            roofThickness / 2 + 0.035,
            -0.08,
          ),
        )
        occupied.add(`${i},0`)
      }
      const wingTarget: RoofTarget = {
        parent: wingRoof,
        slab: wingSlab,
        originX: startX,
        originZ: -0.08,
        cellW: panelW + gap,
        cellD: panelLen + gap,
        panelW,
        panelH: panelLen,
        placeY: roofThickness / 2 + 0.035,
        halfX: (wingW + overhang * 2) / 2 - 0.05,
        halfZ: wingSlopeLen / 2 - 0.05,
        occupied,
      }
      roofTargets.push(wingTarget)
      slabMeshes.push(wingSlab)
      placedGroups.forEach((g, idx) => registerPanel(g, wingTarget, `${idx},0`, false))
    }

    // --- imperative API exposed to the React layer (AI SmartRoof) ---
    const autoFill = () => {
      let placed = 0
      for (const target of roofTargets) {
        if (placed >= 60) break
        const maxI = Math.floor((target.halfX - target.panelW / 2) / target.cellW)
        const maxJ = Math.floor((target.halfZ - target.panelH / 2) / target.cellD)
        for (let i = -maxI; i <= maxI && placed < 60; i++) {
          for (let j = -maxJ; j <= maxJ && placed < 60; j++) {
            const key = `${i},${j}`
            if (target.occupied.has(key)) continue
            const cx = target.originX + i * target.cellW
            const cz = target.originZ + j * target.cellD
            if (Math.abs(cx) + target.panelW / 2 > target.halfX) continue
            if (Math.abs(cz) + target.panelH / 2 > target.halfZ) continue
            target.occupied.add(key)
            const g = addPanel(target.parent, target.panelW, target.panelH, cx, target.placeY, cz)
            registerPanel(g, target, key, true)
            placed++
          }
        }
      }
      if (placed) {
        addedRef.current += placed
        setAddedCount(addedRef.current)
      }
    }
    const clearAdded = () => {
      let removed = 0
      for (let k = panels.length - 1; k >= 0; k--) {
        const p = panels[k]
        if (!p.isAdded) continue
        p.target.occupied.delete(p.key)
        p.group.parent?.remove(p.group)
        p.group.traverse((o) => {
          if (o instanceof THREE.Mesh) o.geometry.dispose()
        })
        panelByGroup.delete(p.group)
        panels.splice(k, 1)
        removed++
      }
      if (removed) {
        addedRef.current = Math.max(0, addedRef.current - removed)
        setAddedCount(addedRef.current)
      }
    }
    const clearObstructions = () => {
      for (const obj of obstructions) {
        scene.remove(obj)
        obj.traverse((o) => {
          if (o instanceof THREE.Mesh) o.geometry.dispose()
        })
      }
      obstructions.length = 0
      clearPreview()
      drawState = null
      setObstructionCount(0)
    }
    // --- explode animation: lift added panels and roof slabs apart ---
    const explodeTargets: { obj: THREE.Object3D; baseY: number; explodeY: number }[] = []
    panels.forEach((p) => {
      explodeTargets.push({
        obj: p.group,
        baseY: p.group.position.y,
        explodeY: p.group.position.y + 1.2,
      })
    })
    slabMeshes.forEach((slab) => {
      explodeTargets.push({
        obj: slab,
        baseY: slab.position.y,
        explodeY: slab.position.y + 0.8,
      })
    })

    const fitToView = () => {
      camera.position.copy(viewDir.clone().multiplyScalar(maxSpan * 2.35))
      controls.target.set(0, wallHeight * 0.78, 0)
      controls.update()
    }
    const captureImage = () => {
      renderer.render(scene, camera)
      return renderer.domElement.toDataURL('image/png')
    }

    viewerApiRef.current = { autoFill, clearAdded, clearObstructions, fitToView, captureImage }

    // --- click-to-add panel placement ---
    const raycaster = new THREE.Raycaster()
    const pointer = new THREE.Vector2()
    const placeFromClick = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect()
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1
      raycaster.setFromCamera(pointer, camera)
      const hits = raycaster.intersectObjects(slabMeshes, false)
      if (!hits.length) return false
      const hit = hits[0]
      const target = roofTargets.find((t) => t.slab === hit.object)
      if (!target) return false
      target.parent.updateWorldMatrix(true, false)
      const local = target.parent.worldToLocal(hit.point.clone())
      const i = Math.round((local.x - target.originX) / target.cellW)
      const j = Math.round((local.z - target.originZ) / target.cellD)
      const cx = target.originX + i * target.cellW
      const cz = target.originZ + j * target.cellD
      if (Math.abs(cx) + target.panelW / 2 > target.halfX) return false
      if (Math.abs(cz) + target.panelH / 2 > target.halfZ) return false
      const key = `${i},${j}`
      if (target.occupied.has(key)) return false
      target.occupied.add(key)
      const g = addPanel(target.parent, target.panelW, target.panelH, cx, target.placeY, cz)
      registerPanel(g, target, key, true)
      return true
    }
    const removeFromClick = (clientX: number, clientY: number): 'added' | 'design' | false => {
      const rect = renderer.domElement.getBoundingClientRect()
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1
      raycaster.setFromCamera(pointer, camera)
      const hits = raycaster.intersectObjects(
        panels.map((p) => p.group),
        true,
      )
      if (!hits.length) return false
      let obj: THREE.Object3D | null = hits[0].object
      let desc = panelByGroup.get(obj)
      while (!desc && obj && obj.parent) {
        obj = obj.parent
        desc = panelByGroup.get(obj)
      }
      if (!desc) return false
      desc.target.occupied.delete(desc.key)
      desc.group.parent?.remove(desc.group)
      desc.group.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose()
      })
      panelByGroup.delete(desc.group)
      panels.splice(panels.indexOf(desc), 1)
      return desc.isAdded ? 'added' : 'design'
    }
    // --- obstruction drawing tools (polygon / rectangle / circle) ---
    const obsMat = new THREE.MeshStandardMaterial({
      color: 0x4b5563,
      transparent: true,
      opacity: 0.85,
      roughness: 0.8,
    })
    const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
    const obstructions: THREE.Object3D[] = []
    let preview: THREE.Object3D | null = null
    let drawState: { start?: THREE.Vector3; points: THREE.Vector3[] } | null = null

    const groundPoint = (clientX: number, clientY: number): THREE.Vector3 | null => {
      const rect = renderer.domElement.getBoundingClientRect()
      pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1
      pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1
      raycaster.setFromCamera(pointer, camera)
      const hit = new THREE.Vector3()
      return raycaster.ray.intersectPlane(groundPlane, hit) ? hit : null
    }
    const clearPreview = () => {
      if (!preview) return
      scene.remove(preview)
      preview.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose()
          const m = o.material
          if (Array.isArray(m)) m.forEach((x) => x.dispose())
          else m.dispose()
        }
      })
      preview = null
    }
    const previewMat = () =>
      new THREE.MeshStandardMaterial({ color: 0x9ca3af, transparent: true, opacity: 0.45, roughness: 0.8 })
    const rectMesh = (a: THREE.Vector3, b: THREE.Vector3, h: number, mat: THREE.Material) => {
      const w = Math.max(0.05, Math.abs(a.x - b.x))
      const d = Math.max(0.05, Math.abs(a.z - b.z))
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)
      m.position.set((a.x + b.x) / 2, h / 2, (a.z + b.z) / 2)
      return m
    }
    const finalize = (obj: THREE.Object3D) => {
      scene.add(obj)
      obstructions.push(obj)
      clearPreview()
      drawState = null
      setObstructionCount(obstructions.length)
    }
    const handleDrawClick = (e: PointerEvent) => {
      const p = groundPoint(e.clientX, e.clientY)
      if (!p) return
      const tool = drawToolRef.current
      if (tool === 'rectangle' || tool === 'circle') {
        if (!drawState || !drawState.start) {
          drawState = { start: p.clone(), points: [] }
        } else {
          const a = drawState.start
          if (tool === 'rectangle') finalize(rectMesh(a, p, 0.6, obsMat))
          else {
            const r = Math.max(0.05, Math.hypot(p.x - a.x, p.z - a.z))
            const cyl = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.6, 24), obsMat)
            cyl.position.set(a.x, 0.3, a.z)
            finalize(cyl)
          }
        }
      } else if (tool === 'polygon') {
        if (!drawState) drawState = { points: [p.clone()] }
        else {
          const last = drawState.points[drawState.points.length - 1]
          if (!last || last.distanceTo(p) > 0.05) drawState.points.push(p.clone())
        }
        clearPreview()
      }
    }
    const handleDrawMove = (e: PointerEvent) => {
      const tool = drawToolRef.current
      if (tool === 'none' || !drawState) {
        clearPreview()
        return
      }
      const p = groundPoint(e.clientX, e.clientY)
      if (!p) return
      clearPreview()
      if ((tool === 'rectangle' || tool === 'circle') && drawState.start) {
        if (tool === 'rectangle') {
          preview = rectMesh(drawState.start, p, 0.6, previewMat())
        } else {
          const r = Math.max(0.05, Math.hypot(p.x - drawState.start.x, p.z - drawState.start.z))
          const cyl = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.6, 24), previewMat())
          cyl.position.set(drawState.start.x, 0.3, drawState.start.z)
          preview = cyl
        }
        scene.add(preview)
      } else if (tool === 'polygon' && drawState.points.length) {
        const shape = new THREE.Shape()
        shape.moveTo(drawState.points[0].x, drawState.points[0].z)
        drawState.points.slice(1).forEach((pt) => shape.lineTo(pt.x, pt.z))
        shape.lineTo(p.x, p.z)
        shape.closePath()
        const mesh = new THREE.Mesh(
          new THREE.ShapeGeometry(shape),
          new THREE.MeshBasicMaterial({ color: 0x9ca3af, transparent: true, opacity: 0.3, side: THREE.DoubleSide }),
        )
        mesh.rotation.x = -Math.PI / 2
        mesh.position.y = 0.02
        preview = mesh
        scene.add(preview)
      }
    }
    const finishPolygon = () => {
      if (drawState?.points.length && drawState.points.length >= 3) {
        const shape = new THREE.Shape()
        shape.moveTo(drawState.points[0].x, drawState.points[0].z)
        drawState.points.slice(1).forEach((pt) => shape.lineTo(pt.x, pt.z))
        shape.closePath()
        const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.6, bevelEnabled: false })
        geo.rotateX(-Math.PI / 2)
        finalize(new THREE.Mesh(geo, obsMat))
      } else {
        clearPreview()
        drawState = null
      }
    }

    const onPointerDown = (e: PointerEvent) => {
      if (drawToolRef.current !== 'none') {
        handleDrawClick(e)
        return
      }
      if (addModeRef.current) {
        if (placeFromClick(e.clientX, e.clientY)) {
          addedRef.current += 1
          setAddedCount(addedRef.current)
        }
      } else if (removeModeRef.current) {
        const kind = removeFromClick(e.clientX, e.clientY)
        if (kind === 'added') {
          addedRef.current = Math.max(0, addedRef.current - 1)
          setAddedCount(addedRef.current)
        } else if (kind === 'design') {
          removedRef.current += 1
          setRemovedCount(removedRef.current)
        }
      }
    }
    renderer.domElement.addEventListener('pointerdown', onPointerDown)
    renderer.domElement.addEventListener('pointermove', handleDrawMove)
    renderer.domElement.addEventListener('dblclick', finishPolygon)

    // --- chimney (pitched roofs only, clear of the array) ---
    if (!flatRoof) {
      const chimneyTop = wallHeight + roofRise + 0.6
      const chimney = add(new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.55, 0.52), chimneyMat))
      chimney.position.set(-width * 0.08, chimneyTop - 0.775, 0)
      const chimneyCap = add(new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.07, 0.6), roofEdgeMat))
      chimneyCap.position.set(chimney.position.x, chimneyTop + 0.035, 0)
    }

    // --- roof dimension labels (billboard sprites that always face the camera) ---
    const labelTextures: THREE.Texture[] = []
    const makeDimLabel = (text: string, x: number, y: number, z: number) => {
      const c = document.createElement('canvas')
      c.width = 256
      c.height = 64
      const ctx = c.getContext('2d')!
      ctx.fillStyle = 'rgba(255,255,255,0.95)'
      ctx.fillRect(0, 0, 256, 64)
      ctx.strokeStyle = '#1a1a1a'
      ctx.lineWidth = 3
      ctx.strokeRect(2, 2, 252, 60)
      ctx.fillStyle = '#1a1a1a'
      ctx.font = 'bold 32px Inter, Arial, sans-serif'
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(text, 128, 34)
      const tex = new THREE.CanvasTexture(c)
      tex.colorSpace = THREE.SRGBColorSpace
      labelTextures.push(tex)
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }))
      s.position.set(x, y, z)
      s.scale.set(1.5, 0.38, 1)
      house.add(s)
    }
    const spanFt = dims ? dims.spanFt : Number((width * FT_PER_UNIT).toFixed(1))
    const lenFt = dims ? dims.lengthFt : Number((depth * FT_PER_UNIT).toFixed(1))
    if (!flatRoof) {
      makeDimLabel(`${lenFt} ft`, 0, wallHeight + roofRise + 0.5, depth / 2 + overhang + 0.1)
      makeDimLabel(`${spanFt} ft`, halfSpan + 0.15, wallHeight + roofRise * 0.5, 0)
    } else {
      makeDimLabel(`${lenFt} ft`, 0, wallHeight + 0.45, depth / 2 + overhang + 0.1)
      makeDimLabel(`${spanFt} ft`, halfSpan + 0.15, wallHeight + 0.4, 0)
    }

    // --- windows ---
    const addWindow = (x: number, y: number, z: number, w: number, h: number, rotY = 0) => {
      const group = new THREE.Group()
      group.position.set(x, y, z)
      group.rotation.y = rotY
      const frame = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, h + 0.12, 0.07), frameMat)
      frame.position.z = 0.005
      const glass = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.09), glassMat)
      glass.position.z = 0.03
      const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.045, h, 0.1), frameMat)
      mullion.position.z = 0.032
      group.add(frame, glass, mullion)
      house.add(group)
    }

    addWindow(width / 2 + 0.03, 1.72, -depth * 0.22, 0.9, 1.15, Math.PI / 2)
    addWindow(width / 2 + 0.03, 1.72, depth * 0.16, 0.9, 1.15, Math.PI / 2)

    // --- balcony on the front-left, with a sliding door behind it ---
    if (cfg.balcony && !dims) {
      const balconyW = width * 0.36
      const balconyD = 0.95
      const balconyX = -width * 0.26
      const balconyY = 1.35
      const balconyFrontZ = depth / 2 + balconyD
      const railH = 0.95

      const balconyFloor = add(new THREE.Mesh(new THREE.BoxGeometry(balconyW, 0.1, balconyD), wallMat))
      balconyFloor.position.set(balconyX, balconyY, depth / 2 + balconyD / 2)

      const slidingDoor = new THREE.Mesh(new THREE.BoxGeometry(balconyW * 0.72, 1.45, 0.08), glassMat)
      slidingDoor.position.set(balconyX, balconyY + 0.82, depth / 2 + 0.04)
      house.add(slidingDoor)
      const slidingFrame = new THREE.Mesh(new THREE.BoxGeometry(balconyW * 0.72 + 0.1, 1.55, 0.06), frameMat)
      slidingFrame.position.set(balconyX, balconyY + 0.82, depth / 2 + 0.015)
      house.add(slidingFrame)

      const postGeo = new THREE.BoxGeometry(0.05, railH, 0.05)
      const postPositions: [number, number][] = [
        [balconyX - balconyW / 2, balconyFrontZ],
        [balconyX, balconyFrontZ],
        [balconyX + balconyW / 2, balconyFrontZ],
        [balconyX - balconyW / 2, depth / 2 + 0.05],
        [balconyX + balconyW / 2, depth / 2 + 0.05],
      ]
      postPositions.forEach(([px, pz]) => {
        const post = add(new THREE.Mesh(postGeo, metalMat))
        post.position.set(px, balconyY + railH / 2, pz)
      })

      const frontRailGlass = new THREE.Mesh(new THREE.BoxGeometry(balconyW - 0.08, railH - 0.16, 0.025), railGlassMat)
      frontRailGlass.position.set(balconyX, balconyY + railH / 2, balconyFrontZ)
      house.add(frontRailGlass)
      for (const side of [1, -1]) {
        const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(0.025, railH - 0.16, balconyD - 0.06), railGlassMat)
        sideGlass.position.set(balconyX + (side * balconyW) / 2, balconyY + railH / 2, depth / 2 + balconyD / 2)
        house.add(sideGlass)
      }

      const handrailFront = add(new THREE.Mesh(new THREE.BoxGeometry(balconyW, 0.05, 0.07), metalMat))
      handrailFront.position.set(balconyX, balconyY + railH, balconyFrontZ)
      for (const side of [1, -1]) {
        const handrailSide = add(new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, balconyD), metalMat))
        handrailSide.position.set(balconyX + (side * balconyW) / 2, balconyY + railH, depth / 2 + balconyD / 2)
      }
    }

    // --- ranch: covered front porch over the entry ---
    if (cfg.porch) {
      const porchW = 1.7
      const porchD = 1.2
      const porchRoof = add(new THREE.Mesh(new THREE.BoxGeometry(porchW, 0.1, porchD), roofMat))
      porchRoof.position.set(wingX, wingH + 0.12, wingFront + porchD / 2)
      for (const sx of [-1, 1]) {
        const post = add(new THREE.Mesh(new THREE.BoxGeometry(0.09, wingH, 0.09), frameMat))
        post.position.set(wingX + (sx * porchW) / 2, wingH / 2, wingFront + porchD - 0.1)
      }
    }

    // --- recessed entry at the base of the wing ---
    const entryZ = wingFront + 0.02
    const recess = new THREE.Mesh(new THREE.BoxGeometry(1.12, 2.1, 0.1), recessMat)
    recess.position.set(wingX, 1.05, entryZ)
    house.add(recess)
    const door = add(new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.98, 0.07), doorMat))
    door.position.set(wingX, 0.99, entryZ + 0.03)
    if (!cfg.porch) {
      const canopy = add(new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.09, 0.55), roofMat))
      canopy.position.set(wingX, 2.02, entryZ + 0.2)
    }

    // rotate the home so the array faces its real compass orientation
    house.rotation.y = THREE.MathUtils.degToRad(90 - azimuth)
    scene.add(house)

    // --- lighting ---
    scene.add(new THREE.HemisphereLight(0xffffff, 0xc8ccd0, 0.55))
    const sun = new THREE.DirectionalLight(0xfff4e2, 1.85)
    sun.position.set(-maxSpan * 1.6, maxSpan * 2.4, maxSpan * 1.1)
    sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048)
    const shadowExtent = maxSpan * 1.5
    sun.shadow.camera.left = -shadowExtent
    sun.shadow.camera.right = shadowExtent
    sun.shadow.camera.top = shadowExtent
    sun.shadow.camera.bottom = -shadowExtent
    sun.shadow.camera.near = 0.5
    sun.shadow.camera.far = maxSpan * 8
    sun.shadow.bias = -0.0004
    sun.shadow.normalBias = 0.02
    scene.add(sun)
    scene.add(sun.target)

    const fill = new THREE.DirectionalLight(0xdfe9ff, 0.3)
    fill.position.set(maxSpan * 1.8, maxSpan * 1.1, -maxSpan * 1.4)
    scene.add(fill)

    // --- controls ---
    const controls = new OrbitControls(camera, renderer.domElement)
    controls.enableDamping = true
    controls.dampingFactor = 0.08
    controls.enablePan = false
    controls.minDistance = maxSpan * 1.75
    controls.maxDistance = maxSpan * 5.5
    controls.minPolarAngle = 0.25
    controls.maxPolarAngle = Math.PI / 2.1
    controls.target.set(0, wallHeight * 0.78, 0)
    controls.autoRotate = !window.matchMedia('(prefers-reduced-motion: reduce)').matches
    controls.autoRotateSpeed = 0.55
    controls.update()
    controls.enabled = !addModeRef.current && !removeModeRef.current
    controlsRef.current = controls

    // --- sizing ---
    const resize = () => {
      const w = mount.clientWidth
      const h = mount.clientHeight
      if (!w || !h) return
      camera.aspect = w / h
      camera.updateProjectionMatrix()
      renderer.setSize(w, h, false)
      renderer.domElement.style.width = '100%'
      renderer.domElement.style.height = '100%'
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(mount)

    let raf = 0
    const animate = () => {
      controls.update()
      // smooth lerp panels toward exploded or original positions
      for (const t of explodeTargets) {
        const target = explodedRef.current ? t.explodeY : t.baseY
        t.obj.position.y += (target - t.obj.position.y) * 0.12
      }
      renderer.render(scene, camera)
      raf = requestAnimationFrame(animate)
    }
    animate()

    return () => {
      cancelAnimationFrame(raf)
      viewerApiRef.current = null
      observer.disconnect()
      controls.dispose()
      renderer.domElement.removeEventListener('pointerdown', onPointerDown)
      renderer.domElement.removeEventListener('pointermove', handleDrawMove)
      renderer.domElement.removeEventListener('dblclick', finishPolygon)
      obsMat.dispose()
      controlsRef.current = null
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose()
          const material = obj.material
          if (Array.isArray(material)) material.forEach((m) => m.dispose())
          else material.dispose()
        }
      })
      panelTexture.dispose()
      aerialTexture.dispose()
      labelTextures.forEach((t) => t.dispose())
      envRT.dispose()
      renderer.dispose()
      if (renderer.domElement.parentNode === mount) mount.removeChild(renderer.domElement)
    }
  }, [installation, roofProps])

  useEffect(() => {
    addModeRef.current = adding
    removeModeRef.current = removing
    drawToolRef.current = drawTool
    if (controlsRef.current) controlsRef.current.enabled = drawTool === 'none' && !adding && !removing
    const canvas = mountRef.current?.querySelector('canvas')
    if (canvas) canvas.style.cursor = drawTool !== 'none' || adding || removing ? 'crosshair' : ''
  }, [adding, removing, drawTool])

  useEffect(() => {
    moveModeRef.current = moveMode
    explodedRef.current = exploded
    if (controlsRef.current) {
      controlsRef.current.enablePan = moveMode
    }
  }, [moveMode, exploded])

  useEffect(() => {
    onPanelChange?.(installation.panelCount + addedCount - removedCount)
  }, [addedCount, removedCount, installation.panelCount, onPanelChange])

  const toolBtn = 'btn btn-sm border-0 d-inline-flex align-items-center justify-content-center'
  const mode = adding ? 'adding' : removing ? 'removing' : ''

  return (
    <div className="position-relative rounded overflow-hidden border" style={{ height: 560 }}>
      <div ref={mountRef} style={{ height: '100%', width: '100%', background: '#0e1116' }} />

      {/* top toolbar */}
      <div
        className="position-absolute top-0 start-0 end-0 d-flex align-items-center gap-1 px-2 py-1"
        style={{ background: 'rgba(18,20,26,0.92)', borderBottom: '1px solid rgba(255,255,255,0.08)' }}
      >
        <button className={`${toolBtn} text-light`} title="Select" style={{ width: 30, background: 'rgba(255,255,255,0.1)' }}>
          <i className="fi fi-rr-mouse-pointer" />
        </button>
        <button
          className={`${toolBtn} ${adding ? 'text-dark' : 'text-light'}`}
          title="Add panel"
          style={{ width: 30, background: adding ? '#f59e0b' : 'rgba(255,255,255,0.06)' }}
          onClick={() => {
            setAdding((v) => !v)
            setRemoving(false)
          }}
        >
          <i className={`fi ${adding ? 'fi-rr-cross' : 'fi-rr-plus'}`} />
        </button>
        <button
          className={`${toolBtn} ${removing ? 'text-white' : 'text-light'}`}
          title="Remove panel"
          style={{ width: 30, background: removing ? '#dc3545' : 'rgba(255,255,255,0.06)' }}
          onClick={() => {
            setRemoving((v) => !v)
            setAdding(false)
          }}
        >
          <i className={`fi ${removing ? 'fi-rr-cross' : 'fi-rr-minus'}`} />
        </button>
        <div className="vr mx-1" style={{ height: 18, background: 'rgba(255,255,255,0.15)' }} />
        {installation.designSet && (
          <button
            className={`${toolBtn} text-light`}
            title="Roof outline"
            style={{ width: 30, background: 'rgba(255,255,255,0.06)' }}
            onClick={() => setOutline(true)}
          >
            <i className="fi fi-rr-grid" />
          </button>
        )}
        <button className={`${toolBtn} text-light`} title="Save" style={{ width: 30, background: 'rgba(255,255,255,0.06)' }}>
          <i className="fi fi-rr-disk" />
        </button>
        <button className={`${toolBtn} text-light`} title="Undo" style={{ width: 30, background: 'rgba(255,255,255,0.06)' }}>
          <i className="fi fi-rr-rotate-left" />
        </button>
        <button className={`${toolBtn} text-light`} title="Redo" style={{ width: 30, background: 'rgba(255,255,255,0.06)' }}>
          <i className="fi fi-rr-rotate-right" />
        </button>
        <DownloadMenu
          onExport={(type) => {
            if (type === 'Image') {
              const url = viewerApiRef.current?.captureImage()
              if (url) {
                const a = document.createElement('a')
                a.href = url
                a.download = `${installation.customerName || 'volt360'}-3d-view.png`
                a.click()
              }
            } else if (type === 'DXF') {
              const blob = new Blob(['0\nSECTION\n2\nENTITIES\n0\nENDSEC\n0\nEOF\n'], { type: 'application/dxf' })
              const url = URL.createObjectURL(blob)
              const a = document.createElement('a')
              a.href = url
              a.download = `${installation.customerName || 'volt360'}-roof.dxf`
              a.click()
              URL.revokeObjectURL(url)
            } else if (type === 'Shade report') {
              const report = `Shade Report\n${'='.repeat(40)}\nSite: ${installation.address}\nPanels: ${installation.panelCount + addedCount - removedCount}\nOrientation: ${installation.orientation}\nRoof slope: ${installation.roofSlopeDeg}°\n`
              const blob = new Blob([report], { type: 'text/plain' })
              const url = URL.createObjectURL(blob)
              const a = document.createElement('a')
              a.href = url
              a.download = `${installation.customerName || 'volt360'}-shade-report.txt`
              a.click()
              URL.revokeObjectURL(url)
            }
          }}
        />
        <button className={`${toolBtn} text-light`} title="Layers" style={{ width: 30, background: 'rgba(255,255,255,0.06)' }}>
          <i className="fi fi-rr-layers" />
        </button>
        <button
          className={`${toolBtn} text-white`}
          title="AI SmartRoof — auto-place the array"
          disabled={aiState === 'processing'}
          style={{
            width: 'auto',
            padding: '0 12px',
            gap: 6,
            background: 'linear-gradient(90deg,#7c3aed,#2563eb)',
          }}
          onClick={runAISmartRoof}
        >
          <i className={`fi ${aiState === 'processing' ? 'fi-rr-spinner' : 'fi-rr-magic'}`} />
          {aiState === 'processing' ? 'Analyzing…' : 'AI SmartRoof'}
        </button>
        <div className="ms-auto d-flex align-items-center gap-2 text-light fs-12">
          <span className="badge bg-secondary bg-opacity-75">{installation.panelCount + addedCount - removedCount} mod</span>
        </div>
      </div>

      {/* left site / system sidebar with flyout tool menus */}
      <DesignSidebar
        tab={tab}
        setTab={setTab}
        aiState={aiState}
        drawTool={drawTool}
        onAISmartRoof={runAISmartRoof}
        onSelectRoof={() => setRoofPanelOpen(true)}
        onSelectTool={(t) => setDrawTool((prev) => (prev === t ? 'none' : t))}
      />

      {roofPanelOpen && (
        <SmartRoofPanel
          onClose={() => setRoofPanelOpen(false)}
          onFitToLIDAR={() => viewerApiRef.current?.fitToView()}
          onEditRoof={() => setRoofPanelOpen(false)}
          onMove={() => setMoveMode((v) => !v)}
          onExplode={() => setExploded((v) => !v)}
          moveActive={moveMode}
          explodeActive={exploded}
          roofProps={roofProps}
          onPropChange={(key, value) => setRoofProps((prev) => ({ ...prev, [key]: value }))}
        />
      )}

      {/* active drawing-tool hint */}
      {drawTool !== 'none' && (
        <div
          className="position-absolute d-flex align-items-center gap-2 px-3 py-2 rounded shadow"
          style={{ top: 46, left: '50%', transform: 'translateX(-50%)', background: '#11151c', color: '#fff', zIndex: 15 }}
        >
          <i className="fi fi-rr-pen text-warning" />
          <span className="fs-13 fw-semibold">
            {drawTool === 'polygon'
              ? 'Click points · double-click to finish'
              : drawTool === 'circle'
                ? 'Click center, then edge'
                : 'Click two corners'}
            {obstructionCount > 0 && ` · ${obstructionCount} drawn`}
          </span>
          <button
            className="btn btn-sm btn-outline-light"
            onClick={() => viewerApiRef.current?.clearObstructions()}
          >
            Clear
          </button>
          <button className="btn btn-sm btn-warning" onClick={() => setDrawTool('none')}>
            Done
          </button>
        </div>
      )}

      {moveMode && (
        <div
          className="position-absolute d-flex align-items-center gap-2 px-3 py-2 rounded shadow"
          style={{ top: 46, left: '50%', transform: 'translateX(-50%)', background: '#11151c', color: '#fff', zIndex: 15 }}
        >
          <i className="fi fi-rr-move text-warning" />
          <span className="fs-13 fw-semibold">Move mode · drag to pan the view</span>
          <button className="btn btn-sm btn-warning" onClick={() => setMoveMode(false)}>
            Done
          </button>
        </div>
      )}

      <PowerMetricsOverlay installation={installation} panelCount={installation.panelCount + addedCount - removedCount} />

      {/* AI SmartRoof — analyzing overlay */}
      {aiState === 'processing' && (
        <div
          className="position-absolute d-flex align-items-center gap-2 px-3 py-2 rounded shadow"
          style={{ left: '50%', bottom: 14, transform: 'translateX(-50%)', background: '#11151c', color: '#fff' }}
        >
          <i className="fi fi-rr-spinner text-warning" />
          <span className="fs-13 fw-semibold">AI SmartRoof analyzing roof…</span>
        </div>
      )}

      {/* AI SmartRoof complete action bar */}
      {aiState === 'done' && (
        <div
          className="position-absolute d-flex align-items-center gap-2 px-3 py-2 rounded shadow"
          style={{ left: '50%', bottom: 14, transform: 'translateX(-50%)', background: '#11151c', color: '#fff' }}
        >
          <i className="fi fi-rr-check-circle text-success" />
          <span className="fs-13 fw-semibold">
            AI SmartRoof complete · {addedCount} panels added
          </span>
          <button className="btn btn-sm btn-outline-light" onClick={() => setAiState('idle')}>
            Edit
          </button>
          <button
            className="btn btn-sm btn-outline-light"
            onClick={() => {
              viewerApiRef.current?.clearAdded()
              setAiState('idle')
            }}
          >
            Delete
          </button>
          <button className="btn btn-sm btn-warning" onClick={() => setAiState('idle')}>
            Keep
          </button>
          <button className="btn btn-sm text-light p-0 px-1" onClick={() => setAiState('idle')} aria-label="Dismiss">
            <i className="fi fi-rr-cross-small" />
          </button>
        </div>
      )}

      {/* bottom-left: map provider + hint */}
      <div className="position-absolute bottom-0 start-0 m-2 d-flex flex-column gap-1">
        <span className="px-2 py-1 rounded small text-dark" style={{ background: 'rgba(255,255,255,0.85)' }}>
          <i className="fi fi-rr-globe me-1" />
          Nearmap · Apr 18, 2026
        </span>
        <span className="px-2 py-1 rounded-pill small text-white" style={{ background: 'rgba(0,0,0,0.55)' }}>
          {mode === 'adding'
            ? 'Click a roof to place a panel'
            : mode === 'removing'
              ? 'Click a panel to remove it'
              : `Drag to rotate · Scroll to zoom${addedCount ? ` · ${addedCount} added` : ''}${
                  removedCount ? ` · ${removedCount} removed` : ''
                }`}
        </span>
      </div>

      {/* bottom-right: navigation cube */}
      <div
        className="position-absolute d-flex flex-column align-items-center justify-content-center rounded shadow"
        style={{ bottom: 14, right: 10, width: 52, height: 52, background: 'rgba(255,255,255,0.92)', color: '#333' }}
      >
        <span className="fw-bold fs-12">TOP</span>
        <div className="d-flex">
          <span className="px-1 small text-muted">S</span>
          <span className="px-1 small text-primary">E</span>
        </div>
      </div>

      {outline && <RoofOutlineView installation={installation} onClose={() => setOutline(false)} />}
    </div>
  )
}

export default HouseViewer3D
