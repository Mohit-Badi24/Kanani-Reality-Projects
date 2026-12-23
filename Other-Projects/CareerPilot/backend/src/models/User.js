import mongoose from "mongoose";

const educationSchema = new mongoose.Schema(
  {
    institution: { type: String, trim: true, maxlength: 140, default: "" },
    degree: { type: String, trim: true, maxlength: 120, default: "" },
    fieldOfStudy: { type: String, trim: true, maxlength: 120, default: "" },
    graduationYear: { type: String, trim: true, maxlength: 20, default: "" },
    gpa: { type: String, trim: true, maxlength: 20, default: "" },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
      minlength: [2, "Name must be at least 2 characters"],
      maxlength: [80, "Name cannot exceed 80 characters"],
    },
    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, "Please provide a valid email address"],
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    headline: { type: String, trim: true, maxlength: 160, default: "" },
    careerObjective: { type: String, trim: true, maxlength: 1000, default: "" },
    education: { type: educationSchema, default: () => ({}) },
    preferredRoles: { type: [String], default: [] },
    preferredLocations: { type: [String], default: [] },
    profileSkills: { type: [String], default: [] },
    themePreference: {
      type: String,
      enum: ["light", "dark", "system"],
      default: "light",
    },
  },
  { timestamps: true }
);

export default mongoose.model("User", userSchema);
