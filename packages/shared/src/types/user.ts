import { z } from 'zod';

export enum UserRole {
  RESIDENT = 'RESIDENT',
  TECHNICIAN = 'TECHNICIAN',
  ADMIN = 'ADMIN',
}

export const UserRoleSchema = z.nativeEnum(UserRole);

export interface User {
  id: string;
  email: string;
  fullName: string;
  phone?: string;
  role: UserRole;
  isActive: boolean;
  technicianId?: string;
  createdAt: string;
  updatedAt?: string;
}

export const RegisterUserSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email('Please provide a valid email address')
    .max(255, 'Email is too long'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters long')
    .max(100, 'Password cannot exceed 100 characters'),
  fullName: z
    .string()
    .trim()
    .min(2, 'Full name must have at least 2 characters')
    .max(100, 'Full name is too long'),
  phone: z
    .string()
    .trim()
    .regex(/^[0-9+ -]{8,15}$/, 'Invalid phone number format')
    .optional()
    .or(z.literal('')),
  // Any role passed by client MUST be ignored or rejected by backend;
  // schema optionally captures role to detect and prevent privilege escalation attempts
  role: z.string().optional(),
});

export type RegisterUserInput = z.infer<typeof RegisterUserSchema>;

export const LoginUserSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email('Please enter a valid email')
    .max(255),
  password: z
    .string()
    .min(1, 'Password is required')
    .max(100),
});

export type LoginUserInput = z.infer<typeof LoginUserSchema>;

export interface AuthResponseData {
  user: User;
}
