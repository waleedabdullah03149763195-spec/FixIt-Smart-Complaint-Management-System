import { logoutUser } from '../services/authService'
import { useState, useEffect } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ClipboardCheck,
  ClipboardList,
  Clock,
  FileText,
  History,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Mail,
  MapPin,
  Menu,
  MessageSquarePlus,
  Phone,
  PlayCircle,
  ShieldAlert,
  User,
  Wrench,
  X,
  ZoomIn,
} from 'lucide-react'
import { getTaskById, updateTaskStatus } from '../services/taskService'
import './TaskDetails.css'
import { useAuth } from '../context/AuthContext'

// Generate clean inline SVG diagnostic image previews (no external URL dependencies)
const makeDiagnosticSvg = (label, subtitle, accentColor) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="360" viewBox="0 0 600 360">
      <rect width="600" height="360" fill="#0f172a"/>
      <rect x="24" y="24" width="552" height="312" rx="14" fill="#1e293b" stroke="${accentColor}" stroke-width="2" stroke-dasharray="8 6"/>
      <circle cx="300" cy="145" r="44" fill="${accentColor}" fill-opacity="0.2" stroke="${accentColor}" stroke-width="2"/>
      <path d="M282 145h36M300 127v36" stroke="${accentColor}" stroke-width="4" stroke-linecap="round"/>
      <text x="300" y="228" fill="#f8fafc" font-family="sans-serif" font-size="22" font-weight="700" text-anchor="middle">${label}</text>
      <text x="300" y="260" fill="#94a3b8" font-family="sans-serif" font-size="15" text-anchor="middle">${subtitle}</text>
    </svg>`
  )}`

// ============================================================================
// Mock Technician Tasks Store
// ============================================================================

