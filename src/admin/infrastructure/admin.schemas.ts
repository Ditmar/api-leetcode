import { z } from 'zod';

/** Zod schemas for the admin routes (API-034). Unknown fields are rejected. */

export const idParam = z.object({ id: z.uuid('id must be a UUID') });

export const pageQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().min(1).max(100).optional(),
});

const atLeastOneField = (value: object) => Object.keys(value).length > 0;
const NOTHING_TO_UPDATE = { message: 'Send at least one field to update' };

// ---------- Tags ----------

export const tagBody = z.strictObject({
  name: z.string().trim().min(1).max(50),
});

// ---------- Companies ----------

const companyName = z.string().trim().min(1).max(120);
const companyLogo = z.url().max(500).nullable();

export const createCompanyBody = z.strictObject({
  name: companyName,
  logo: companyLogo.optional(),
});

export const updateCompanyBody = z
  .strictObject({
    name: companyName.optional(),
    logo: companyLogo.optional(),
  })
  .refine(atLeastOneField, NOTHING_TO_UPDATE);

// ---------- Courses ----------

const courseTitle = z.string().trim().min(3).max(150);
const courseDescription = z.string().trim().min(1).max(5000);

export const createCourseBody = z.strictObject({
  title: courseTitle,
  description: courseDescription,
  isActive: z.boolean().optional(),
});

export const updateCourseBody = z
  .strictObject({
    title: courseTitle.optional(),
    description: courseDescription.optional(),
    isActive: z.boolean().optional(),
  })
  .refine(atLeastOneField, NOTHING_TO_UPDATE);
