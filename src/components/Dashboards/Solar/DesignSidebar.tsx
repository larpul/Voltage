import { useState } from 'react'

export type DrawTool = 'none' | 'rectangle' | 'circle' | 'polygon'

type SubItem = {
  icon: string
  label: string
  key?: string
  ai?: boolean
  action?: 'smartRoof' | 'selectRoof' | 'tool' | 'none'
  tool?: Exclude<DrawTool, 'none'>
}

type MenuItem = {
  icon: string
  label: string
  sub: SubItem[]
}

const siteMenu: MenuItem[] = [
  {
    icon: 'fi-rr-home',
    label: 'Roof',
    sub: [
      { icon: 'fi-rr-magic', label: 'AI SmartRoof', ai: true, action: 'smartRoof' },
      { icon: 'fi-rr-home', label: 'SmartRoof pitched', key: 'R', action: 'selectRoof' },
      { icon: 'fi-rr-square', label: 'SmartRoof flat', action: 'selectRoof' },
      { icon: 'fi-rr-magic', label: 'AI Roof faces', ai: true, action: 'smartRoof' },
      { icon: 'fi-rr-home', label: 'Roof face', key: 'F', action: 'selectRoof' },
    ],
  },
  {
    icon: 'fi-rr-cube',
    label: 'Obstructions',
    sub: [
      { icon: 'fi-rr-magic', label: 'AI obstructions', ai: true },
      { icon: 'fi-rr-shapes', label: 'Polygon', key: 'Q', action: 'tool', tool: 'polygon' },
      { icon: 'fi-rr-square', label: 'Rectangle', key: 'W', action: 'tool', tool: 'rectangle' },
      { icon: 'fi-rr-circle', label: 'Circle', key: 'E', action: 'tool', tool: 'circle' },
    ],
  },
  {
    icon: 'fi-rr-tree',
    label: 'Trees',
    sub: [
      { icon: 'fi-rr-magic', label: 'AI Trees', ai: true },
      { icon: 'fi-rr-tree', label: 'Manual trees', key: 'T' },
    ],
  },
  {
    icon: 'fi-rr-square-plus',
    label: 'Components',
    sub: [
      { icon: 'fi-rr-circle', label: 'Gas meter' },
      { icon: 'fi-rr-map', label: 'Street marker' },
      { icon: 'fi-rr-pen', label: 'Draw property lines' },
    ],
  },
]

const systemMenu: MenuItem[] = [
  {
    icon: 'fi-rr-walk',
    label: 'Fire pathways',
    sub: [
      { icon: 'fi-rr-magic', label: 'Auto place fire pathways', ai: true },
      { icon: 'fi-rr-walk', label: 'Draw fire pathways' },
    ],
  },
  {
    icon: 'fi-rr-edit',
    label: 'AutoDesigner',
    sub: [{ icon: 'fi-rr-magic', label: 'Auto place panels', ai: true, action: 'smartRoof' }],
  },
  {
    icon: 'fi-rr-grid',
    label: 'Panels',
    sub: [
      { icon: 'fi-rr-grid', label: 'Modules', key: 'M' },
      { icon: 'fi-rr-mountain', label: 'Ground mounts', key: 'P' },
    ],
  },
  {
    icon: 'fi-rr-square-plus',
    label: 'Components',
    sub: [
      { icon: 'fi-rr-bolt', label: 'Inverter', key: 'V' },
      { icon: 'fi-rr-square', label: 'Combiner', key: 'B' },
      { icon: 'fi-rr-square', label: 'Load center' },
      { icon: 'fi-rr-square', label: 'Main service panel' },
      { icon: 'fi-rr-circle', label: 'Meter' },
      { icon: 'fi-rr-square', label: 'Meter-main' },
      { icon: 'fi-rr-bolt', label: 'Disconnect' },
      { icon: 'fi-rr-bolt', label: 'Main service disconnect' },
      { icon: 'fi-rr-square', label: 'Racking' },
      { icon: 'fi-rr-grid', label: 'Configure existing' },
    ],
  },
  {
    icon: 'fi-rr-link',
    label: 'String / connect',
    sub: [
      { icon: 'fi-rr-magic', label: 'AutoStringer', ai: true },
      { icon: 'fi-rr-link', label: 'Manual string', key: 'C' },
    ],
  },
]

