import { z } from "zod";
import mongoose from "mongoose";
import {
  APPLICATION_STATUSES,
  EMPLOYMENT_TYPES,
  WORK_MODES,
} from "../models/Application.js";
import { INTERVIEW_STATUSES, INTERVIEW_TYPES } from "../models/Interview.js";
import { PROFICIENCY_LEVELS } from "../models/Skill.js";
import { TASK_PRIORITIES } from "../models/Task.js";

const optionalUrl = z
  .string()
  .trim()
  .max(500)
  .refine(
    (val) => val === "" || /^https?:\/\/.+/i.test(val),
    "Must be a valid http(s) URL"
  )
  .optional()
  .default("");

const optionalObjectId = z
  .string()
  .trim()
  .nullable()
  .optional()
  .refine(
    (val) => !val || mongoose.Types.ObjectId.isValid(val),
    "Invalid reference ID"
  );

const optionalDate = z
  .union([z.string(), z.date(), z.null()])
  .optional()
  .transform((val) => {
    if (!val) return null;
    const d = new Date(val);
    return Number.isNaN(d.getTime()) ? "INVALID_DATE" : d;
  })
  .refine((val) => val !== "INVALID_DATE", "Invalid date value");

export const registerSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
  email: z.string().trim().toLowerCase().email("Valid email is required"),
  password: z
    .string()
    .min(6, "Password must be at least 6 characters")
    .max(128, "Password cannot exceed 128 characters"),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Valid email is required"),
  password: z.string().min(1, "Password is required"),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  email: z.string().trim().toLowerCase().email().optional(),
  headline: z.string().trim().max(160).optional(),
  careerObjective: z.string().trim().max(1000).optional(),
  education: z
    .object({
      institution: z.string().trim().max(140).optional().default(""),
      degree: z.string().trim().max(120).optional().default(""),
      fieldOfStudy: z.string().trim().max(120).optional().default(""),
      graduationYear: z.string().trim().max(20).optional().default(""),
      gpa: z.string().trim().max(20).optional().default(""),
    })
    .optional(),
  preferredRoles: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
  preferredLocations: z.array(z.string().trim().min(1).max(80)).max(20).optional(),
  profileSkills: z.array(z.string().trim().min(1).max(80)).max(50).optional(),
  themePreference: z.enum(["light", "dark", "system"]).optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  newPassword: z.string().min(6, "New password must be at least 6 characters").max(128),
});

export const applicationSchema = z.object({
  companyId: optionalObjectId,
  companyName: z.string().trim().min(1, "Company name is required").max(120),
  jobTitle: z.string().trim().min(1, "Job title is required").max(140),
  jobDescription: z.string().trim().max(10000).optional().default(""),
  companyWebsite: optionalUrl,
  applicationUrl: optionalUrl,
  jobLocation: z.string().trim().max(120).optional().default(""),
  workMode: z.enum(WORK_MODES).optional().default("On-site"),
  employmentType: z.enum(EMPLOYMENT_TYPES).optional().default("Full-time"),
  salaryOrStipend: z.string().trim().max(80).optional().default(""),
  applicationDate: optionalDate,
  applicationDeadline: optionalDate,
  status: z.enum(APPLICATION_STATUSES).optional().default("Applied"),
  recruiterName: z.string().trim().max(120).optional().default(""),
  recruiterEmail: z
    .string()
    .trim()
    .max(160)
    .refine((v) => v === "" || /^\S+@\S+\.\S+$/.test(v), "Invalid recruiter email")
    .optional()
    .default(""),
  notes: z.string().trim().max(5000).optional().default(""),
});

export const applicationUpdateSchema = applicationSchema.partial();

export const applicationStatusSchema = z.object({
  status: z.enum(APPLICATION_STATUSES),
});

export const interviewSchema = z.object({
  applicationId: z
    .string()
    .trim()
    .refine((val) => mongoose.Types.ObjectId.isValid(val), "Valid applicationId is required"),
  title: z.string().trim().max(140).optional().default(""),
  interviewDateTime: z
    .union([z.string(), z.date()])
    .transform((val) => new Date(val))
    .refine((d) => !Number.isNaN(d.getTime()), "Valid interview date and time is required"),
  interviewType: z.enum(INTERVIEW_TYPES).optional().default("Technical"),
  locationOrLink: z.string().trim().max(400).optional().default(""),
  prepNotes: z.string().trim().max(5000).optional().default(""),
  status: z.enum(INTERVIEW_STATUSES).optional().default("Scheduled"),
  feedback: z.string().trim().max(5000).optional().default(""),
});

export const interviewUpdateSchema = interviewSchema.partial();

export const companySchema = z.object({
  name: z.string().trim().min(1, "Company name is required").max(120),
  website: optionalUrl,
  industry: z.string().trim().max(100).optional().default(""),
  description: z.string().trim().max(2000).optional().default(""),
  location: z.string().trim().max(120).optional().default(""),
  size: z.string().trim().max(60).optional().default(""),
  importantLinks: z
    .array(
      z.object({
        label: z.string().trim().min(1).max(80),
        url: z.string().trim().min(1).max(500),
      })
    )
    .max(20)
    .optional()
    .default([]),
  researchNotes: z.string().trim().max(5000).optional().default(""),
  recruiterName: z.string().trim().max(120).optional().default(""),
  recruiterEmail: z
    .string()
    .trim()
    .max(160)
    .refine((v) => v === "" || /^\S+@\S+\.\S+$/.test(v), "Invalid recruiter email")
    .optional()
    .default(""),
  recruiterLinkedIn: optionalUrl,
});

export const companyUpdateSchema = companySchema.partial();

export const prepQuestionSchema = z.object({
  category: z.string().trim().min(1, "Category is required").max(60),
  question: z.string().trim().min(1, "Question is required").max(500),
  answerNotes: z.string().trim().max(8000).optional().default(""),
  difficulty: z.enum(["Easy", "Medium", "Hard"]).optional().default("Medium"),
  tags: z.array(z.string().trim().min(1).max(40)).max(15).optional().default([]),
  resourceUrl: optionalUrl,
  isCompleted: z.boolean().optional().default(false),
});

export const prepQuestionUpdateSchema = prepQuestionSchema.partial();

export const skillSchema = z.object({
  name: z.string().trim().min(1, "Skill name is required").max(80),
  category: z.string().trim().min(1, "Category is required").max(60),
  proficiencyLevel: z.enum(PROFICIENCY_LEVELS).optional().default("Beginner"),
  progressPercent: z.coerce.number().min(0).max(100).optional().default(0),
  learningResources: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(120),
        url: z.string().trim().max(500).optional().default(""),
      })
    )
    .max(20)
    .optional()
    .default([]),
  targetDate: optionalDate,
  isCompleted: z.boolean().optional().default(false),
  notes: z.string().trim().max(2000).optional().default(""),
});

export const skillUpdateSchema = skillSchema.partial();

export const taskSchema = z.object({
  applicationId: optionalObjectId,
  title: z.string().trim().min(1, "Task title is required").max(160),
  description: z.string().trim().max(2000).optional().default(""),
  priority: z.enum(TASK_PRIORITIES).optional().default("Medium"),
  dueDate: optionalDate,
  category: z.string().trim().max(60).optional().default("General"),
  isCompleted: z.boolean().optional().default(false),
});

export const taskUpdateSchema = taskSchema.partial();
