import { z } from 'zod';
import { ApiError } from '../utils/ApiError.js';

function formatIssues(error) {
  return error.issues.map((issue) => ({
    field: issue.path.join('.') || '(root)',
    message: issue.message
  }));
}

export function parseBody(schema, body) {
  const result = schema.safeParse(body);
  if (!result.success) {
    throw ApiError.badRequest(
      result.error.issues[0]?.message ?? 'Invalid request body.',
      formatIssues(result.error)
    );
  }
  return result.data;
}

export function parseQuery(schema, query) {
  const result = schema.safeParse(query);
  if (!result.success) {
    throw ApiError.badRequest(
      result.error.issues[0]?.message ?? 'Invalid query parameters.',
      formatIssues(result.error)
    );
  }
  return result.data;
}

const passwordSchema = z
  .string()
  .min(8, 'password must be at least 8 characters')
  .max(128, 'password cannot exceed 128 characters');

export const registerSchema = z.object({
  name: z.string().trim().min(1, 'name is required').max(80, 'name cannot exceed 80 characters'),
  email: z.string().trim().toLowerCase().email('email must be a valid address'),
  password: passwordSchema
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('email must be a valid address'),
  password: z.string().min(1, 'password is required')
});

export const updateProfileSchema = z
  .object({
    name: z.string().trim().min(1, 'name cannot be empty').max(80, 'name cannot exceed 80 characters').optional(),
    currentPassword: z.string().min(1, 'currentPassword is required').optional(),
    newPassword: passwordSchema.optional()
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Provide at least one field to update.'
  });

export const projectCreateSchema = z.object({
  name: z.string().trim().min(1, 'name is required').max(80, 'name cannot exceed 80 characters'),
  description: z.string().trim().max(500, 'description cannot exceed 500 characters').optional(),
  projectType: z.enum(['service', 'web', 'worker', 'library', 'other']).optional(),
  repositoryUrl: z
    .string()
    .trim()
    .regex(/^https?:\/\/.+/, 'repositoryUrl must start with http:// or https://')
    .optional()
    .or(z.literal(''))
});

export const projectUpdateSchema = projectCreateSchema.partial();

export const policyUpdateSchema = z.object({
  requiredKeys: z.array(z.string().trim().min(1)).max(50).optional(),
  rules: z
    .array(
      z.object({
        key: z.string().trim().min(1, 'rule key is required'),
        environmentTypes: z.array(z.enum(['development', 'staging', 'production', 'custom'])).optional(),
        mustEqual: z.unknown().optional(),
        minVersion: z.string().trim().optional()
      })
    )
    .max(50)
    .optional(),
  scoreThresholds: z
    .object({
      ready: z.number().min(0).max(100),
      needsReview: z.number().min(0).max(100)
    })
    .optional()
});

export const environmentCreateSchema = z.object({
  projectId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'projectId is not a valid identifier'),
  name: z.string().trim().min(1, 'name is required').max(60, 'name cannot exceed 60 characters'),
  type: z.enum(['development', 'staging', 'production', 'custom']).optional(),
  description: z.string().trim().max(300, 'description cannot exceed 300 characters').optional(),
  status: z.enum(['active', 'inactive']).optional()
});

export const environmentUpdateSchema = environmentCreateSchema
  .omit({ projectId: true })
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Provide at least one field to update.'
  });

export const snapshotCreateSchema = z.object({
  environmentId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'environmentId is not a valid identifier'),
  configuration: z.record(z.string(), z.unknown()),
  description: z.string().trim().max(300, 'description cannot exceed 300 characters').optional()
});

export const comparisonCreateSchema = z.object({
  sourceSnapshotId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'sourceSnapshotId is not a valid identifier'),
  targetSnapshotId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'targetSnapshotId is not a valid identifier')
});

export const deploymentCreateSchema = z.object({
  projectId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'projectId is not a valid identifier'),
  sourceEnvironmentId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'sourceEnvironmentId is not a valid identifier'),
  targetEnvironmentId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'targetEnvironmentId is not a valid identifier'),
  snapshotId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'snapshotId is not a valid identifier'),
  notes: z.string().trim().max(1000, 'notes cannot exceed 1000 characters').optional()
});

export const deploymentUpdateSchema = z
  .object({
    status: z
      .enum(['Pending', 'Ready for Review', 'Approved', 'Deployed', 'Failed', 'Rolled Back'])
      .optional(),
    checklistItemId: z.string().min(1).optional(),
    checklistItemCompleted: z.boolean().optional(),
    newChecklistItem: z.string().trim().min(1, 'item title is required').max(120).optional(),
    overrideReason: z.string().trim().max(500, 'overrideReason cannot exceed 500 characters').optional(),
    notes: z.string().trim().max(1000, 'notes cannot exceed 1000 characters').optional()
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'Provide at least one field to update.'
  });

export const rollbackCreateSchema = z.object({
  environmentId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'environmentId is not a valid identifier'),
  snapshotId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'snapshotId is not a valid identifier'),
  description: z.string().trim().max(300, 'description cannot exceed 300 characters').optional()
});

export const listQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  search: z.string().trim().max(100).optional(),
  type: z.enum(['development', 'staging', 'production', 'custom']).optional(),
  status: z.string().trim().max(40).optional(),
  reportType: z.enum(['comparison', 'drift', 'readiness', 'history', 'activity']).optional()
});

export const timeMachineQuerySchema = z.object({
  olderSnapshotId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'olderSnapshotId is not a valid identifier'),
  newerSnapshotId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'newerSnapshotId is not a valid identifier')
});