const INITIAL_TASK_DETAILS_MAP = {
  'CMP-1052': {
    id: 'CMP-1052',
    title: 'Main Distribution Panel Tripping in Science Lab',
    description:
      'Main circuit breaker #4 trips immediately whenever the fume hood exhaust motors and lab bench power strips run at the same time. Students reported a brief burnt-insulation smell near the lower busbar enclosure.',
    priority: 'Urgent',
    status: 'Pending',
    department: 'Electrical & Power Systems',
    building: 'Science Complex Block C',
    roomLocation: 'Basement Utility Panel 2 (Adjacent Lab C-04)',
    assignedDate: '2026-12-01',
    displayAssignedDate: 'Dec 01, 2026 • 09:15 AM',
    contact: {
      name: 'Jordan Lee',
      role: 'Lab Teaching Assistant (Student ID: STU-2024-7712)',
      email: 'jordan.lee@campus.edu',
      phone: '+1 (555) 401-2219',
    },
    adminInstructions:
      'Lock out & tag out Feeder B before opening the sub-panel door. Coordinate with Science Complex safety officer if power shutdown exceeds 20 minutes.',
    images: [
      {
        id: 'img-1',
        title: 'Tripped Breaker #4 Switch Position',
        caption: 'Submitted by Jordan Lee • 09:08 AM',
        src: makeDiagnosticSvg('Panel Board — Breaker #4', 'Thermal overload trip indicator active', '#ef4444'),
      },
      {
        id: 'img-2',
        title: 'Fume Hood Load Circuit Label',
        caption: 'Submitted by Jordan Lee • 09:09 AM',
        src: makeDiagnosticSvg('Sub-Feeder Directory', 'Circuit 4: Lab Hoods & Bench Outlets', '#3b82f6'),
      },
    ],
    notes: [
      {
        id: 'note-1',
        author: 'Admin Dispatch (Dr. Eleanor Vance)',
        timestamp: 'Dec 01, 2026 • 09:15 AM',
        text: 'Marked high-priority campus safety ticket; spare 40A thermal-magnetic breakers available in Central Store Bay 3.',
      },
    ],
    timeline: [
      {
        id: 'tl-1',
        title: 'Complaint Submitted by Jordan Lee',
        desc: 'Logged urgent electrical hazard in Science Complex Block C.',
        time: 'Dec 01, 2026 • 09:08 AM',
        tone: 'info',
      },
      {
        id: 'tl-2',
        title: 'Assigned to Marcus Sterling (TECH-101)',
        desc: 'Dispatched with lock-out / tag-out safety instructions.',
        time: 'Dec 01, 2026 • 09:15 AM',
        tone: 'warn',
      },
    ],
    workSummary: '',
    completionRemarks: '',
    completionDate: '2026-12-01',
  },
  'CMP-1048': {
    id: 'CMP-1048',
    title: 'Faulty AC Cooling Compressor in Computer Lab 3',
    description:
      'Ambient room temperature climbed to 29°C during morning lab classes. Wall thermostat accepts setpoints, but the outdoor condenser fan stalls 5 minutes after compressor engagement.',
    priority: 'High',
    status: 'In Progress',
    department: 'Electrical & Power Systems',
    building: 'Academic Complex',
    roomLocation: '3rd Floor, Computer Lab Room 302',
    assignedDate: '2026-12-01',
    displayAssignedDate: 'Dec 01, 2026 • 08:30 AM',
    contact: {
      name: 'Alex Morgan',
      role: 'CS Undergraduate (Student ID: STU-2024-8842)',
      email: 'alex.morgan@campus.edu',
      phone: '+1 (555) 401-8842',
    },
    adminInstructions:
      'Inspect dual-run capacitor and compressor amp draw. Minimize workstation downtime in Lab 302 before the 2:00 PM exam batch.',
    images: [
      {
        id: 'img-3',
        title: 'Lab Thermostat Error Reading',
        caption: 'Submitted by Alex Morgan • 08:15 AM',
        src: makeDiagnosticSvg('Thermostat Display: 29°C', 'Cooling call active • Airflow low', '#f59e0b'),
      },
      {
        id: 'img-4',
        title: 'Roof Condenser Unit #3B',
        caption: 'Field attachment • 08:50 AM',
        src: makeDiagnosticSvg('Condenser Unit #3B', 'Fan motor capacitor bulging check', '#0891b2'),
      },
    ],
    notes: [
      {
        id: 'note-2',
        author: 'Marcus Sterling (TECH-101)',
        timestamp: 'Dec 01, 2026 • 09:05 AM',
        text: 'Confirmed failing 45/5 µF run capacitor on rooftop unit #3B. Fetching OEM spare from storeroom.',
      },
    ],
    timeline: [
      {
        id: 'tl-3',
        title: 'Complaint Logged by Alex Morgan',
        desc: 'Reported AC failure in Academic Complex Room 302.',
        time: 'Dec 01, 2026 • 08:15 AM',
        tone: 'info',
      },
      {
        id: 'tl-4',
        title: 'Task Started by Marcus Sterling',
        desc: 'Completed initial rooftop condenser unit diagnostic.',
        time: 'Dec 01, 2026 • 08:45 AM',
        tone: 'info',
      },
    ],
    workSummary: 'Diagnosed faulty condenser run capacitor on HVAC Unit #3B.',
    completionRemarks: '',
    completionDate: '2026-12-01',
  },
  'CMP-1046': {
    id: 'CMP-1046',
    title: 'Emergency Exit Corridor Signage Unlit',
    description:
      'Two illuminated emergency exit fixtures near the north stairwell lost mains power and the battery backup LED blinks amber.',
    priority: 'High',
    status: 'Pending',
    department: 'Electrical & Power Systems',
    building: 'Hostel Block A',
    roomLocation: '2nd Floor North Stairwell Corridor',
    assignedDate: '2026-12-01',
    displayAssignedDate: 'Dec 01, 2026 • 10:40 AM',
    contact: {
      name: 'Sophia Patel',
      role: 'Hostel Resident Representative (STU-2025-1109)',
      email: 's.patel@campus.edu',
      phone: '+1 (555) 392-1180',
    },
    adminInstructions:
      'Test emergency lighting circuit breaker and replace 6V Ni-Cd backup cells if needed.',
    images: [
      {
        id: 'img-5',
        title: 'North Corridor Exit Fixture',
        caption: 'Submitted by Sophia Patel • 10:25 AM',
        src: makeDiagnosticSvg('Exit Signage Fixture', 'Mains lamp off • Battery fault LED', '#f59e0b'),
      },
    ],
    notes: [],
    timeline: [
      {
        id: 'tl-5',
        title: 'Assigned to Marcus Sterling',
        desc: 'Queued for same-day corridor safety compliance repair.',
        time: 'Dec 01, 2026 • 10:40 AM',
        tone: 'warn',
      },
    ],
    workSummary: '',
    completionRemarks: '',
    completionDate: '2026-12-01',
  },
  'CMP-1039': {
    id: 'CMP-1039',
    title: 'Flickering LED Tubes in Central Study Hall',
    description:
      'Three overhead LED tube fixtures above Reading Bay C flicker continuously, causing distraction for students studying in the quiet hall.',
    priority: 'Low',
    status: 'Completed',
    department: 'Electrical & Power Systems',
    building: 'Central Library',
    roomLocation: '1st Floor Study Wing, Bay C',
    assignedDate: '2026-11-28',
    displayAssignedDate: 'Nov 28, 2026 • 11:10 AM',
    contact: {
      name: 'Chloe Bennett',
      role: 'Graduate Student (STU-2023-4421)',
      email: 'chloe.b@campus.edu',
      phone: '+1 (555) 774-5509',
    },
    adminInstructions:
      'Perform repair quietly during midday low-occupancy window or use ladder guards.',
    images: [
      {
        id: 'img-6',
        title: 'Replaced LED T8 Drivers',
        caption: 'Completion verification • Nov 28',
        src: makeDiagnosticSvg('Study Hall Bay C — Fixed', '3x 18W LED Drivers Installed', '#10b981'),
      },
    ],
    notes: [
      {
        id: 'note-3',
        author: 'Marcus Sterling (TECH-101)',
        timestamp: 'Nov 28, 2026 • 01:25 PM',
        text: 'Replaced three failing LED ballasts and verified flicker-free illumination.',
      },
    ],
    timeline: [
      {
        id: 'tl-6',
        title: 'Task Assigned',
        desc: 'Scheduled for Library maintenance slot.',
        time: 'Nov 28, 2026 • 11:10 AM',
        tone: 'info',
      },
      {
        id: 'tl-7',
        title: 'Task Completed',
        desc: 'Verified lighting stability across Reading Bay C.',
        time: 'Nov 28, 2026 • 01:30 PM',
        tone: 'success',
      },
    ],
    workSummary: 'Replaced 3 LED ballast drivers and secured overhead troffer clips.',
    completionRemarks: 'Tested for 20 minutes; zero flicker confirmed with library staff.',
    completionDate: '2026-11-28',
  },
}

