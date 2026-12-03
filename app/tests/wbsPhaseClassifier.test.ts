import { describe, expect, it } from 'vitest'
import { classifySchedule, classifyWBS, detectProjectType, type ClassifierInput } from '../src/lib/wbsPhaseClassifier'
import { DEFAULT_PHASE_DICTIONARIES } from '../src/lib/phaseDictionaries'

const wbs = [
  { wbsId: 'AM-REV-3.0-6', parentId: null, name: 'U005 Triple Bay Earthworks Phase 1 DD2July2020' },
  { wbsId: 'AM-REV-3.0-6.1', parentId: 'AM-REV-3.0-6', name: 'Key Milestones (MS)' },
  { wbsId: 'AM-REV-3.0-6.2', parentId: 'AM-REV-3.0-6', name: 'Pre-Construction & Other Facilities (PF)' },
  { wbsId: 'AM-REV-3.0-6.3', parentId: 'AM-REV-3.0-6', name: 'Technical & Engineering Requirements (TE)' },
  { wbsId: 'AM-REV-3.0-6.4', parentId: 'AM-REV-3.0-6', name: 'Procurement (PR)' },
  { wbsId: 'AM-REV-3.0-6.5', parentId: 'AM-REV-3.0-6', name: 'Construction (CN)' },
  { wbsId: 'AM-REV-3.0-6.6', parentId: 'AM-REV-3.0-6', name: 'Project Handing Over (HO)' },
]

describe('WBS phase evidence', () => {
  it('uses the project root for type detection without letting it claim the lifecycle tree', () => {
    const input = { projectCode: 'AM-REV-3.0-6', wbsNodes: wbs, activities: [], codeTypes: [], codeValues: [], codeAssignments: [] } satisfies ClassifierInput
    expect(detectProjectType(input)).toBe('EARTHWORKS')
    const result = classifyWBS(wbs, DEFAULT_PHASE_DICTIONARIES)
    expect(result.classifications.get('AM-REV-3.0-6')?.phase).toBeNull()
  })

  it('recognises explicit phase markers in the supplied WBS', () => {
    const result = classifyWBS(wbs, DEFAULT_PHASE_DICTIONARIES).classifications
    expect(['OTH', 'PMG', 'ENG', 'PRC', 'CON', 'CLO'].map((_, i) => result.get(`AM-REV-3.0-6.${i + 1}`)?.phase))
      .toEqual(['OTH', 'PMG', 'ENG', 'PRC', 'CON', 'CLO'])
  })

  it('uses the lifecycle WBS when an older activity code says a different phase', () => {
    const result = classifySchedule({
      projectCode: 'AM-REV-3.0-6', wbsNodes: wbs,
      activities: [
        { taskId: '1', taskCode: 'A1', taskName: 'Earth excavation', wbsId: 'AM-REV-3.0-6.5', taskType: 'TT_Task', bac: 100 },
        { taskId: '2', taskCode: 'A2', taskName: 'Soil hauling', wbsId: 'AM-REV-3.0-6.5', taskType: 'TT_Task', bac: 100 },
      ],
      codeTypes: [{ typeId: 'phase', typeName: 'Phase', scope: 'AS_Project' }],
      codeValues: [
        { valueId: 'eng', typeId: 'phase', shortName: 'ENG', name: 'Engineering' },
        { valueId: 'prc', typeId: 'phase', shortName: 'PRC', name: 'Procurement' },
      ],
      codeAssignments: [{ taskId: '1', valueId: 'eng' }, { taskId: '2', valueId: 'prc' }],
    }, DEFAULT_PHASE_DICTIONARIES)
    expect(result.activities.map(a => [a.phase, a.source])).toEqual([
      ['CON', 'wbs_inherited'], ['CON', 'wbs_inherited'],
    ])
    expect(result.activities.every(a => !a.conflict)).toBe(true)
    expect(result.report.sourceConflicts).toHaveLength(2) // governed correction proposals, not ambiguous classifications
  })

  it('defaults unambiguous Earthworks activities to Civil discipline', () => {
    const result = classifySchedule({ projectCode: 'AM-REV-3.0-6', wbsNodes: wbs,
      activities: [{ taskId: '3', taskCode: 'A3', taskName: 'Haul material', wbsId: 'AM-REV-3.0-6.5', taskType: 'TT_Task', bac: 1 }],
      codeTypes: [], codeValues: [], codeAssignments: [] }, DEFAULT_PHASE_DICTIONARIES)
    expect(result.activities[0].discipline).toBe('CIV')
  })
})
