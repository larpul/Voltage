import { useState } from 'react'
import { useParams, Link } from 'react-router-dom'
import { Card, Row, Col, Badge } from 'react-bootstrap'

/** Extract the first numeric value from a string like "8.5 kW" or "12,800 kWh". */
const parseNumber = (s: string) => Number(s.replace(/[^0-9.]/g, '')) || 0
import Avatar from '@/components/UiElements/Base/Avatars/Avatar'
import { getInstallationById, getCustomerType, phaseConfig, PHASE_STEPS } from '@/components/Dashboards/Solar/installationData'
import AssignAgentDropdown from '@/components/Dashboards/Solar/AssignAgentDropdown'
import MilestonesCard from '@/components/Dashboards/Solar/MilestonesCard'
import HouseViewer3D from '@/components/Dashboards/Solar/HouseViewer3D'
import { downloadInstallationReport } from '@/components/Dashboards/Solar/generateInstallationReport'

const InstallationDetail = () => {
  const { id } = useParams<{ id: string }>()
  const project = getInstallationById(Number(id))
  const [panelCount, setPanelCount] = useState(project?.panelCount ?? 0)

  if (!project) {
    return (
      <div className="text-center py-5">
        <p className="text-muted fs-5">Installation not found.</p>
        <Link to="/" className="btn btn-primary mt-2">
          Back to Dashboard
        </Link>
      </div>
    )
  }

  const phase = phaseConfig[project.phase]
  const progressPct = (phase.step / PHASE_STEPS) * 100

  // Production figures re-scale with panels added/removed in the 3D view.
  const basePanels = project.panelCount
  const ratio = basePanels ? panelCount / basePanels : 1
  const systemKw = parseNumber(project.systemSize) * ratio
  const annualKwh = parseNumber(project.estimatedAnnualOutput) * ratio
  // Plan-set figures that depend on panel count follow the 3D view too.
  const MODULE_SQFT = 21.0
  const arrayArea = panelCount * MODULE_SQFT
  const designSet = (project.designSet ?? []).map((spec) => {
    if (spec.label === 'PV Array Area') return { ...spec, value: `${arrayArea.toFixed(2)} ft²` }
    if (spec.label === 'Roof Covered by PV') {
      const roofArea = parseNumber(project.designSet?.find((s) => s.label === 'Total Roof Area')?.value ?? '')
      return roofArea ? { ...spec, value: `${((arrayArea / roofArea) * 100).toFixed(2)}%` } : spec
    }
    if (spec.label === 'Total Array Weight') return { ...spec, value: `${(panelCount * 47.39 + arrayArea * 0.5).toFixed(2)} lbs` }
    if (spec.label === 'AC System Size') return { ...spec, value: `${(panelCount * 0.32).toFixed(1)} kW AC` }
    if (spec.label === 'AC Output Current') return { ...spec, value: `${(panelCount * 1.33).toFixed(2)} A @ 240 V` }
    return spec
  })
  const techSpecs = project.techSpecs.map((spec) => {
    if (spec.label === 'Panel Count') return { ...spec, value: `${panelCount} panels` }
    if (spec.label === 'DC System Size') return { ...spec, value: `${systemKw.toFixed(1)} kW` }
    if (spec.label === 'Est. Annual Output') return { ...spec, value: `${Math.round(annualKwh).toLocaleString()} kWh` }
    return spec
  })

  return (
    <>
      {/* Header card */}
      <Card className="mb-4">
        <Card.Body>
          <div className="d-flex flex-column flex-md-row align-items-md-center gap-3">
            <Link to="/" className="btn btn-soft-primary btn-sm align-self-start">
              <i className="fi fi-rr-arrow-left me-1"></i> Back
            </Link>
            <button
              type="button"
              className="btn btn-soft-success btn-sm align-self-start"
              onClick={() => downloadInstallationReport(project)}
            >
              <i className="fi fi-rr-download me-1"></i> Download Report
            </button>
            <Avatar size="lg" type="image" src={project.avatar} alt={project.customer} />
            <div className="flex-grow-1">
              <h4 className="fw-bold mb-1">{project.customer}</h4>
              <p className="text-muted fs-13 mb-1">
                <i className="fi fi-rr-marker me-1"></i>{project.address}
              </p>
              <div className="d-flex flex-wrap gap-2 mt-2">
                <Badge bg={`${phase.color}-subtle`} text={phase.color}>
                  {project.phase}
                </Badge>
                <Badge bg="primary" text="white">{getCustomerType(project.id)}</Badge>
                <Badge bg="light" text="dark">{systemKw.toFixed(1)} kW</Badge>
                <Badge bg="light" text="dark">{project.contractValue}</Badge>
              </div>
            </div>
            <div className="d-flex flex-column gap-3 align-self-start align-self-md-center">
              <div style={{ minWidth: 200 }}>
                <div className="d-flex align-items-center justify-content-between mb-1">
                  <span className="fs-12 text-muted">Phase Progress</span>
                  <span className="fs-12 text-muted">{phase.step}/{PHASE_STEPS}</span>
                </div>
                <div className="progress" style={{ height: '8px' }}>
                  <div className={`progress-bar bg-${phase.color}`} style={{ width: `${progressPct}%` }} />
                </div>
              </div>
              <AssignAgentDropdown installation={project} />
            </div>
          </div>
        </Card.Body>
      </Card>

      {/* Home 3D View */}
      <Card className="mb-4">
        <Card.Header className="py-3 d-flex justify-content-between align-items-center">
          <Card.Title className="mb-0">
            <i className="fi fi-rr-home me-2"></i>
            Home 3D View
          </Card.Title>
          <span className="fs-12 text-muted">
            {getCustomerType(project.id)} · {project.roofType} · {project.orientation}
          </span>
        </Card.Header>
        <Card.Body>
          <HouseViewer3D installation={project} onPanelChange={setPanelCount} />
        </Card.Body>
      </Card>

      {/* PV Design Set */}
      {project.designSet && (
        <Card className="mb-4">
          <Card.Header className="py-3 d-flex justify-content-between align-items-center">
            <Card.Title className="mb-0">
              <i className="fi fi-rr-document me-2"></i>
              PV Design Set · Production Notes
            </Card.Title>
            <span className="fs-12 text-muted">From plan set PV-01 – PV-07</span>
          </Card.Header>
          <Card.Body>
            <Row className="g-3">
              {designSet.map((spec) => (
                <Col key={spec.label} xs={6} md={4} xl={3}>
                  <span className="text-muted fs-12 d-block">{spec.label}</span>
                  <span className="fs-13 fw-semibold">{spec.value}</span>
                </Col>
              ))}
            </Row>
          </Card.Body>
        </Card>
      )}

      <Row className="g-3 g-md-4">
        {/* Customer Notes */}
        <Col lg={4}>
          <Card className="h-100">
            <Card.Header className="py-3">
              <Card.Title className="mb-0">
                <i className="fi fi-rr-comment-alt me-2"></i>
                Customer Notes
              </Card.Title>
            </Card.Header>
            <Card.Body>
              <p className="fs-13 lh-lg text-body">{project.customerNotes}</p>
              <hr />
              <Row className="g-2 fs-13">
                <Col xs={6}>
                  <span className="text-muted d-block">Phone</span>
                  <span>{project.phone}</span>
                </Col>
                <Col xs={6}>
                  <span className="text-muted d-block">Email</span>
                  <span className="text-break">{project.email}</span>
                </Col>
                <Col xs={6}>
                  <span className="text-muted d-block">Install Date</span>
                  <span>{project.installDate}</span>
                </Col>
                <Col xs={6}>
                  <span className="text-muted d-block">Warranty</span>
                  <span>{project.warrantyYears} years</span>
                </Col>
              </Row>
            </Card.Body>
          </Card>
        </Col>

        {/* Technical Specs */}
        <Col lg={4}>
          <Card className="h-100">
            <Card.Header className="py-3">
              <Card.Title className="mb-0">
                <i className="fi fi-rr-settings me-2"></i>
                Technical System Specs
              </Card.Title>
            </Card.Header>
            <Card.Body className="p-0">
              <table className="table mb-0">
                <tbody>
                  {techSpecs.map((spec, idx) => (
                    <tr key={idx}>
                      <td className="fs-13 text-muted" style={{ width: '45%' }}>{spec.label}</td>
                      <td className="fs-13 fw-semibold">{spec.value}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card.Body>
          </Card>
        </Col>

        {/* Project History Timeline */}
        <Col lg={4}>
          <Card className="h-100">
            <Card.Header className="py-3">
              <Card.Title className="mb-0">
                <i className="fi fi-rr-time-past me-2"></i>
                Project History
              </Card.Title>
            </Card.Header>
            <Card.Body>
              <div className="timeline">
                {project.history.map((entry, idx) => (
                  <div key={idx} className="timeline-item d-flex gap-3 pb-3">
                    <div className="timeline-marker d-flex flex-column align-items-center">
                      <div className={`rounded-circle bg-${phase.color}-subtle`} style={{ width: 12, height: 12, marginTop: 4 }} />
                      {idx < project.history.length - 1 && (
                        <div className="flex-grow-1 mt-1" style={{ width: 2, background: 'var(--bs-border-color)' }} />
                      )}
                    </div>
                    <div className="flex-grow-1">
                      <span className="fs-12 text-muted d-block">{entry.date}</span>
                      <p className="fs-13 mb-0">{entry.event}</p>
                      <span className="fs-12 text-muted">by {entry.user}</span>
                    </div>
                  </div>
                ))}
              </div>
            </Card.Body>
          </Card>
        </Col>
      </Row>

      {/* Project Milestone Tracker */}
      <Row className="g-3 g-md-4 mt-0">
        <Col xs={12}>
          <MilestonesCard installation={project} />
        </Col>
      </Row>
    </>
  )
}

export default InstallationDetail