// Fallback generator for other valid IDs listed in AssignedTasks
const EXTRA_TASK_STUBS = {
  'CMP-1044': {
    id: 'CMP-1044',
    title: 'HVAC Thermostat Calibration Error in Seminar 201',
    description:
      'Wall thermostat reads 18°C regardless of ambient temperature, leaving air dampers closed throughout morning lectures.',
    priority: 'Medium',
    status: 'Pending',
    department: 'General Maintenance',
    building: 'Humanities Wing',
    roomLocation: '2nd Floor, Seminar Room 201',
    assignedDate: '2026-11-30',
    displayAssignedDate: 'Nov 30, 2026 • 01:10 PM',
    contact: {
      name: 'Prof. Elena Gomez',
      role: 'Faculty Coordinator (FAC-092)',
      email: 'e.gomez@campus.edu',
      phone: '+1 (555) 290-3312',
    },
    adminInstructions:
      'Calibrate wall thermistor or swap BACnet zone controller module during 4:00 PM room break.',
    images: [
      {
        id: 'img-7',
        title: 'Zone Controller Sensor Reading',
        caption: 'Submitted Nov 30',
        src: makeDiagnosticSvg('Thermostat Calibration', 'Sensor offset detected (-6.5°C)', '#3b82f6'),
      },
    ],
    notes: [],
    timeline: [
      {
        id: 'tl-8',
        title: 'Dispatched to Marcus Sterling',
        desc: 'Assigned for HVAC sensor calibration.',
        time: 'Nov 30, 2026 • 01:10 PM',
        tone: 'warn',
      },
    ],
    workSummary: '',
    completionRemarks: '',
    completionDate: '2026-12-01',
  },
  'CMP-1043': {
    id: 'CMP-1043',
    title: 'Projector Ceiling Power Outlet Loose',
    description:
      'Ceiling duplex receptacle intermittently cuts power when the motorized screen retracts.',
    priority: 'Medium',
    status: 'In Progress',
    department: 'IT Support',
    building: 'Lecture Hall B',
    roomLocation: 'Main Auditorium Ceiling Mount',
    assignedDate: '2026-11-30',
    displayAssignedDate: 'Nov 30, 2026 • 02:20 PM',
    contact: {
      name: 'Dr. Liam Chen',
      role: 'Associate Professor (FAC-118)',
      email: 'liam.chen@campus.edu',
      phone: '+1 (555) 881-0432',
    },
    adminInstructions: 'Coordinate with AV technician for scissor-lift access.',
    images: [
      {
        id: 'img-8',
        title: 'Ceiling Mount Outlet Assembly',
        caption: 'Field preview',
        src: makeDiagnosticSvg('Ceiling Receptacle Mount', 'Loose neutral terminal inspection', '#2563eb'),
      },
    ],
    notes: [],
    timeline: [
      {
        id: 'tl-9',
        title: 'Started Electrical Inspection',
        desc: 'Scheduled lift access in Lecture Hall B.',
        time: 'Nov 30, 2026 • 03:00 PM',
        tone: 'info',
      },
    ],
    workSummary: '',
    completionRemarks: '',
    completionDate: '2026-12-01',
  },
  'CMP-1032': {
    id: 'CMP-1032',
    title: 'Power Socket Sparking in Organic Chemistry Lab',
    description:
      'Bench GFCI outlet sparked when heating mantle was plugged in; isolated immediately by lab supervisor.',
    priority: 'High',
    status: 'Completed',
    department: 'Electrical & Power Systems',
    building: 'Chemistry Block',
    roomLocation: 'Organic Lab 202, Bench 4',
    assignedDate: '2026-11-26',
    displayAssignedDate: 'Nov 26, 2026 • 03:45 PM',
    contact: {
      name: 'Priya Patel',
      role: 'Lab Researcher (STU-2023-9901)',
      email: 'p.patel@campus.edu',
      phone: '+1 (555) 619-9043',
    },
    adminInstructions: 'Replace receptacle with hospital-grade 20A GFCI unit and test ground impedance.',
    images: [
      {
        id: 'img-9',
        title: 'Installed New 20A GFCI Outlet',
        caption: 'Verified passing load test',
        src: makeDiagnosticSvg('Lab 202 Bench Outlet', '20A GFCI Tested & Verified', '#10b981'),
      },
    ],
    notes: [],
    timeline: [
      {
        id: 'tl-10',
        title: 'Task Completed',
        desc: 'GFCI outlet replaced and passed thermal load check.',
        time: 'Nov 26, 2026 • 05:10 PM',
        tone: 'success',
      },
    ],
    workSummary: 'Replaced burnt terminal block and installed 20A GFCI outlet.',
    completionRemarks: 'Zero arc fault confirmed under 15A continuous test.',
    completionDate: '2026-11-26',
  },
  'CMP-1025': {
    id: 'CMP-1025',
    title: 'Backup Generator Transfer Switch Routine Test',
    description: 'Scheduled monthly automatic transfer switch load verification test.',
    priority: 'Medium',
    status: 'Completed',
    department: 'Electrical & Power Systems',
    building: 'Utility Plant Annex',
    roomLocation: 'Generator Bay 1',
    assignedDate: '2026-11-22',
    displayAssignedDate: 'Nov 22, 2026 • 09:00 AM',
    contact: {
      name: 'Facility Operations',
      role: 'Central Plant Desk',
      email: 'ops@campus-facilities.edu',
      phone: 'Ext. 4100',
    },
    adminInstructions: 'Log switchover latency in preventive maintenance register.',
    images: [
      {
        id: 'img-10',
        title: 'ATS Controller Diagnostic',
        caption: 'Nov 22 Routine Test',
        src: makeDiagnosticSvg('ATS Transfer Switch', 'Switchover latency: 4.2s PASS', '#10b981'),
      },
    ],
    notes: [],
    timeline: [
      {
        id: 'tl-11',
        title: 'Preventive Test Completed',
        desc: 'Generator transfer switch passed monthly check.',
        time: 'Nov 22, 2026 • 10:15 AM',
        tone: 'success',
      },
    ],
    workSummary: 'Executed simulated grid loss and logged 4.2s automatic transfer.',
    completionRemarks: 'Fuel levels and battery bank floats verified nominal.',
    completionDate: '2026-11-22',
  },
  'CMP-1007': {
    id: 'CMP-1007',
    title: 'Parking Lot South Light Pole Photocell Failure',
    description:
      'Floodlamps on Pole #7 in South Campus Parking Zone B remained off after sunset due to a moisture-damaged dusk-to-dawn photocell sensor.',
    priority: 'Medium',
    status: 'Completed',
    department: 'Electrical & Power Systems',
    building: 'South Campus Parking Zone B',
    roomLocation: 'Light Pole Mast #7',
    assignedDate: '2026-10-29',
    displayAssignedDate: 'Oct 29, 2026 • 02:00 PM',
    contact: {
      name: 'Campus Security Desk',
      role: 'Night Patrol Operations',
      email: 'security.ops@campus-facilities.edu',
      phone: 'Ext. 4911',
    },
    adminInstructions: 'Use bucket-truck lift safety harness when servicing mast top housing.',
    images: [
      {
        id: 'img-11',
        title: 'Mast #7 Photocell Assembly Replaced',
        caption: 'Oct 29 Verification',
        src: makeDiagnosticSvg('Parking Pole Mast #7', 'Dusk-to-Dawn Sensor Active', '#10b981'),
      },
    ],
    notes: [],
    timeline: [
      {
        id: 'tl-12',
        title: 'Status Updated → Completed',
        desc: 'Photocell sensor replaced and all 4 flood lamps verified operational.',
        time: 'Oct 29, 2026 • 04:50 PM',
        tone: 'success',
      },
    ],
    workSummary: 'Installed new twist-lock photocell sensor and verified mast fuse holder.',
    completionRemarks: 'Tested automatic dusk ignition; all 4 floodlamps illuminated.',
    completionDate: '2026-10-29',
  },
}

