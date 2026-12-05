import { z } from 'zod';
import { Report } from './report.js';

export type NotificationType =
  | 'SUBMITTED'
  | 'VERIFIED'
  | 'IN_PROGRESS'
  | 'RESOLVED'
  | 'REJECTED'
  | 'DUPLICATE'
  | 'WORK_ORDER_ASSIGNED'
  | 'WORK_ORDER_ACCEPTED'
  | 'WORK_ORDER_DELAYED'
  | 'REPAIR_SUBMITTED'
  | 'REPAIR_APPROVED'
  | 'REPAIR_RETURNED'
  | 'SYSTEM';

export interface AppNotification {
  id: string;
  userId: string;
  reportId?: string;
  title: string;
  message: string;
  type: NotificationType;
  isRead: boolean;
  createdAt: string;
}

export interface ResidentStats {
  totalSubmitted: number;
  pendingCount: number;
  inProgressCount: number;
  solvedCount: number;
  recentReports: Report[];
}

export const UpdateProfileSchema = z.object({
  fullName: z.string().min(2, 'Full name must be at least 2 characters').max(100).optional(),
  phone: z.string().regex(/^[0-9]{10}$/, 'Mobile phone must be exactly 10 digits').optional().or(z.literal('')),
  currentPassword: z.string().min(8, 'Current password must be at least 8 characters').optional(),
  newPassword: z.string().min(8, 'New password must be at least 8 characters').optional(),
});

export type UpdateProfileInput = z.infer<typeof UpdateProfileSchema>;
