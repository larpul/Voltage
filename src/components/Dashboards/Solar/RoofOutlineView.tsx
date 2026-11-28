import type { Installation } from './installationData'

interface Props {
  installation: Installation
  onClose: () => void
}

/** Parse "12 / 12 / 11 modules" → [12, 12, 11] from the plan-set design data. */
const parseStrings = (designSet?: { label: string; value: string }[]): number[] => {
  const entry = designSet?.find((s) => s.label === 'Microinverter Strings')
  if (!entry) return []
  const nums = entry.value.match(/\d+/g)
  return nums ? nums.map(Number).filter((n) => n > 0) : []
}

const slopeLabel = (i: Installation) =>
  i.roofSlopeDeg ? `${i.roofSlopeDeg}° slope` : i.roofType.replace(/.*,\s*/, '')

const W = 480
const H = 360

/**
 * Top-down roof plan that mirrors the uploaded PV-02 drawing: the real roof
 * footprint with red-hatched fire setbacks, the staggered 12 / 12 / 11 panel
 * array, the roof-access-point marker, the plumbing-vent symbol, the numbered
 * callouts and the vertical "ROOF 1" label.
 */
const RoofOutlineView = ({ installation, onClose }: Props) => {
  const strings = parseStrings(installation.designSet)
  const rows = strings.length ? strings : [Math.ceil(installation.panelCount / 3)]
  const total = rows.reduce((a, b) => a + b, 0)

  // roof footprint (L-shape: main body + lower-left access wing)
  const roofPoly = '130,55 450,55 450,255 300,255 300,315 130,315'

  // panel array on the right portion of the main body
  const ax = 215
  const ay = 70
  const aw = 220
  const ah = 90
  const gap = 1.5
  const colW = (aw - 11 * gap) / 12
  const rowH = (ah - (rows.length - 1) * gap) / rows.length

  let panelNo = 0
  const rowEls = rows.map((count, ri) => {
    const y = ay + ri * (rowH + gap)
    // stagger the short (11-module) row half a panel to the right, as drawn
    const offsetX = count < Math.max(...rows) ? colW * 0.5 : 0
    const startX = ax + offsetX
    const cells = Array.from({ length: count }, (_, ci) => {
      panelNo += 1
      const x = startX + ci * (colW + gap)
      return (
        <g key={ci}>
          <rect
            x={x}
            y={y}
            width={colW}
            height={rowH}
            rx={1}
            fill="#1f3b66"
            stroke="#3d6fb0"
            strokeWidth={0.5}
          />
          <text x={x + colW / 2} y={y + rowH / 2 + 3} textAnchor="middle" fontSize={7} fill="#cfe0f5">
            {panelNo}
          </text>
        </g>
      )
    })
    return (
      <g key={ri}>
        {cells}
        <text x={ax + aw + 6} y={y + rowH / 2 + 3} fontSize={8} fill="#6c757d">
          String {ri + 1} · {count}
        </text>
      </g>
    )
  })

  // numbered callouts that match the plan drawing
  const callouts: [number, number, number][] = [
    [1, ax, ay + ah], // lower-left of array
    [2, ax - 2, ay + ah / 2], // left edge of array
    [3, ax + 12, ay + ah], // bottom-left of grid
    [4, 250, ay + ah + 10], // plumbing vent below array
    [5, 440, 248],
    [6, 425, 258],
    [7, 445, 232],
    [8, 432, 252],
  ]
  const calloutEls = callouts.map(([n, cx, cy]) => (
    <g key={n}>
      <circle cx={cx} cy={cy} r={8.5} fill="#fff" stroke="#d94a4a" strokeWidth={1.6} />
      <text x={cx} y={cy + 3.2} textAnchor="middle" fontSize={9} fill="#d94a4a" fontWeight={700}>
        {n}
      </text>
    </g>
  ))

  return (
    <div
      className="position-absolute d-flex align-items-center justify-content-center"
      style={{ inset: 0, background: 'rgba(15,23,42,0.6)', zIndex: 5 }}
    >
      <div className="card shadow" style={{ width: '94%', maxWidth: 600 }}>
        <div className="card-header d-flex justify-content-between align-items-center py-2">
          <span className="fw-semibold fs-13">
            <i className="fi fi-rr-grid me-2" />
            Roof Outline — Panel Layout
          </span>
          <button type="button" className="btn-close btn-sm" onClick={onClose} aria-label="Close" />
        </div>
        <div className="card-body py-2">
          <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block' }}>
            <defs>
              <pattern id="setback" patternUnits="userSpaceOnUse" width="6" height="6" patternTransform="rotate(45)">
                <line x1="0" y1="0" x2="0" y2="6" stroke="#d94a4a" strokeWidth={1.4} opacity={0.5} />
              </pattern>
            </defs>

            {/* title */}
            <text x={135} y={22} fontSize={13} fontWeight={700} fill="#212529">
              Roof 1 — PV Array Layout
            </text>
            <text x={135} y={38} fontSize={10} fill="#6c757d">
              {total} modules · {installation.systemSize} DC · {slopeLabel(installation)} · {installation.orientation}
            </text>

            {/* compass */}
            <g transform="translate(70, 28)">
              <circle r={15} fill="#fff" stroke="#adb5bd" strokeWidth={1} />
              <line x1={0} y1={-11} x2={0} y2={11} stroke="#ced4da" strokeWidth={1} />
              <line x1={-11} y1={0} x2={11} y2={0} stroke="#ced4da" strokeWidth={1} />
              <polygon points="0,-11 -3,-3 3,-3" fill="#495057" />
              <polygon points="11,0 3,-3 3,3" fill="#e88344" />
              <text x={0} y={-14} textAnchor="middle" fontSize={7} fill="#495057" fontWeight={700}>
                N
              </text>
              <text x={14} y={3} textAnchor="middle" fontSize={7} fill="#e88344" fontWeight={700}>
                E
              </text>
            </g>

            {/* roof footprint */}
            <polygon points={roofPoly} fill="#fff" stroke="#333" strokeWidth={1.6} />

            {/* red-hatched fire setbacks along the roof edges (≈3' pathways) */}
            <rect x={130} y={55} width={320} height={12} fill="url(#setback)" />
            <rect x={130} y={243} width={320} height={12} fill="url(#setback)" />
            <rect x={130} y={55} width={12} height={200} fill="url(#setback)" />
            <rect x={438} y={55} width={12} height={200} fill="url(#setback)" />
            {/* lower-left access wing is a restricted / setback zone */}
            <rect x={130} y={255} width={170} height={60} fill="url(#setback)" />

            {/* ridge + eave labels */}
            <text x={135} y={50} fontSize={8} fill="#5d4037" fontWeight={600}>
              RIDGE
            </text>
            <text x={445} y={252} fontSize={8} fill="#a1887f" textAnchor="end">
              EAVE
            </text>

            {/* plumbing vent (callout 4 target) */}
            <g transform="translate(250, 170)">
              <circle r={7} fill="url(#setback)" stroke="#d94a4a" strokeWidth={1} />
              <line x1={-7} y1={0} x2={7} y2={0} stroke="#d94a4a" strokeWidth={1} />
              <line x1={0} y1={-7} x2={0} y2={7} stroke="#d94a4a" strokeWidth={1} />
            </g>

            {/* panel array */}
            <rect x={ax} y={ay} width={aw} height={ah} fill="#fff" stroke="#0b5394" strokeWidth={1} />
            {rowEls}

            {/* array dimensions */}
            <text x={ax + aw / 2} y={ay - 5} textAnchor="middle" fontSize={9} fill="#0b5394" fontWeight={700}>
              44'-7" (12 modules)
            </text>
            <text
              x={ax - 6}
              y={ay + ah / 2}
              transform={`rotate(-90 ${ax - 6} ${ay + ah / 2})`}
              textAnchor="middle"
              fontSize={9}
              fill="#0b5394"
              fontWeight={700}
            >
              16'-11" (3 rows)
            </text>

            {/* roof access point */}
            <circle cx={170} cy={290} r={5} fill="#222" />
            <line x1={175} y1={290} x2={118} y2={290} stroke="#222" strokeWidth={0.8} />
            <text x={116} y={287} textAnchor="end" fontSize={8} fill="#222" fontWeight={600}>
              ROOF ACCESS
            </text>
            <text x={116} y={296} textAnchor="end" fontSize={8} fill="#222" fontWeight={600}>
              POINT
            </text>

            {/* numbered callouts */}
            {calloutEls}

            {/* vertical ROOF 1 label with arrow */}
            <text
              x={466}
              y={150}
              transform="rotate(90 466 150)"
              textAnchor="middle"
              fontSize={11}
              fill="#333"
              fontWeight={700}
            >
              ROOF 1
            </text>
            <line x1={466} y1={178} x2={466} y2={196} stroke="#333" strokeWidth={1.2} />
            <polygon points="466,200 462,192 470,192" fill="#333" />

            {/* footer note */}
            <text x={135} y={338} fontSize={8} fill="#6c757d">
              Module 67.8" × 44.6" (portrait) · Roof 2,636.48 ft² · 27.88% covered · Setbacks per IRC R324
            </text>
          </svg>
        </div>
      </div>
    </div>
  )
}

export default RoofOutlineView