const ALL_MOCK_TASKS = { ...INITIAL_TASK_DETAILS_MAP, ...EXTRA_TASK_STUBS }

function TaskDetails() {
  const { user } = useAuth()
  const displayName = user?.fullName?.trim() || 'there'
  const userInitials =
    displayName === 'there'
      ? '?'
      : displayName
          .split(' ')
          .map((part) => part[0])
          .join('')
          .slice(0, 2)
          .toUpperCase()
  const userStaffId = user?.staffId || user?.studentStaffId || ''
  const { id } = useParams()
  const lookupKey = (id || '').toUpperCase().trim()
  const initialTask = ALL_MOCK_TASKS[lookupKey] || null

  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [profileDropdownOpen, setProfileDropdownOpen] = useState(false)
  const [toastMessage, setToastMessage] = useState(null)

  const [task, setTask] = useState(initialTask)
  const [noteInput, setNoteInput] = useState('')
  const [noteError, setNoteError] = useState('')
  const [workSummary, setWorkSummary] = useState(initialTask?.workSummary || '')
  const [completionRemarks, setCompletionRemarks] = useState(
    initialTask?.completionRemarks || ''
  )
  const [completionDate, setCompletionDate] = useState(
    initialTask?.completionDate || '2026-12-01'
  )
  const [completionError, setCompletionError] = useState('')

  const [confirmModalOpen, setConfirmModalOpen] = useState(false)
  const [lightboxImage, setLightboxImage] = useState(null)

  const showToast = (type, text) => {
    setToastMessage({ type, text })
    setTimeout(() => setToastMessage(null), 4500)
  }

  // Handle Invalid Task IDs cleanly
  if (!task) {
    return (
      <div className="task-details-layout">
        <div className="task-details-main">
          <div className="task-details-content">
            <div className="task-not-found-card" role="alert">
              <div
                style={{
                  width: 64,
                  height: 64,
                  borderRadius: '50%',
                  background: '#fef2f2',
                  color: '#dc2626',
                  display: 'grid',
                  placeItems: 'center',
                }}
              >
                <AlertCircle size={32} />
              </div>
              <h2>Task Record Not Found</h2>
              <p>
                We could not find an assigned maintenance task matching ID{' '}
                <strong>{id || 'Unknown'}</strong>. Please verify the task ID or return to your
                Assigned Tasks queue.
              </p>
              <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap', justifyContent: 'center' }}>
                <Link to="/technician/tasks" className="btn-tech-primary" style={{ textDecoration: 'none' }}>
                  <ArrowLeft size={16} />
                  <span>Back to Assigned Tasks</span>
                </Link>
                <Link to="/technician/dashboard" className="btn-back-tasks">
                  <span>Technician Dashboard</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // Actions
  const appendTimelineEvent = (title, desc, tone = 'info') => {
    return {
      id: `tl-${Date.now()}`,
      title,
      desc,
      time: 'Just now (Demo)',
      tone,
    }
  }

  const handleStartTask = () => {
    setTask((prev) => ({
      ...prev,
      status: 'In Progress',
      timeline: [
        appendTimelineEvent(
          'Task Started',
          `${displayName} started on-site inspection for ${prev.id}.`,
          'info'
        ),
        ...prev.timeline,
      ],
    }))
    showToast('success', `Task ${task.id} started — status updated to "In Progress".`)
  }

  const handleStatusChange = (nextStatus) => {
    if (nextStatus === 'Completed') {
      setConfirmModalOpen(true)
      return
    }
    setTask((prev) => ({
      ...prev,
      status: nextStatus,
      timeline: [
        appendTimelineEvent(
          `Status Changed → ${nextStatus}`,
          `Updated work order status to ${nextStatus}.`,
          nextStatus === 'In Progress' ? 'info' : 'warn'
        ),
        ...prev.timeline,
      ],
    }))
    showToast('success', `Task ${task.id} status changed to "${nextStatus}".`)
  }

  const handleAddNote = (event) => {
    event.preventDefault()
    const trimmed = noteInput.trim()
    if (!trimmed) {
      setNoteError('Please enter a technician note before saving.')
      return
    }

    const newNote = {
      id: `note-${Date.now()}`,
      author: `${displayName} (${userStaffId || 'Technician'})`,
      timestamp: 'Just now',
      text: trimmed,
    }

    setTask((prev) => ({
      ...prev,
      notes: [newNote, ...prev.notes],
      timeline: [
        appendTimelineEvent('Technician Note Logged', trimmed, 'info'),
        ...prev.timeline,
      ],
    }))
    setNoteInput('')
    setNoteError('')
    showToast('success', 'Technician note appended to task history.')
  }

  const handleOpenCompleteConfirm = () => {
    if (!workSummary.trim()) {
      setCompletionError('Please enter a brief work summary before marking this task completed.')
      return
    }
    setCompletionError('')
    setConfirmModalOpen(true)
  }

  const handleConfirmCompletion = () => {
    const finalSummary = workSummary.trim() || 'Inspection and repair completed on-site.'
    const finalRemarks =
      completionRemarks.trim() || 'Verified normal operation and cleared work area.'

    setTask((prev) => ({
      ...prev,
      status: 'Completed',
      workSummary: finalSummary,
      completionRemarks: finalRemarks,
      completionDate,
      timeline: [
        appendTimelineEvent(
          `Task Marked Completed (${completionDate})`,
          `${finalSummary} — Remarks: ${finalRemarks}`,
          'success'
        ),
        ...prev.timeline,
      ],
    }))

    setConfirmModalOpen(false)
    showToast(
      'success',
      `Task ${task.id} successfully marked as Completed for ${completionDate}!`
    )
  }

  const getPriorityClass = (priority) => {
    switch (priority) {
      case 'Urgent':
        return 'priority-indicator priority-indicator--urgent'
      case 'High':
        return 'priority-indicator priority-indicator--high'
      case 'Medium':
        return 'priority-indicator priority-indicator--medium'
      default:
        return 'priority-indicator priority-indicator--low'
    }
  }

  const getStatusBadgeClass = (status) => {
    switch (status) {
      case 'Pending':
        return 'badge-status badge-status--pending'
      case 'In Progress':
        return 'badge-status badge-status--progress'
      case 'Completed':
        return 'badge-status badge-status--resolved'
      default:
        return 'badge-status badge-status--rejected'
    }
  }

  return (
    <div className="task-details-layout">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* ====================================================================
          Technician Sidebar Navigation
          ==================================================================== */}
      <aside
        className={`dashboard-sidebar ${sidebarOpen ? 'dashboard-sidebar--open' : ''}`}
        aria-label="Technician navigation sidebar"
      >
        <div className="sidebar-header">
          <Link to="/" className="sidebar-logo">
            <span className="sidebar-logo__icon" style={{ background: '#059669' }}>
              <Wrench size={19} strokeWidth={2.4} />
            </span>
            <span>
              FixIt <span className="tech-portal-badge">Tech</span>
            </span>
          </Link>
          <button
            type="button"
            className="sidebar-close-btn"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar-nav">
          <Link
            to="/technician/dashboard"
            className="sidebar-nav__item"
            onClick={() => setSidebarOpen(false)}
          >
            <LayoutDashboard size={18} />
            <span>Dashboard</span>
          </Link>

          <Link
            to="/technician/tasks"
            className="sidebar-nav__item"
            onClick={() => setSidebarOpen(false)}
          >
            <ClipboardList size={18} />
            <span>Assigned Tasks</span>
          </Link>

          <Link
            to={`/technician/tasks/${task.id}`}
            className="sidebar-nav__item sidebar-nav__item--active"
            onClick={() => setSidebarOpen(false)}
          >
            <FileText size={18} />
            <span>Task Details</span>
          </Link>

          <Link
            to="/technician/completed-tasks"
            className="sidebar-nav__item"
            onClick={() => setSidebarOpen(false)}
          >
            <ClipboardCheck size={18} />
            <span>Completed Tasks</span>
          </Link>

          <Link
            to="/technician/history"
            className="sidebar-nav__item"
            onClick={() => setSidebarOpen(false)}
          >
            <History size={18} />
            <span>Task History</span>
          </Link>

          <div className="sidebar-divider" />

          <Link to="/login" className="sidebar-nav__item" onClick={() => { logoutUser(); setSidebarOpen(false) }}>
            <LogOut size={18} />
            <span>Logout</span>
          </Link>
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-user">
            <div
              className="sidebar-avatar"
              style={{ background: 'linear-gradient(135deg, #059669, #047857)' }}
            >
              {userInitials}
            </div>
            <div className="sidebar-user__info">
              <span className="sidebar-user__name">{displayName}</span>
              <span className="sidebar-user__role">{userStaffId || 'Technician'}</span>
            </div>
          </div>
        </div>
      </aside>

      {/* ====================================================================
          Main Task Details Workspace
          ==================================================================== */}
      <div className="task-details-main">
        {/* Top Header Bar */}
        <header className="tech-header-bar">
          <div className="header-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open sidebar menu"
            >
              <Menu size={20} />
            </button>
            <div className="tech-greeting">
              <h1>
                <span>Task Inspection • {task.id}</span>
                <span className="tech-portal-badge">{task.status}</span>
              </h1>
              <p>
                {task.building} • {task.department}
              </p>
            </div>
          </div>

          <div className="tech-header-controls">
            <div className="profile-menu-container">
              <button
                type="button"
                className="profile-menu-trigger"
                onClick={() => setProfileDropdownOpen((prev) => !prev)}
                aria-expanded={profileDropdownOpen}
              >
                <div
                  className="profile-avatar-thumb"
                  style={{ background: 'linear-gradient(135deg, #059669, #047857)' }}
                >
                  {userInitials}
                </div>
                <span className="profile-menu-name">{displayName}</span>
                <ChevronDown size={14} color="#64748b" />
              </button>

              {profileDropdownOpen && (
                <div className="profile-dropdown">
                  <div className="profile-dropdown__header">
                    <p className="profile-dropdown__name">{displayName}</p>
                    <p className="profile-dropdown__email">{user?.email || ''}</p>
                  </div>
                  <Link
                    to="/technician/dashboard"
                    className="profile-dropdown__item"
                    onClick={() => setProfileDropdownOpen(false)}
                  >
                    <LayoutDashboard size={15} />
                    <span>Technician Dashboard</span>
                  </Link>
                  <Link
                    to="/technician/tasks"
                    className="profile-dropdown__item"
                    onClick={() => setProfileDropdownOpen(false)}
                  >
                    <ClipboardList size={15} />
                    <span>Assigned Tasks</span>
                  </Link>
                  <Link
                    to="/login"
                    className="profile-dropdown__item profile-dropdown__item--danger"
                    onClick={() => { logoutUser(); setProfileDropdownOpen(false) }}
                  >
                    <LogOut size={15} />
                    <span>Sign Out</span>
                  </Link>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="task-details-content">
          {/* Top Navigation & Primary Workflow Actions */}
          <div className="task-top-nav-row">
            <Link to="/technician/tasks" className="btn-back-tasks">
              <ArrowLeft size={16} />
              <span>Back to Assigned Tasks</span>
            </Link>

            <div className="task-top-actions">
              {task.status === 'Pending' && (
                <button
                  type="button"
                  className="btn-tech-primary"
                  onClick={handleStartTask}
                >
                  <PlayCircle size={16} />
                  <span>Start Task</span>
                </button>
              )}

              {task.status !== 'Completed' && (
                <button
                  type="button"
                  className="btn-complete-task"
                  onClick={handleOpenCompleteConfirm}
                >
                  <CheckCircle2 size={16} />
                  <span>Mark Task as Completed</span>
                </button>
              )}
            </div>
          </div>

          {/* Toast Success / Feedback Message */}
          {toastMessage && (
            <div
              className={`admin-toast admin-toast--${toastMessage.type}`}
              role="status"
              aria-live="polite"
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                {toastMessage.type === 'success' ? (
                  <CheckCircle2 size={18} />
                ) : (
                  <AlertCircle size={18} />
                )}
                <span>{toastMessage.text}</span>
              </div>
              <button
                type="button"
                className="profile-toast-close"
                onClick={() => setToastMessage(null)}
                aria-label="Dismiss message"
              >
                <X size={16} />
              </button>
            </div>
          )}

          {/* Hero Card: Title, Priority, Status Selector */}
          <section className="task-hero-card" aria-label="Task summary header">
            <div style={{ flex: 1, minWidth: 260 }}>
              <div className="task-hero-badges">
                <span className="task-id-chip">{task.id}</span>
                <span className={getPriorityClass(task.priority)}>
                  {task.priority === 'Urgent' && <AlertTriangle size={11} />}
                  {task.priority} Priority
                </span>
                <span className={getStatusBadgeClass(task.status)}>{task.status}</span>
              </div>

              <h2 className="task-hero-title">{task.title}</h2>

              <div className="task-hero-meta-row">
                <span>
                  <Building2 size={14} />
                  {task.department}
                </span>
                <span>
                  <MapPin size={14} />
                  {task.building} • {task.roomLocation}
                </span>
                <span>
                  <Calendar size={14} />
                  Assigned: {task.displayAssignedDate}
                </span>
              </div>
            </div>

            <div className="task-hero-status-control">
              <label htmlFor="taskStatusSelect">Update Task Status</label>
              <select
                id="taskStatusSelect"
                className="table-filter-select"
                value={task.status}
                onChange={(e) => handleStatusChange(e.target.value)}
              >
                <option value="Pending">Pending</option>
                <option value="In Progress">In Progress</option>
                <option value="On Hold">On Hold (Awaiting Parts)</option>
                <option value="Completed">Completed</option>
              </select>
            </div>
          </section>

          {/* Main 2-Column Workspace */}
          <div className="task-details-grid">
            {/* ==============================================================
                Left Column: Description, Instructions, Location, Images, Work Completion Form
                ============================================================== */}
            <div className="task-column-stack">
              {/* Complaint Description & Admin Instructions */}
              <section className="task-card" aria-label="Complaint description and instructions">
                <div className="task-card__header">
                  <h3 className="task-card__title">
                    <FileText size={17} color="#2563eb" />
                    <span>Complaint Description & Instructions</span>
                  </h3>
                </div>

                <div className="task-card__body">
                  <p style={{ fontSize: '0.94rem', lineHeight: 1.65, color: 'var(--navy)' }}>
                    {task.description}
                  </p>

                  <div className="admin-instructions-box">
                    <span className="admin-instructions-label">
                      <ShieldAlert size={14} />
                      Admin Supervisor Instructions
                    </span>
                    <p className="admin-instructions-text">{task.adminInstructions}</p>
                  </div>

                  <div className="task-info-grid">
                    <div className="task-info-tile">
                      <label>Department</label>
                      <span>{task.department}</span>
                    </div>
                    <div className="task-info-tile">
                      <label>Assigned Date</label>
                      <span>{task.displayAssignedDate}</span>
                    </div>
                    <div className="task-info-tile">
                      <label>Building</label>
                      <span>{task.building}</span>
                    </div>
                    <div className="task-info-tile">
                      <label>Room / Exact Location</label>
                      <span>{task.roomLocation}</span>
                    </div>
                  </div>
                </div>
              </section>

              {/* Supporting Images */}
              <section className="task-card" aria-label="Supporting diagnostic images">
                <div className="task-card__header">
                  <h3 className="task-card__title">
                    <ImageIcon size={17} color="#7c3aed" />
                    <span>Supporting Images ({task.images.length})</span>
                  </h3>
                  <span style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
                    Click image to enlarge
                  </span>
                </div>

                <div className="task-card__body">
                  <div className="task-images-grid">
                    {task.images.map((img) => (
                      <button
                        key={img.id}
                        type="button"
                        className="task-image-card"
                        onClick={() => setLightboxImage(img)}
                      >
                        <img
                          src={img.src}
                          alt={img.title}
                          className="task-image-thumb"
                        />
                        <div className="task-image-caption">
                          <span>{img.title}</span>
                          <ZoomIn size={14} color="#64748b" />
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              </section>

              {/* Work Summary, Completion Remarks & Completion Date */}
              <section className="task-card" aria-label="Work summary and task completion">
                <div className="task-card__header">
                  <h3 className="task-card__title">
                    <ClipboardCheck size={17} color="#059669" />
                    <span>Work Summary & Task Completion</span>
                  </h3>
                </div>

                <div className="task-card__body">
                  <div className="task-form-field">
                    <label htmlFor="workSummaryInput">
                      Work Summary <span style={{ color: '#dc2626' }}>*</span>
                    </label>
                    <textarea
                      id="workSummaryInput"
                      className="task-textarea"
                      placeholder="Summarize diagnostic findings, parts replaced, and repair actions taken..."
                      value={workSummary}
                      onChange={(e) => {
                        setWorkSummary(e.target.value)
                        if (completionError) setCompletionError('')
                      }}
                    />
                  </div>

                  <div className="task-form-field">
                    <label htmlFor="completionRemarksInput">Completion Remarks</label>
                    <textarea
                      id="completionRemarksInput"
                      className="task-textarea"
                      placeholder="Add post-repair verification notes, safety sign-off, or follow-up advice..."
                      value={completionRemarks}
                      onChange={(e) => setCompletionRemarks(e.target.value)}
                    />
                  </div>

                  <div className="task-info-grid">
                    <div className="task-form-field">
                      <label htmlFor="completionDateInput">Completion Date</label>
                      <input
                        id="completionDateInput"
                        type="date"
                        className="task-input"
                        value={completionDate}
                        onChange={(e) => setCompletionDate(e.target.value)}
                      />
                    </div>
                  </div>

                  {completionError && (
                    <span className="task-field-error">{completionError}</span>
                  )}

                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', flexWrap: 'wrap' }}>
                    {task.status === 'Pending' && (
                      <button
                        type="button"
                        className="btn-tech-primary"
                        onClick={handleStartTask}
                      >
                        <PlayCircle size={15} />
                        <span>Start Task</span>
                      </button>
                    )}

                    <button
                      type="button"
                      className="btn-complete-task"
                      disabled={task.status === 'Completed'}
                      onClick={handleOpenCompleteConfirm}
                    >
                      <CheckCircle2 size={15} />
                      <span>
                        {task.status === 'Completed'
                          ? `Completed (${task.completionDate})`
                          : 'Mark Task as Completed'}
                      </span>
                    </button>
                  </div>
                </div>
              </section>
            </div>

            {/* ==============================================================
                Right Column: Reporter Contact, Technician Notes, Activity Timeline
                ============================================================== */}
            <div className="task-column-stack">
              {/* User Contact Information */}
              <section className="task-card" aria-label="User contact information">
                <div className="task-card__header">
                  <h3 className="task-card__title">
                    <User size={17} color="#0284c7" />
                    <span>Reporter Contact Information</span>
                  </h3>
                </div>

                <div className="task-card__body">
                  <div className="task-info-tile">
                    <label>Submitted By</label>
                    <span>{task.contact.name}</span>
                    <small style={{ color: 'var(--muted)', fontSize: '0.78rem' }}>
                      {task.contact.role}
                    </small>
                  </div>

                  <div className="task-info-tile">
                    <label>Email Address</label>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                      <Mail size={14} color="#2563eb" />
                      {task.contact.email}
                    </span>
                  </div>

                  <div className="task-info-tile">
                    <label>Phone Number</label>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                      <Phone size={14} color="#059669" />
                      {task.contact.phone}
                    </span>
                  </div>
                </div>
              </section>

              {/* Add Technician Notes */}
              <section className="task-card" aria-label="Technician field notes">
                <div className="task-card__header">
                  <h3 className="task-card__title">
                    <MessageSquarePlus size={17} color="#d97706" />
                    <span>Technician Notes ({task.notes.length})</span>
                  </h3>
                </div>

                <div className="task-card__body">
                  <form onSubmit={handleAddNote} style={{ display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
                    <div className="task-form-field">
                      <label htmlFor="techNoteTextarea">Add Diagnostic Note</label>
                      <textarea
                        id="techNoteTextarea"
                        className="task-textarea"
                        placeholder="Record measurements, required parts, or on-site observations..."
                        value={noteInput}
                        onChange={(e) => {
                          setNoteInput(e.target.value)
                          if (noteError) setNoteError('')
                        }}
                      />
                      {noteError && <span className="task-field-error">{noteError}</span>}
                    </div>

                    <button
                      type="submit"
                      className="btn-tech-primary"
                      style={{ alignSelf: 'flex-end' }}
                    >
                      <MessageSquarePlus size={15} />
                      <span>Add Technician Note</span>
                    </button>
                  </form>

                  {task.notes.length > 0 && (
                    <div className="tech-notes-history">
                      {task.notes.map((n) => (
                        <div key={n.id} className="tech-note-item">
                          <div className="tech-note-meta">
                            <span>{n.author}</span>
                            <span>{n.timestamp}</span>
                          </div>
                          <p className="tech-note-body">{n.text}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </section>

              {/* Task Activity Timeline */}
              <section className="task-card" aria-label="Task activity timeline">
                <div className="task-card__header">
                  <h3 className="task-card__title">
                    <Clock size={17} color="#059669" />
                    <span>Task Activity Timeline</span>
                  </h3>
                </div>

                <div className="task-card__body">
                  <div className="admin-activity-list">
                    {task.timeline.map((ev) => {
                      const iconBg =
                        ev.tone === 'success'
                          ? '#ecfdf5'
                          : ev.tone === 'warn'
                            ? '#fffbeb'
                            : '#eff6ff'
                      const iconColor =
                        ev.tone === 'success'
                          ? '#059669'
                          : ev.tone === 'warn'
                            ? '#d97706'
                            : '#2563eb'

                      return (
                        <div key={ev.id} className="admin-activity-item">
                          <div
                            className="activity-icon-bubble"
                            style={{ background: iconBg, color: iconColor }}
                          >
                            {ev.tone === 'success' ? (
                              <CheckCircle2 size={15} />
                            ) : (
                              <Wrench size={15} />
                            )}
                          </div>
                          <div className="activity-body">
                            <span className="activity-title-line">{ev.title}</span>
                            <span className="activity-desc">{ev.desc}</span>
                            <span className="activity-time">{ev.time}</span>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              </section>
            </div>
          </div>
        </main>
      </div>

      {/* ====================================================================
          Mark Task as Completed Confirmation Modal
          ==================================================================== */}
      {confirmModalOpen && (
        <div
          className="modal-backdrop"
          onClick={() => setConfirmModalOpen(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="completeConfirmTitle"
        >
          <div className="assign-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 id="completeConfirmTitle">Confirm Task Completion</h3>
              <button
                type="button"
                className="header-icon-btn"
                onClick={() => setConfirmModalOpen(false)}
                aria-label="Close confirmation dialog"
              >
                <X size={18} />
              </button>
            </div>

            <div className="modal-body">
              <div className="modal-ticket-preview">
                <span className="modal-ticket-id">{task.id}</span>
                <div className="modal-ticket-title">{task.title}</div>
              </div>

              <div className="task-info-tile">
                <label>Selected Completion Date</label>
                <span>{completionDate}</span>
              </div>

              <div className="task-info-tile">
                <label>Work Summary</label>
                <span>{workSummary.trim() || 'Inspection and repair completed on-site.'}</span>
              </div>

              {completionRemarks.trim() && (
                <div className="task-info-tile">
                  <label>Completion Remarks</label>
                  <span>{completionRemarks.trim()}</span>
                </div>
              )}
            </div>

            <div className="modal-footer">
              <button
                type="button"
                className="btn-report-outline"
                onClick={() => setConfirmModalOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-complete-task"
                onClick={handleConfirmCompletion}
              >
                <CheckCircle2 size={15} />
                <span>Confirm & Mark Completed</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          Supporting Image Lightbox Modal
          ==================================================================== */}
      {lightboxImage && (
        <div
          className="modal-backdrop"
          onClick={() => setLightboxImage(null)}
          role="dialog"
          aria-modal="true"
          aria-label={lightboxImage.title}
        >
          <div
            className="feedback-modal-card"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: 680 }}
          >
            <div className="modal-header">
              <div>
                <h3>{lightboxImage.title}</h3>
                <span style={{ fontSize: '0.78rem', color: 'var(--muted)' }}>
                  {lightboxImage.caption}
                </span>
              </div>
              <button
                type="button"
                className="header-icon-btn"
                onClick={() => setLightboxImage(null)}
                aria-label="Close image preview"
              >
                <X size={18} />
              </button>
            </div>
            <div className="modal-body">
              <img
                src={lightboxImage.src}
                alt={lightboxImage.title}
                style={{ width: '100%', borderRadius: 12 }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default TaskDetails
