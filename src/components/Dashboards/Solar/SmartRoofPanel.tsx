const propBtn =
  'btn btn-sm w-100 bg-white border d-flex align-items-center justify-content-center gap-1 text-dark fs-13'
const fieldLabel = 'fs-13 text-dark'
const inputBox =
  'form-control form-control-sm bg-light border-0 text-end text-dark fs-13'

export interface RoofProps {
  roofType: 'pitched' | 'flat'
  height: string
  stories: string
  roofSurface: string
  framingType: string
  framingSize: string
  framingSpacing: string
}

export type RoofPropChange = <K extends keyof RoofProps>(key: K, value: RoofProps[K]) => void

export default function SmartRoofPanel({
  onClose,
  onFitToLIDAR,
  onEditRoof,
  onMove,
  onExplode,
  moveActive,
  explodeActive,
  roofProps,
  onPropChange,
}: {
  onClose: () => void
  onFitToLIDAR?: () => void
  onEditRoof?: () => void
  onMove?: () => void
  onExplode?: () => void
  moveActive?: boolean
  explodeActive?: boolean
  roofProps: RoofProps
  onPropChange: RoofPropChange
}) {
  const { roofType, height, stories, roofSurface, framingType, framingSize, framingSpacing } = roofProps

  return (
    <div
      className="position-absolute bg-white rounded shadow d-flex flex-column"
      style={{ top: 46, right: 8, width: 236, zIndex: 15, maxHeight: 'calc(100% - 60px)', overflow: 'auto' }}
    >
      {/* header */}
      <div className="d-flex align-items-center justify-content-between px-3 py-2 border-bottom">
        <span className="fw-semibold text-dark fs-14">SmartRoof</span>
        <div className="d-flex gap-2 text-muted">
          <button type="button" className="btn btn-sm p-0 lh-1" title="Duplicate">
            <i className="fi fi-rr-copy" />
          </button>
          <button
            type="button"
            className="btn btn-sm p-0 lh-1 text-danger"
            title="Delete"
            onClick={onClose}
          >
            <i className="fi fi-rr-trash" />
          </button>
        </div>
      </div>

      {/* action buttons */}
      <div className="p-2 d-grid gap-1">
        <button type="button" className={propBtn} onClick={onFitToLIDAR}>
          <i className="fi fi-rr-map" /> Fit to LIDAR
        </button>
        <button type="button" className={propBtn} onClick={onEditRoof}>
          <i className="fi fi-rr-edit" /> Edit roof
        </button>
        <button
          type="button"
          className={propBtn}
          onClick={onMove}
          style={moveActive ? { background: '#fde68a', borderColor: '#f59e0b' } : undefined}
        >
          <i className="fi fi-rr-move" /> {moveActive ? 'Stop moving' : 'Move'}
        </button>
        <button
          type="button"
          className={propBtn}
          onClick={onExplode}
          style={explodeActive ? { background: '#fde68a', borderColor: '#f59e0b' } : undefined}
        >
          <i className="fi fi-rr-expand" /> {explodeActive ? 'Collapse' : 'Explode'}
        </button>
      </div>

      {/* roof type */}
      <div className="px-3 py-2 border-top d-flex align-items-center justify-content-between">
        <span className={fieldLabel}>Roof type</span>
        <div className="d-flex border rounded overflow-hidden">
          <button
            type="button"
            onClick={() => onPropChange('roofType', 'pitched')}
            className={`btn btn-sm px-2 ${roofType === 'pitched' ? 'bg-secondary text-white' : 'bg-light text-muted'}`}
            title="Pitched"
          >
            <i className="fi fi-rr-home" />
          </button>
          <button
            type="button"
            onClick={() => onPropChange('roofType', 'flat')}
            className={`btn btn-sm px-2 ${roofType === 'flat' ? 'bg-secondary text-white' : 'bg-light text-muted'}`}
            title="Flat"
          >
            <i className="fi fi-rr-square" />
          </button>
        </div>
      </div>

      {/* height to roof base */}
      <div className="px-3 py-2 border-top d-flex align-items-center justify-content-between">
        <span className={fieldLabel}>Height to roof base</span>
        <div className="d-flex align-items-center" style={{ width: 110 }}>
          <input
            className={inputBox}
            value={height}
            onChange={(e) => onPropChange('height', e.target.value)}
          />
          <span className="badge bg-light text-muted border ms-1 fs-12">ft</span>
        </div>
      </div>

      {/* stories */}
      <div className="px-3 py-2 border-top d-flex align-items-center justify-content-between">
        <span className={fieldLabel}>Stories</span>
        <input
          className={inputBox}
          style={{ width: 110 }}
          value={stories}
          onChange={(e) => onPropChange('stories', e.target.value)}
        />
      </div>

      {/* roof properties */}
      <div className="px-3 py-2 border-top d-flex align-items-center justify-content-between">
        <span className="fw-semibold text-dark fs-13">Roof properties</span>
        <button type="button" className="btn btn-sm p-0 text-muted" title="Edit">
          <i className="fi fi-rr-edit" />
        </button>
      </div>
      <div className="px-3 pb-3">
        {/* Roof surface */}
        <div className="d-flex align-items-center justify-content-between border-bottom py-1">
          <span className="fs-13 text-muted">Roof surface</span>
          <div className="d-flex align-items-center" style={{ width: 110 }}>
            <input
              className={inputBox}
              value={roofSurface}
              onChange={(e) => onPropChange('roofSurface', e.target.value)}
            />
            <span className="badge bg-light text-muted border ms-1 fs-12">ft²</span>
          </div>
        </div>
        {/* Framing type */}
        <div className="d-flex align-items-center justify-content-between border-bottom py-1">
          <span className="fs-13 text-muted">Framing type</span>
          <select
            className="form-select form-select-sm bg-light border-0 text-end text-dark fs-13"
            style={{ width: 110 }}
            value={framingType}
            onChange={(e) => onPropChange('framingType', e.target.value)}
          >
            <option value="Truss">Truss</option>
            <option value="Rafter">Rafter</option>
            <option value="Beam">Beam</option>
          </select>
        </div>
        {/* Framing size */}
        <div className="d-flex align-items-center justify-content-between border-bottom py-1">
          <span className="fs-13 text-muted d-flex align-items-center gap-1">
            Framing size
            <i className="fi fi-rr-info text-muted" style={{ fontSize: 11 }} />
          </span>
          <select
            className="form-select form-select-sm bg-light border-0 text-end text-dark fs-13"
            style={{ width: 110 }}
            value={framingSize}
            onChange={(e) => onPropChange('framingSize', e.target.value)}
          >
            <option value='2x4'>2x4</option>
            <option value='2x6'>2x6</option>
            <option value='2x8'>2x8</option>
            <option value='2x10'>2x10</option>
          </select>
        </div>
        {/* Framing spacing */}
        <div className="d-flex align-items-center justify-content-between border-bottom py-1">
          <span className="fs-13 text-muted d-flex align-items-center gap-1">
            Framing spacing
            <i className="fi fi-rr-info text-muted" style={{ fontSize: 11 }} />
          </span>
          <div className="d-flex align-items-center" style={{ width: 110 }}>
            <input
              className={inputBox}
              value={framingSpacing}
              onChange={(e) => onPropChange('framingSpacing', e.target.value)}
            />
            <span className="badge bg-light text-muted border ms-1 fs-12">in</span>
          </div>
        </div>
      </div>
    </div>
  )
}
