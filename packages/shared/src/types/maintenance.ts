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
  IN_PROGRESS = 'IN_PROGRESS',
  AWAITING_VERIFICATION = 'AWAITING_VERIFICATION',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
}

export const WorkOrderStatusSchema = z.nativeEnum(WorkOrderStatus);

export interface Technician {
  id: string;
  fullName: string;
  phone: string;
  email?: string;
  specialization: string;
  assignedZone: string;
  isAvailable: boolean;
  activeWorkOrdersCount?: number;
  createdAt: string;
  updatedAt?: string;
}

export const CreateTechnicianSchema = z.object({
  fullName: z.string().min(2, 'Name must have at least 2 characters').max(150),
  phone: z.string().min(8, 'Valid phone required').max(30),
  email: z.string().email('Valid email required').optional(),
  specialization: z.string().min(2).max(100).default('ELECTRICAL_LINE'),
  assignedZone: z.string().min(2).max(100).default('Belagavi City'),
  isAvailable: z.boolean().default(true),
});

export type CreateTechnicianInput = z.infer<typeof CreateTechnicianSchema>;

export interface WorkOrder {
  id: string;
  workOrderCode: string;
  reportId: string;
  reportCode?: string;
  faultCategory?: FaultCategory;
  reportDescription?: string;
  technicianId: string;
  technicianName?: string;
  technicianPhone?: string;
  assignedBy?: string;
  assignedByName?: string;
  priority: ComplaintPriority;
  status: WorkOrderStatus;
  instructions?: string;
  targetDate?: string;
  startedAt?: string;
  completedAt?: string;
  completionNotes?: string;
  repairEvidenceId?: string;
  repairImageUrl?: string;
  poleNumber?: string;
  locality?: string;
  latitude?: number;
  longitude?: number;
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

export const UpdateWorkOrderStatusSchema = z.object({
  status: WorkOrderStatusSchema,
  notes: z.string().max(1000).optional(),
  repairEvidenceId: z.string().uuid().optional(),
});

export type UpdateWorkOrderStatusInput = z.infer<typeof UpdateWorkOrderStatusSchema>;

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
    activeTechnicians: number;
  };
}