const rowBtn =
  'btn btn-sm w-100 d-flex align-items-center justify-content-between text-start text-dark rounded-0 border-0'

function FlyoutItem({
  item,
  onAction,
  active,
}: {
  item: SubItem
  onAction: (a: SubItem['action'], tool?: Exclude<DrawTool, 'none'>) => void
  active: boolean
}) {
  return (
    <button
      type="button"
      onClick={() => onAction(item.action, item.tool)}
      className={`${rowBtn} px-2 py-1`}
      style={{ minHeight: 30, background: active ? '#fde68a' : 'transparent' }}
    >
      <span className="d-flex align-items-center gap-2">
        <i className={`fi ${item.icon} text-dark`} />
        <span className="fs-13">{item.label}</span>
      </span>
      {item.key && (
        <span className="badge bg-light text-dark border fs-12 fw-normal px-1">{item.key}</span>
      )}
    </button>
  )
}

export default function DesignSidebar({
  tab,
  setTab,
  aiState,
  drawTool,
  onAISmartRoof,
  onSelectRoof,
  onSelectTool,
}: {
  tab: 'Site' | 'System'
  setTab: (t: 'Site' | 'System') => void
  aiState: 'idle' | 'processing' | 'done'
  drawTool: DrawTool
  onAISmartRoof: () => void
  onSelectRoof: () => void
  onSelectTool: (t: Exclude<DrawTool, 'none'>) => void
}) {
  const [open, setOpen] = useState<string | null>(null)
  const menu = tab === 'Site' ? siteMenu : systemMenu

  const handleAction = (a: SubItem['action'], tool?: Exclude<DrawTool, 'none'>) => {
    setOpen(null)
    if (a === 'smartRoof') onAISmartRoof()
    else if (a === 'selectRoof') onSelectRoof()
    else if (a === 'tool' && tool) onSelectTool(tool)
  }

  return (
    <div
      className="position-absolute d-flex flex-column bg-white rounded shadow"
      style={{ top: 46, left: 8, width: 168, zIndex: 15 }}
      onMouseLeave={() => setOpen(null)}
    >
      <div className="d-flex border-bottom">
        {(['Site', 'System'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => {
              setTab(t)
              setOpen(null)
            }}
            className={`btn btn-sm flex-fill rounded-0 border-0 ${
              tab === t ? 'bg-white fw-semibold' : 'bg-light text-muted'
            }`}
            style={{ borderBottom: tab === t ? '2px solid #f59e0b' : 'none' }}
          >
            {t}
          </button>
        ))}
      </div>

      <div className="p-1 d-flex flex-column">
        {menu.map((row) => (
          <div
            key={row.label}
            className="position-relative"
            onMouseEnter={() => setOpen(row.label)}
          >
            <button
              type="button"
              className={`${rowBtn} px-2`}
              style={{
                minHeight: 32,
                background: open === row.label ? '#e9ecef' : 'transparent',
              }}
            >
              <span className="d-flex align-items-center gap-2">
                <i className={`fi ${row.icon} text-muted`} />
                {row.label}
              </span>
              <i className="fi fi-rr-angle-small-right text-muted" />
            </button>

            {open === row.label && (
              <div
                className="position-absolute bg-white border rounded shadow"
                style={{ left: '100%', top: -1, minWidth: 210, zIndex: 20 }}
              >
                {row.sub.map((s) => (
                  <FlyoutItem
                    key={s.label}
                    item={s}
                    onAction={handleAction}
                    active={!!s.tool && drawTool === s.tool}
                  />
                ))}
              </div>
            )}
          </div>
        ))}
      </div>

      {aiState === 'processing' && (
        <div className="border-top px-2 py-1 d-flex align-items-center gap-1 text-muted fs-12">
          <i className="fi fi-rr-spinner" />
          analyzing…
        </div>
      )}
    </div>
  )
}
