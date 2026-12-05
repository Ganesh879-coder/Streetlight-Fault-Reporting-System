import { z } from 'zod';
import { FaultCategory } from './report.js';

export enum ComplaintPriority {
  CRITICAL = 'CRITICAL',
  HIGH = 'HIGH',
  MEDIUM = 'MEDIUM',
  LOW = 'LOW',
}

export const ComplaintPrioritySchema = z.nativeEnum(ComplaintPriority);

export enum WorkOrderStatus {
  ASSIGNED = 'ASSIGNED',
  ACCEPTED = 'ACCEPTED',
  IN_PROGRESS = 'IN_PROGRESS',
  DELAYED = 'DELAYED',
  AWAITING_VERIFICATION = 'AWAITING_VERIFICATION',
  COMPLETED = 'COMPLETED',
  RETURNED = 'RETURNED',
  CANCELLED = 'CANCELLED',
}

export const WorkOrderStatusSchema = z.nativeEnum(WorkOrderStatus);

export interface WorkOrderChecklist {
  safetyIsolationChecked: boolean;
  fixtureInspected: boolean;
  wiringChecked: boolean;
  powerSupplyTested: boolean;
  lampReplacedOrRepaired: boolean;
  postRepairTestPassed: boolean;
}

export const WorkOrderChecklistSchema = z.object({
  safetyIsolationChecked: z.boolean().default(false),
  fixtureInspected: z.boolean().default(false),
  wiringChecked: z.boolean().default(false),
  powerSupplyTested: z.boolean().default(false),
  lampReplacedOrRepaired: z.boolean().default(false),
  postRepairTestPassed: z.boolean().default(false),
});

export interface WorkOrderUpdateLog {
  id: string;
  workOrderId: string;
  actorId?: string;
  actorName?: string;
  actionType: string;
  previousStatus?: string;
  newStatus?: string;
  notes?: string;
  delayReason?: string;
  checklist?: Partial<WorkOrderChecklist>;
  createdAt: string;
}

export interface Technician {
  id: string;
  userId?: string;
  fullName: string;
  phone: string;
  email?: string;
  specialization: string;
  qualification?: string;
  safetyCertified?: boolean;
  assignedZone: string;
  isAvailable: boolean;
  hasPortalAccount?: boolean;
  accountActive?: boolean;
  activeWorkOrdersCount?: number;
  completedWorkOrdersCount?: number;
  createdAt: string;
  updatedAt?: string;
}

export const CreateTechnicianSchema = z.object({
  fullName: z.string().min(2, 'Name must have at least 2 characters').max(150),
  phone: z.string().min(8, 'Valid phone required').max(30),
  email: z.string().email('Valid email required').optional(),
  specialization: z.string().min(2).max(100).default('ELECTRICAL_LINE'),
  qualification: z.string().min(2).max(100).default('CERTIFIED_ELECTRICIAN'),
  safetyCertified: z.boolean().default(true),
  assignedZone: z.string().min(2).max(100).default('Belagavi City'),
  isAvailable: z.boolean().default(true),
});

export type CreateTechnicianInput = z.infer<typeof CreateTechnicianSchema>;

export const ProvisionTechnicianAccountSchema = z.object({
  email: z.string().trim().toLowerCase().email('Valid email address is required').max(255),
  password: z.string().min(8, 'Password must be at least 8 characters long').max(100),
  isActive: z.boolean().default(true),
});

export type ProvisionTechnicianAccountInput = z.infer<typeof ProvisionTechnicianAccountSchema>;

export const UpdateTechnicianStatusSchema = z.object({
  isAvailable: z.boolean().optional(),
  isActive: z.boolean().optional(),
  safetyCertified: z.boolean().optional(),
});

export type UpdateTechnicianStatusInput = z.infer<typeof UpdateTechnicianStatusSchema>;

export interface WorkOrder {
  id: string;
  workOrderCode: string;
  reportId: string;
  reportCode?: string;
  faultCategory?: FaultCategory;
  reportDescription?: string;
  reportStatus?: string;
  initialEvidenceId?: string;
  initialImageUrl?: string;
  technicianId: string;
  technicianName?: string;
  technicianPhone?: string;
  assignedBy?: string;
  assignedByName?: string;
  priority: ComplaintPriority;
  status: WorkOrderStatus;
  instructions?: string;
  targetDate?: string;
  acceptedAt?: string;
  startedAt?: string;
  completedAt?: string;
  completionNotes?: string;
  delayReason?: string;
  estimatedCompletionAt?: string;
  checklist?: WorkOrderChecklist;
  adminReviewNotes?: string;
  reviewedBy?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  beforeEvidenceId?: string;
  beforeImageUrl?: string;
  repairEvidenceId?: string;
  repairImageUrl?: string;
  poleNumber?: string;
  locality?: string;
  addressText?: string;
  latitude?: number;
  longitude?: number;
  updates?: WorkOrderUpdateLog[];
  createdAt: string;
  updatedAt: string;
}

