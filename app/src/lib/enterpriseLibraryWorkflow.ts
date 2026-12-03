import type { ApprovalStatus } from './enterpriseLibrary'
import type {
  ApprovalEvent,
  VersionedEnterpriseLibraryObject,
} from './enterpriseLibraryModel'

const allowedTransitions: Record<ApprovalStatus, readonly ApprovalStatus[]> = {
  draft: ['in-review'],
  'in-review': ['approved', 'rejected'],
  rejected: ['draft'],
  approved: ['retired'],
  retired: [],
}

export function canTransitionApproval(from: ApprovalStatus, to: ApprovalStatus): boolean {
  return allowedTransitions[from].includes(to)
}

export function transitionApproval<T>(
  object: VersionedEnterpriseLibraryObject<T>,
  to: ApprovalStatus,
  actor: string,
  comment: string,
  at = new Date().toISOString(),
): VersionedEnterpriseLibraryObject<T> {
  const from = object.metadata.approvalStatus
  if (!canTransitionApproval(from, to)) {
    throw new Error(`Invalid Enterprise Library approval transition: ${from} -> ${to}`)
  }
  if (!actor.trim()) throw new Error('Approval transition actor is required')
  if (!comment.trim()) throw new Error('Approval transition comment is required')
  const event: ApprovalEvent = { from, to, actor, at, comment }
  return {
    ...object,
    metadata: {
      ...object.metadata,
      approvalStatus: to,
      approvalHistory: [...object.metadata.approvalHistory, event],
    },
  }
}

export function assertMutableVersion(object: VersionedEnterpriseLibraryObject): void {
  if (object.metadata.approvalStatus === 'approved' || object.metadata.approvalStatus === 'retired') {
    throw new Error(
      `Enterprise Library ${object.id}@${object.metadata.version} is immutable; create a new version`,
    )
  }
}
