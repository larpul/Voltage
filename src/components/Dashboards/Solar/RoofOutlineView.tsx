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

/**
 * Top-down roof-plan diagram of the PDF's panel layout, shown as an overlay on
 * the 3D house view. Rows follow the plan set's microinverter strings
 * (12 / 12 / 11 modules = 35 panels on Roof 1) with the ridge, eave, compass
 * and array dimensions labelled.
 */
const RoofOutlineView = ({ installation, onClose }: Props) => {
  const strings = parseStrings(installation.designSet)
  const rows = strings.length ? strings : [Math.ceil(installation.panelCount / 3)]
  const total = rows.reduce((a, b) => a + b, 0)

  const W = 440
  const H = 320
  const panelW = 22
  const panelH = 34
  const gap = 2
  const arrayH = rows.length * panelH + (rows.length - 1) * gap
  const roofW = 360
  const roofH = 210
  const roofX = (W - roofW) / 2
  const roofY = 64
  const arrayY = roofY + (roofH - arrayH) / 2

  let panelNo = 0
  const rowEls = rows.map((count, ri) => {
    const rowWidth = count * panelW + (count - 1) * gap
    const startX = (W - rowWidth) / 2
    const y = arrayY + ri * (panelH + gap)
    const cells = Array.from({ length: count }, (_, ci) => {
      panelNo += 1
      const x = startX + ci * (panelW + gap)
      return (
        <g key={ci}>
          <rect
            x={x}
            y={y}
            width={panelW}
            height={panelH}
            rx={1.5}
            fill="#1f3b66"
            stroke="#3d6fb0"
            strokeWidth={0.6}
          />
          <text x={x + panelW / 2} y={y + panelH / 2 + 3} textAnchor="middle" fontSize={8} fill="#cfe0f5">
            {panelNo}
          </text>
        </g>
      )
    })
    return (
      <g key={ri}>
        {cells}
        <text x={roofX + roofW + 8} y={y + panelH / 2 + 3} fontSize={9} fill="#6c757d">
          String {ri + 1} · {count}
        </text>
    </g>
    )
  })

  return (
    <div
      className="position-absolute d-flex align-items-center justify-content-center"
      style={{ inset: 0, background: 'rgba(15,23,42,0.6)', zIndex: 5 }}
    >
      <div className="card shadow" style={{ width: '94%', maxWidth: 560 }}>
        <div className="card-header d-flex justify-content-between align-items-center py-2">
          <span className="fw-semibold fs-13">
            <i className="fi fi-rr-grid me-2" />
            Roof Outline — Panel Layout
          </span>
          <button type="button" className="btn-close btn-sm" onClick={onClose} aria-label="Close" />
        </div>
        <div className="card-body py-2">
          <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ display: 'block' }}>
            {/* title */}
            <text x={roofX} y={20} fontSize={13} fontWeight={700} fill="#212529">
              Roof 1 — PV Array Layout
            </text>
            <text x={roofX} y={36} fontSize={10} fill="#6c757d">
              {total} modules · {installation.systemSize} DC · {slopeLabel(installation)} · {installation.orientation}
            </text>

            {/* roof outline */}
            <rect
              x={roofX}
              y={roofY}
              width={roofW}
              height={roofH}
              rx={3}
              fill="#fbf7ef"
              stroke="#8d6e63"
              strokeWidth={2}
            />
            {/* ridge (top) + eave (bottom) */}
            <line x1={roofX} y1={roofY} x2={roofX + roofW} y2={roofY} stroke="#5d4037" strokeWidth={3} />
            <line x1={roofX} y1={roofY + roofH} x2={roofX + roofW} y2={roofY + roofH} stroke="#a1887f" strokeWidth={1.5} />
            <text x={roofX} y={roofY - 5} fontSize={8} fill="#5d4037" fontWeight={600}>
              RIDGE
            </text>
            <text x={roofX + roofW} y={roofY + roofH + 12} fontSize={8} fill="#a1887f" textAnchor="end">
              EAVE
            </text>

            {/* panels */}
            {rowEls}

            {/* array dimensions from the plan set */}
            <text x={roofX + roofW / 2} y={arrayY - 6} textAnchor="middle" fontSize={9} fill="#0b5394" fontWeight={700}>
              44'-7" (12 modules)
            </text>
            <text
              x={roofX + 6}
              y={roofY + roofH / 2}
              transform={`rotate(-90 ${roofX + 6} ${roofY + roofH / 2})`}
              textAnchor="middle"
              fontSize={9}
              fill="#0b5394"
              fontWeight={700}
            >
              16'-11" (3 rows)
            </text>
            <text x={roofX} y={roofY + roofH + 24} fontSize={8} fill="#6c757d">
              Module 67.8" × 44.6" (portrait) · Roof 2,636.48 ft² · 38° slope
            </text>

            {/* compass */}
            <g transform={`translate(${W - 34}, 40)`}>
              <circle r={18} fill="#fff" stroke="#adb5bd" strokeWidth={1} />
              <line x1={0} y1={-13} x2={0} y2={13} stroke="#ced4da" strokeWidth={1} />
              <line x1={-13} y1={0} x2={13} y2={0} stroke="#ced4da" strokeWidth={1} />
              <polygon points="0,-13 -4,-3 4,-3" fill="#495057" />
              <polygon points="13,0 3,-4 3,4" fill="#e88344" />
              <text x={0} y={-16} textAnchor="middle" fontSize={8} fill="#495057" fontWeight={700}>
                N
              </text>
              <text x={16} y={3} textAnchor="middle" fontSize={8} fill="#e88344" fontWeight={700}>
                E
              </text>
            </g>
          </svg>
        </div>
      </div>
    </div>
  )
}

export default RoofOutlineView