export const AssignWorkOrderSchema = z.object({
  reportId: z.string().uuid('Valid report ID is required'),
  technicianId: z.string().uuid('Valid technician ID is required'),
  priority: ComplaintPrioritySchema.default(ComplaintPriority.MEDIUM),
  instructions: z.string().max(1000).optional(),
  targetDate: z.string().optional(),
});

export type AssignWorkOrderInput = z.infer<typeof AssignWorkOrderSchema>;

export const ReassignWorkOrderSchema = z.object({
  technicianId: z.string().uuid('Valid target technician ID is required'),
  reason: z.string().trim().min(3, 'Reassignment reason must be at least 3 characters').max(500),
});

export type ReassignWorkOrderInput = z.infer<typeof ReassignWorkOrderSchema>;

export const UpdateWorkOrderStatusSchema = z.object({
  status: WorkOrderStatusSchema,
  notes: z.string().max(1000).optional(),
  repairEvidenceId: z.string().uuid().optional(),
});

export type UpdateWorkOrderStatusInput = z.infer<typeof UpdateWorkOrderStatusSchema>;

export const TechnicianAcceptWorkOrderSchema = z.object({
  notes: z.string().max(500).optional(),
});

export const TechnicianStartRepairSchema = z.object({
  beforeEvidenceId: z.string().uuid().optional(),
  notes: z.string().max(1000).optional(),
});

export const TechnicianProgressUpdateSchema = z.object({
  notes: z.string().trim().min(3, 'Progress update note is required').max(1000),
  checklist: WorkOrderChecklistSchema.partial().optional(),
  isDelayed: z.boolean().default(false),
  delayReason: z.string().max(500).optional(),
  estimatedCompletionAt: z.string().optional(),
  beforeEvidenceId: z.string().uuid().optional(),
});

export const TechnicianSubmitCompletionSchema = z.object({
  completionNotes: z.string().trim().min(5, 'Completion notes must be at least 5 characters').max(1500),
  afterEvidenceId: z.string().uuid('After-repair photographic evidence is required'),
  beforeEvidenceId: z.string().uuid().optional(),
  checklist: WorkOrderChecklistSchema,
});

export const AdminReviewWorkOrderSchema = z.object({
  decision: z.enum(['APPROVE', 'RETURN']),
  remarks: z.string().trim().min(3, 'Review remarks must be at least 3 characters').max(1000),
  confirmStreetlightWorking: z.boolean().default(false),
});

export type TechnicianAcceptWorkOrderInput = z.infer<typeof TechnicianAcceptWorkOrderSchema>;
export type TechnicianStartRepairInput = z.infer<typeof TechnicianStartRepairSchema>;
export type TechnicianProgressUpdateInput = z.infer<typeof TechnicianProgressUpdateSchema>;
export type TechnicianSubmitCompletionInput = z.infer<typeof TechnicianSubmitCompletionSchema>;
export type AdminReviewWorkOrderInput = z.infer<typeof AdminReviewWorkOrderSchema>;

export interface TechnicianDashboardStats {
  totalAssigned: number;
  pendingAcceptance: number;
  inProgress: number;
  delayed: number;
  awaitingVerification: number;
  completed: number;
  returned: number;
}

export interface AuditLogEntry {
  id: string;
  userId?: string;
  userName?: string;
  action: string;
  targetType: string;
  targetId?: string;
  details: Record<string, any>;
  ipAddress?: string;
  createdAt: string;
}

export interface AdminComprehensiveStats {
  totalResidents: number;
  totalStreetlights: number;
  totalReports: number;
  statusCounts: {
    newlyReported: number;
    pendingVerification: number;
    inProgressRepairs: number;
    resolvedComplaints: number;
    rejectedComplaints: number;
    duplicateComplaints: number;
    needsMoreInfo: number;
  };
  criticalHazardsCount: number;
  unassignedTasksCount: number;
  avgResolutionTimeHours: number | null;
  localityDistribution: Array<{ locality: string; count: number; active: number }>;
  categoryDistribution: Array<{ category: FaultCategory; count: number }>;
  dailyTrends: Array<{ date: string; submitted: number; resolved: number }>;
  maintenancePerformance: {
    totalWorkOrders: number;
    activeWorkOrders: number;
    completedWorkOrders: number;
    awaitingVerificationOrders?: number;
    delayedOrders?: number;
    activeTechnicians: number;
  };
}
