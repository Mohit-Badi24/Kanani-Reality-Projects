import mongoose from "mongoose";

export const APPLICATION_STATUSES = [
  "Wishlist",
  "Applied",
  "Assessment",
  "Interview",
  "Shortlisted",
  "Offered",
  "Rejected",
  "Withdrawn",
];

export const WORK_MODES = ["Remote", "Hybrid", "On-site"];
export const EMPLOYMENT_TYPES = ["Full-time", "Internship", "Part-time"];

const statusHistorySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: APPLICATION_STATUSES,
      required: true,
    },
    changedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const applicationSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    companyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Company",
      default: null,
    },
    companyName: {
      type: String,
      required: [true, "Company name is required"],
      trim: true,
      maxlength: 120,
    },
    jobTitle: {
      type: String,
      required: [true, "Job title is required"],
      trim: true,
      maxlength: 140,
    },
    jobDescription: { type: String, trim: true, maxlength: 10000, default: "" },
    companyWebsite: { type: String, trim: true, maxlength: 300, default: "" },
    applicationUrl: { type: String, trim: true, maxlength: 500, default: "" },
    jobLocation: { type: String, trim: true, maxlength: 120, default: "" },
    workMode: {
      type: String,
      enum: WORK_MODES,
      default: "On-site",
    },
    employmentType: {
      type: String,
      enum: EMPLOYMENT_TYPES,
      default: "Full-time",
    },
    salaryOrStipend: { type: String, trim: true, maxlength: 80, default: "" },
    applicationDate: {
      type: Date,
      default: Date.now,
    },
    applicationDeadline: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: APPLICATION_STATUSES,
      default: "Applied",
    },
    recruiterName: { type: String, trim: true, maxlength: 120, default: "" },
    recruiterEmail: { type: String, trim: true, maxlength: 160, default: "" },
    notes: { type: String, trim: true, maxlength: 5000, default: "" },
    statusHistory: {
      type: [statusHistorySchema],
      default: function () {
        return [{ status: this.status || "Applied", changedAt: new Date() }];
      },
    },
  },
  { timestamps: true }
);

applicationSchema.index({ userId: 1, status: 1, applicationDate: -1 });
applicationSchema.index({ userId: 1, companyName: 1 });
applicationSchema.index({ userId: 1, createdAt: -1 });

export default mongoose.model("Application", applicationSchema);
