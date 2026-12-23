import bcrypt from "bcryptjs";
import { connectDB, disconnectDB } from "../config/db.js";
import Application from "../models/Application.js";
import Company from "../models/Company.js";
import Interview from "../models/Interview.js";
import PreparationQuestion from "../models/PreparationQuestion.js";
import Skill from "../models/Skill.js";
import Task from "../models/Task.js";
import User from "../models/User.js";

async function runSeed() {
  await connectDB();

  const demoEmail = "alex.student@careerpilot.dev";
  let user = await User.findOne({ email: demoEmail });

  if (user) {
    console.log(`Demo user already exists (${demoEmail}). Skipping re-seed.`);
    await disconnectDB();
    return;
  }

  const passwordHash = await bcrypt.hash("DemoPass123!", 12);
  user = await User.create({
    name: "Alex Rivera",
    email: demoEmail,
    passwordHash,
    headline: "Final Year CS Undergrad • Full-Stack & Backend Engineering",
    careerObjective:
      "Seeking a 2027 Software Engineer or Backend Engineer new-grad role where I can build reliable distributed systems and developer tools.",
    education: {
      institution: "State Institute of Technology",
      degree: "B.Tech",
      fieldOfStudy: "Computer Science & Engineering",
      graduationYear: "2027",
      gpa: "8.9 / 10",
    },
    preferredRoles: ["Software Engineer", "Backend Developer", "Full-Stack Engineer"],
    preferredLocations: ["Bengaluru", "Hyderabad", "Remote"],
    profileSkills: ["JavaScript", "Node.js", "React", "MongoDB", "PostgreSQL", "System Design"],
    themePreference: "light",
  });

  const companies = await Company.insertMany([
    {
      userId: user._id,
      name: "LinearFlow Systems",
      website: "https://example.com/linearflow",
      industry: "Developer Tools",
      location: "Remote",
      size: "50-200",
      description: "Engineering workflow and issue tracking platform for modern product teams.",
      researchNotes: "Focuses on low-latency sync engines, clean keyboard-first UX, and strong TypeScript/Node fundamentals.",
      recruiterName: "Maya Lin",
      recruiterEmail: "maya@example.com",
      importantLinks: [{ label: "Engineering Blog", url: "https://example.com/blog" }],
    },
    {
      userId: user._id,
      name: "FinLedger Cloud",
      website: "https://example.com/finledger",
      industry: "FinTech",
      location: "Bengaluru",
      size: "200-500",
      description: "Real-time payment reconciliation and ledger APIs for SaaS companies.",
      researchNotes: "Expect questions on idempotency, SQL transactions, and API rate limiting.",
      recruiterName: "Rohan Mehta",
      recruiterEmail: "rohan@example.com",
    },
    {
      userId: user._id,
      name: "OrbitData AI",
      website: "https://example.com/orbitdata",
      industry: "Data & Analytics",
      location: "Hyderabad",
      size: "100-250",
      description: "Self-serve telemetry and product analytics workspace.",
      researchNotes: "Strong emphasis on React performance, charting, and MongoDB aggregation pipelines.",
    },
  ]);

  const now = Date.now();
  const day = 24 * 60 * 60 * 1000;

  const apps = await Application.insertMany([
    {
      userId: user._id,
      companyId: companies[0]._id,
      companyName: companies[0].name,
      jobTitle: "Junior Full-Stack Engineer",
      jobLocation: "Remote",
      workMode: "Remote",
      employmentType: "Full-time",
      salaryOrStipend: "18 LPA",
      applicationDate: new Date(now - 22 * day),
      status: "Interview",
      recruiterName: "Maya Lin",
      recruiterEmail: "maya@example.com",
      notes: "Completed take-home API exercise; technical deep-dive scheduled.",
      statusHistory: [
        { status: "Applied", changedAt: new Date(now - 22 * day) },
        { status: "Assessment", changedAt: new Date(now - 15 * day) },
        { status: "Interview", changedAt: new Date(now - 6 * day) },
      ],
    },
    {
      userId: user._id,
      companyId: companies[1]._id,
      companyName: companies[1].name,
      jobTitle: "Backend Engineering Intern",
      jobLocation: "Bengaluru",
      workMode: "Hybrid",
      employmentType: "Internship",
      salaryOrStipend: "55,000 / month",
      applicationDate: new Date(now - 16 * day),
      status: "Shortlisted",
      recruiterName: "Rohan Mehta",
      recruiterEmail: "rohan@example.com",
      notes: "Passed OA + system round. Waiting on final HR slot.",
      statusHistory: [
        { status: "Applied", changedAt: new Date(now - 16 * day) },
        { status: "Interview", changedAt: new Date(now - 9 * day) },
        { status: "Shortlisted", changedAt: new Date(now - 2 * day) },
      ],
    },
    {
      userId: user._id,
      companyId: companies[2]._id,
      companyName: companies[2].name,
      jobTitle: "Software Engineer - Frontend",
      jobLocation: "Hyderabad",
      workMode: "On-site",
      employmentType: "Full-time",
      salaryOrStipend: "15 LPA",
      applicationDate: new Date(now - 40 * day),
      status: "Offered",
      notes: "Offer letter received! Review compensation breakdown before Friday.",
      statusHistory: [
        { status: "Applied", changedAt: new Date(now - 40 * day) },
        { status: "Interview", changedAt: new Date(now - 28 * day) },
        { status: "Offered", changedAt: new Date(now - 4 * day) },
      ],
    },
    {
      userId: user._id,
      companyName: "NovaScale Labs",
      jobTitle: "SDE-1 (Campus Drive)",
      jobLocation: "Pune",
      workMode: "Hybrid",
      employmentType: "Full-time",
      salaryOrStipend: "12 LPA",
      applicationDate: new Date(now - 8 * day),
      applicationDeadline: new Date(now + 10 * day),
      status: "Applied",
      notes: "Submitted via campus placement portal.",
    },
    {
      userId: user._id,
      companyName: "CloudHarbor",
      jobTitle: "Platform Engineering Intern",
      jobLocation: "Remote",
      workMode: "Remote",
      employmentType: "Internship",
      salaryOrStipend: "40,000 / month",
      applicationDate: new Date(now - 35 * day),
      status: "Rejected",
      notes: "Did not clear final architecture round; review Kubernetes networking.",
    },
    {
      userId: user._id,
      companyName: "VertexPay",
      jobTitle: "Associate Software Engineer",
      jobLocation: "Bengaluru",
      workMode: "On-site",
      employmentType: "Full-time",
      salaryOrStipend: "16 LPA",
      applicationDate: new Date(now - 2 * day),
      applicationDeadline: new Date(now + 14 * day),
      status: "Wishlist",
      notes: "Tailor resume to highlight MongoDB indexing & Node.js REST work.",
    },
  ]);

  await Interview.insertMany([
    {
      userId: user._id,
      applicationId: apps[0]._id,
      title: "Backend & Architecture Deep Dive",
      interviewDateTime: new Date(now + 2 * day),
      interviewType: "Technical",
      locationOrLink: "https://meet.example.com/linearflow-tech",
      prepNotes: "Review event loop, REST idempotency, and MongoDB query optimization.",
      status: "Scheduled",
    },
    {
      userId: user._id,
      applicationId: apps[1]._id,
      title: "Hiring Manager & Culture Conversation",
      interviewDateTime: new Date(now + 4 * day),
      interviewType: "HR",
      locationOrLink: "https://meet.example.com/finledger-hr",
      prepNotes: "Prepare STAR examples around teamwork and debugging under pressure.",
      status: "Scheduled",
    },
    {
      userId: user._id,
      applicationId: apps[2]._id,
      title: "React Performance & State Architecture",
      interviewDateTime: new Date(now - 18 * day),
      interviewType: "Technical",
      locationOrLink: "On-site Panel B",
      prepNotes: "Discussed memoization, virtualization, and clean API caching.",
      status: "Completed",
      feedback: "Strong understanding of component composition and clean state flow.",
    },
  ]);

  await PreparationQuestion.insertMany([
    {
      userId: user._id,
      category: "Technical",
      question: "Explain how JWT authentication works and how you prevent common token vulnerabilities.",
      answerNotes: "Stateless signed token (Header.Payload.Signature), short expiry, HTTPS, never store secrets in client, validate signature & subject on every protected route.",
      difficulty: "Medium",
      tags: ["Auth", "Security", "Backend"],
      isCompleted: true,
      completedAt: new Date(now - 5 * day),
    },
    {
      userId: user._id,
      category: "DSA",
      question: "Sliding Window Maximum & Two Pointer Patterns",
      answerNotes: "Use a monotonic deque in O(n) time to track max indices within window size k.",
      difficulty: "Hard",
      tags: ["Arrays", "Deque", "DSA"],
      isCompleted: false,
    },
    {
      userId: user._id,
      category: "HR",
      question: "Tell me about a time you resolved a disagreement or tricky bug in a team project.",
      answerNotes: "Use STAR format: Situation, Task, Action (reproducible test + clear communication), Result.",
      difficulty: "Easy",
      tags: ["Behavioral", "STAR"],
      isCompleted: true,
      completedAt: new Date(now - 3 * day),
    },
    {
      userId: user._id,
      category: "Project",
      question: "Walk through CareerPilot architecture: schema design, user isolation, and aggregation queries.",
      answerNotes: "Highlight MongoDB indexing on userId, Zod request validation, JWT middleware, and real-time conversion analytics.",
      difficulty: "Medium",
      tags: ["MERN", "Architecture"],
      isCompleted: false,
    },
  ]);

  await Skill.insertMany([
    {
      userId: user._id,
      name: "Node.js & Express REST APIs",
      category: "Backend",
      proficiencyLevel: "Advanced",
      progressPercent: 90,
      targetDate: new Date(now + 15 * day),
      learningResources: [{ title: "Express Official Guide", url: "https://expressjs.com" }],
      isCompleted: false,
    },
    {
      userId: user._id,
      name: "Data Structures & Algorithms (Graphs & DP)",
      category: "DSA",
      proficiencyLevel: "Intermediate",
      progressPercent: 65,
      targetDate: new Date(now + 30 * day),
      isCompleted: false,
    },
    {
      userId: user._id,
      name: "MongoDB Indexing & Aggregations",
      category: "Databases",
      proficiencyLevel: "Intermediate",
      progressPercent: 100,
      isCompleted: true,
    },
  ]);

  await Task.insertMany([
    {
      userId: user._id,
      applicationId: apps[0]._id,
      title: "Review system design notes before LinearFlow interview",
      description: "Focus on API pagination, rate limiting, and database indexes.",
      priority: "High",
      dueDate: new Date(now + 1 * day),
      category: "Interview Prep",
      isCompleted: false,
    },
    {
      userId: user._id,
      applicationId: apps[5]._id,
      title: "Tailor resume and submit VertexPay application",
      description: "Highlight Node.js & MongoDB backend projects before deadline.",
      priority: "Urgent",
      dueDate: new Date(now - 1 * day),
      category: "Application",
      isCompleted: false,
    },
    {
      userId: user._id,
      applicationId: apps[2]._id,
      title: "Send thank-you & offer clarification email to OrbitData AI",
      priority: "Medium",
      dueDate: new Date(now - 4 * day),
      category: "Follow-up",
      isCompleted: true,
      completedAt: new Date(now - 3 * day),
    },
  ]);

  console.log(`Seeded demo account: ${demoEmail} / DemoPass123!`);
  await disconnectDB();
}

runSeed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
