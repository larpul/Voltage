import * as THREE from 'three'

/**
 * Dark photovoltaic glass with the cell grid etched in, used as the top face of
 * every solar module. Drawn once and shared by all panels.
 */
export const createSolarPanelTexture = () => {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!

  ctx.fillStyle = '#0d1218'
  ctx.fillRect(0, 0, size, size)

  const cells = 6
  const cell = size / cells
  for (let r = 0; r < cells; r++) {
    for (let c = 0; c < cells; c++) {
      const gradient = ctx.createLinearGradient(c * cell, r * cell, (c + 1) * cell, (r + 1) * cell)
      gradient.addColorStop(0, '#1d2733')
      gradient.addColorStop(0.5, '#151d26')
      gradient.addColorStop(1, '#0e141b')
      ctx.fillStyle = gradient
      ctx.fillRect(c * cell + 1, r * cell + 1, cell - 2, cell - 2)
    }
  }

  // thin busbars across each cell
  ctx.strokeStyle = 'rgba(160,180,200,0.16)'
  ctx.lineWidth = 1
  for (let i = 0; i < cells; i++) {
    ctx.beginPath()
    ctx.moveTo(0, i * cell)
    ctx.lineTo(size, i * cell)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(i * cell, 0)
    ctx.lineTo(i * cell, size)
    ctx.stroke()
  }

  // brushed aluminium frame
  ctx.strokeStyle = '#4d545c'
  ctx.lineWidth = 7
  ctx.strokeRect(3.5, 3.5, size - 7, size - 7)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

/**
 * Orange-line architectural site plan drawn on transparent paper, laid under
 * the model so the viewer reads like an architectural rendering.
 */
export const createFloorPlanTexture = (width: number, depth: number) => {
  const size = 1024
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!

  const spanMeters = Math.max(width, depth) * 2.2
  const scale = size / spanMeters
  const cx = size / 2
  const cy = size / 2
  const px = (x: number) => cx + x * scale
  const pz = (z: number) => cy + z * scale

  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'

  const stroke = (color: string, lineWidth: number) => {
    ctx.strokeStyle = color
    ctx.lineWidth = lineWidth
  }
  const line = (x1: number, z1: number, x2: number, z2: number) => {
    ctx.beginPath()
    ctx.moveTo(px(x1), pz(z1))
    ctx.lineTo(px(x2), pz(z2))
    ctx.stroke()
  }
  const rect = (x1: number, z1: number, x2: number, z2: number) => {
    ctx.beginPath()
    ctx.moveTo(px(x1), pz(z1))
    ctx.lineTo(px(x2), pz(z1))
    ctx.lineTo(px(x2), pz(z2))
    ctx.lineTo(px(x1), pz(z2))
    ctx.closePath()
    ctx.stroke()
  }

  const hw = width / 2 + 0.9
  const hd = depth / 2 + 1.1

  // faint planning grid
  stroke('rgba(255,140,0,0.12)', 1.5)
  for (let g = -hw; g <= hw + 0.01; g += 1) line(g, -hd, g, hd)
  for (let g = -hd; g <= hd + 0.01; g += 1) line(-hw, g, hw, g)

  // outer wall, drawn as a double line
  stroke('rgba(255,140,0,0.95)', 4.5)
  rect(-hw, -hd, hw, hd)
  stroke('rgba(255,140,0,0.55)', 2.5)
  rect(-hw + 0.18, -hd + 0.18, hw - 0.18, hd - 0.18)

  // interior partitions
  stroke('rgba(255,140,0,0.8)', 3)
  const splitX = hw * 0.08
  const splitZ = -hd * 0.2
  line(-hw + 0.18, splitZ, splitX, splitZ)
  line(splitX, -hd + 0.18, splitX, splitZ)
  line(splitX, splitZ, splitX, hd - 0.18)
  line(-hw + 0.18, hd * 0.32, -hw * 0.12, hd * 0.32)
  line(-hw * 0.12, hd * 0.32, -hw * 0.12, hd - 0.18)
  line(splitX, hd * 0.4, hw - 0.18, hd * 0.4)

  // door swings
  stroke('rgba(255,140,0,0.65)', 2.5)
  ctx.beginPath()
  ctx.arc(px(splitX), pz(splitZ), 0.62 * scale, Math.PI * 0.5, Math.PI)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(px(-hw * 0.12), pz(hd * 0.32), 0.55 * scale, Math.PI, Math.PI * 1.5)
  ctx.stroke()

  // window openings
  stroke('rgba(255,140,0,1)', 5)
  line(-hw * 0.55, hd, -hw * 0.25, hd)
  line(hw * 0.35, hd, hw * 0.62, hd)
  line(-hw, -hd * 0.55, -hw, -hd * 0.2)
  line(hw, hd * 0.05, hw, hd * 0.38)

  // dimension line with end ticks
  stroke('rgba(255,140,0,0.5)', 2)
  line(-hw, -hd - 0.5, hw, -hd - 0.5)
  line(-hw, -hd - 0.66, -hw, -hd - 0.34)
  line(hw, -hd - 0.66, hw, -hd - 0.34)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return { texture, spanMeters }
}

/**
 * Top-down aerial / satellite-style map used as the ground plane, so the model
 * sits on a property the way it does in a solar design tool. Drawn procedurally:
 * mowed-lawns green lots, grey streets, a driveway and a highlighted parcel.
 */
export const createAerialTexture = (houseW: number, houseD: number) => {
  const size = 1024
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!

  // base ground — mixed lawn tones
  ctx.fillStyle = '#6f8a52'
  ctx.fillRect(0, 0, size, size)
  for (let i = 0; i < 2600; i++) {
    const x = Math.random() * size
    const y = Math.random() * size
    const r = Math.random() * 26 + 6
    const shade = Math.random()
    ctx.fillStyle =
      shade > 0.66 ? 'rgba(122,150,86,0.5)' : shade > 0.33 ? 'rgba(92,120,64,0.5)' : 'rgba(150,165,110,0.4)'
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  }

  // neighbouring lots — slightly different greens
  const lot = (x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c
    ctx.fillRect(x, y, w, h)
  }
  lot(0, 0, size * 0.34, size * 0.4, 'rgba(118,142,82,0.55)')
  lot(size * 0.66, 0, size * 0.34, size * 0.46, 'rgba(104,132,74,0.55)')
  lot(0, size * 0.62, size * 0.4, size * 0.38, 'rgba(126,146,90,0.5)')
  lot(size * 0.6, size * 0.6, size * 0.4, size * 0.4, 'rgba(110,138,78,0.5)')

  // streets along the parcel edges
  ctx.fillStyle = '#9a9a93'
  ctx.fillRect(0, size * 0.4, size, 30)
  ctx.fillRect(size * 0.34, 0, 30, size)
  ctx.fillStyle = 'rgba(255,255,255,0.6)'
  for (let x = 10; x < size; x += 46) ctx.fillRect(x, size * 0.4 + 14, 24, 3)
  for (let y = 10; y < size; y += 46) ctx.fillRect(size * 0.34 + 14, y, 3, 24)

  // the parcel — a brighter lawn with a property outline
  const px = size / 2
  const py = size / 2
  const pw = size * 0.46
  const ph = size * 0.5
  ctx.fillStyle = 'rgba(150,176,110,0.85)'
  ctx.fillRect(px - pw / 2, py - ph / 2, pw, ph)
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'
  ctx.lineWidth = 2
  ctx.strokeRect(px - pw / 2, py - ph / 2, pw, ph)

  // driveway leading to the house footprint
  ctx.fillStyle = '#8b8b84'
  ctx.fillRect(px - size * 0.05, py + ph * 0.18, size * 0.1, ph * 0.34)
  ctx.fillStyle = 'rgba(120,120,116,0.6)'
  for (let y = py + ph * 0.18; y < py + ph * 0.52; y += 14) ctx.fillRect(px - size * 0.05, y, size * 0.1, 2)

  // house footprint ghost (translucent white) at the centre
  const fw = Math.min(pw * 0.5, houseW * 70)
  const fh = Math.min(ph * 0.5, houseD * 70)
  ctx.fillStyle = 'rgba(255,255,255,0.32)'
  ctx.fillRect(px - fw / 2, py - fh / 2, fw, fh)
  ctx.strokeStyle = 'rgba(40,40,40,0.5)'
  ctx.lineWidth = 2
  ctx.strokeRect(px - fw / 2, py - fh / 2, fw, fh)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}
