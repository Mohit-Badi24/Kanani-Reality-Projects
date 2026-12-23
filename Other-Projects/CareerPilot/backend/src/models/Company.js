import mongoose from "mongoose";

const importantLinkSchema = new mongoose.Schema(
  {
    label: { type: String, required: true, trim: true, maxlength: 80 },
    url: { type: String, required: true, trim: true, maxlength: 500 },
  },
  { _id: false }
);

const companySchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: [true, "Company name is required"],
      trim: true,
      maxlength: 120,
    },
    website: { type: String, trim: true, maxlength: 300, default: "" },
    industry: { type: String, trim: true, maxlength: 100, default: "" },
    description: { type: String, trim: true, maxlength: 2000, default: "" },
    location: { type: String, trim: true, maxlength: 120, default: "" },
    size: { type: String, trim: true, maxlength: 60, default: "" },
    importantLinks: { type: [importantLinkSchema], default: [] },
    researchNotes: { type: String, trim: true, maxlength: 5000, default: "" },
    recruiterName: { type: String, trim: true, maxlength: 120, default: "" },
    recruiterEmail: { type: String, trim: true, maxlength: 160, default: "" },
    recruiterLinkedIn: { type: String, trim: true, maxlength: 300, default: "" },
  },
  { timestamps: true }
);

companySchema.index({ userId: 1, name: 1 });

export default mongoose.model("Company", companySchema);
