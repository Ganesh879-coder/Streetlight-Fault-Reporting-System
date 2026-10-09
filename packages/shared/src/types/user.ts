import { z } from 'zod';

export enum UserRole {
  RESIDENT = 'RESIDENT',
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
  createdAt: string;
  updatedAt: string;
}

export const RegisterUserSchema = z.object({
  email: z.string().email('Please provide a valid email address'),
  password: z.string().min(8, 'Password must be at least 8 characters long'),
  fullName: z.string().min(2, 'Full name must have at least 2 characters'),
  phone: z.string().regex(/^[0-9+ -]{8,15}$/, 'Invalid phone number format').optional(),
});

export type RegisterUserInput = z.infer<typeof RegisterUserSchema>;

export const LoginUserSchema = z.object({
  email: z.string().email('Please enter a valid email'),
  password: z.string().min(1, 'Password is required'),
});

export type LoginUserInput = z.infer<typeof LoginUserSchema>;
