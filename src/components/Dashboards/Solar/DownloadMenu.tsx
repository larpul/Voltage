import { useState } from 'react'

type ExportItem = {
  icon: string
  label: string
  disabled?: boolean
}

const items: ExportItem[] = [
  { icon: 'fi-rr-document', label: 'DXF' },
  { icon: 'fi-rr-picture', label: 'Image' },
  { icon: 'fi-rr-sun, fi-rr-cloud', label: 'Shade report' },
  { icon: 'fi-rr-chart-bar', label: 'Production data', disabled: true },
  { icon: 'fi-rr-chart-bar', label: 'Bill of Materials', disabled: true },
]

export default function DownloadMenu({ onExport }: { onExport: (type: string) => void }) {
  const [open, setOpen] = useState(false)

  return (
    <div className="position-relative">
      <button
        className="btn btn-sm border-0 d-inline-flex align-items-center justify-content-center text-light"
        title="Download"
        style={{ width: 'auto', padding: '0 6px', gap: 2, background: open ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.06)' }}
        onClick={() => setOpen((v) => !v)}
      >
        <i className="fi fi-rr-download" />
        <i className="fi fi-rr-angle-small-down" style={{ fontSize: 10 }} />
      </button>
      {open && (
        <>
          <div
            className="position-fixed start-0 top-0 w-100 h-100"
            style={{ zIndex: 14 }}
            onClick={() => setOpen(false)}
          />
          <div
            className="position-absolute bg-white rounded shadow border-0"
            style={{ top: '100%', left: 0, minWidth: 200, zIndex: 20, marginTop: 2 }}
          >
            {items.map((item) => (
              <button
                key={item.label}
                type="button"
                disabled={item.disabled}
                className="btn btn-sm w-100 d-flex align-items-center gap-2 rounded-0 border-0 text-start"
                style={{
                  color: item.disabled ? '#bdbdbd' : '#1a1a1a',
                  cursor: item.disabled ? 'not-allowed' : 'pointer',
                }}
                onClick={() => {
                  if (!item.disabled) {
                    onExport(item.label)
                    setOpen(false)
                  }
                }}
              >
                <i className={`fi ${item.icon}`} />
                <span className="fs-13">{item.label}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
