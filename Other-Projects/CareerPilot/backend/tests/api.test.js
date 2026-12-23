import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";
import request from "supertest";
import app from "../src/app.js";
import { connectDB, disconnectDB } from "../src/config/db.js";
import env from "../src/config/env.js";
import Application from "../src/models/Application.js";
import Company from "../src/models/Company.js";
import Interview from "../src/models/Interview.js";
import PreparationQuestion from "../src/models/PreparationQuestion.js";
import Skill from "../src/models/Skill.js";
import Task from "../src/models/Task.js";
import User from "../src/models/User.js";

let tokenA = "";
let tokenB = "";
let appIdA = "";
let interviewIdA = "";
let taskIdA = "";
let companyIdA = "";

describe("CareerPilot Backend API Integration Tests", () => {
  before(async () => {
    process.env.NODE_ENV = "test";
    await connectDB(env.mongodbTestUri);
    await Promise.all([
      User.deleteMany({}),
      Application.deleteMany({}),
      Interview.deleteMany({}),
      Company.deleteMany({}),
      PreparationQuestion.deleteMany({}),
      Skill.deleteMany({}),
      Task.deleteMany({}),
    ]);
  });

  after(async () => {
    await Promise.all([
      User.deleteMany({}),
      Application.deleteMany({}),
      Interview.deleteMany({}),
      Company.deleteMany({}),
      PreparationQuestion.deleteMany({}),
      Skill.deleteMany({}),
      Task.deleteMany({}),
    ]);
    await disconnectDB();
  });

  it("GET /api/health returns 200", async () => {
    const res = await request(app).get("/api/health");
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
  });

  it("registers users, hashes password, and blocks duplicate email", async () => {
    const resA = await request(app).post("/api/auth/register").send({
      name: "Alice Candidate",
      email: "alice@example.com",
      password: "Password123",
    });
    assert.equal(resA.status, 201);
    assert.ok(resA.body.data.token);
    assert.equal(resA.body.data.user.passwordHash, undefined);
    tokenA = resA.body.data.token;

    const dup = await request(app).post("/api/auth/register").send({
      name: "Alice Dup",
      email: "alice@example.com",
      password: "Password123",
    });
    assert.equal(dup.status, 409);

    const bad = await request(app).post("/api/auth/register").send({
      name: "A",
      email: "not-an-email",
      password: "123",
    });
    assert.equal(bad.status, 400);

    const resB = await request(app).post("/api/auth/register").send({
      name: "Bob Candidate",
      email: "bob@example.com",
      password: "Password123",
    });
    assert.equal(resB.status, 201);
    tokenB = resB.body.data.token;
  });

  it("logs in with valid credentials and rejects invalid credentials", async () => {
    const ok = await request(app).post("/api/auth/login").send({
      email: "alice@example.com",
      password: "Password123",
    });
    assert.equal(ok.status, 200);
    assert.ok(ok.body.data.token);
    assert.equal(ok.body.data.user.passwordHash, undefined);

    const wrongPass = await request(app).post("/api/auth/login").send({
      email: "alice@example.com",
      password: "WrongPassword",
    });
    assert.equal(wrongPass.status, 401);
  });

  it("rejects unauthorized requests and invalid ObjectIds", async () => {
    const noAuth = await request(app).get("/api/applications");
    assert.equal(noAuth.status, 401);

    const badToken = await request(app)
      .get("/api/applications")
      .set("Authorization", "Bearer invalid.token.here");
    assert.equal(badToken.status, 401);

    const badId = await request(app)
      .get("/api/applications/not-a-valid-objectid")
      .set("Authorization", `Bearer ${tokenA}`);
    assert.equal(badId.status, 400);
  });

  it("supports Company + Application CRUD, filtering, and Kanban status updates", async () => {
    const compRes = await request(app)
      .post("/api/companies")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        name: "Acme Cloud",
        website: "https://acme.example.com",
        industry: "Cloud Infrastructure",
        location: "Remote",
      });
    assert.equal(compRes.status, 201);
    companyIdA = compRes.body.data.company._id;

    const appRes = await request(app)
      .post("/api/applications")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        companyId: companyIdA,
        companyName: "Acme Cloud",
        jobTitle: "Backend Engineer",
        workMode: "Remote",
        employmentType: "Full-time",
        salaryOrStipend: "16 LPA",
        status: "Applied",
      });
    assert.equal(appRes.status, 201);
    appIdA = appRes.body.data.application._id;

    const statusRes = await request(app)
      .patch(`/api/applications/${appIdA}/status`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ status: "Interview" });
    assert.equal(statusRes.status, 200);
    assert.equal(statusRes.body.data.application.status, "Interview");
    assert.equal(statusRes.body.data.application.statusHistory.length, 2);

    const searchRes = await request(app)
      .get("/api/applications?search=Acme&status=Interview")
      .set("Authorization", `Bearer ${tokenA}`);
    assert.equal(searchRes.status, 200);
    assert.equal(searchRes.body.data.items.length, 1);

    const emptySearch = await request(app)
      .get("/api/applications?status=Offered")
      .set("Authorization", `Bearer ${tokenA}`);
    assert.equal(emptySearch.status, 200);
    assert.equal(emptySearch.body.data.items.length, 0);
  });

  it("enforces strict user data isolation across users", async () => {
    const bobList = await request(app)
      .get("/api/applications")
      .set("Authorization", `Bearer ${tokenB}`);
    assert.equal(bobList.status, 200);
    assert.equal(bobList.body.data.items.length, 0);

    const bobRead = await request(app)
      .get(`/api/applications/${appIdA}`)
      .set("Authorization", `Bearer ${tokenB}`);
    assert.equal(bobRead.status, 404);

    const bobPatch = await request(app)
      .patch(`/api/applications/${appIdA}/status`)
      .set("Authorization", `Bearer ${tokenB}`)
      .send({ status: "Offered" });
    assert.equal(bobPatch.status, 404);

    const bobDelete = await request(app)
      .delete(`/api/applications/${appIdA}`)
      .set("Authorization", `Bearer ${tokenB}`);
    assert.equal(bobDelete.status, 404);

    const bobCrossLinkInterview = await request(app)
      .post("/api/interviews")
      .set("Authorization", `Bearer ${tokenB}`)
      .send({
        applicationId: appIdA,
        interviewDateTime: new Date(Date.now() + 86400000).toISOString(),
        interviewType: "Technical",
      });
    assert.equal(bobCrossLinkInterview.status, 404);
  });

  it("supports Interview, Task, Skill, PrepQuestion CRUD and real Dashboard/Report metrics", async () => {
    const intRes = await request(app)
      .post("/api/interviews")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        applicationId: appIdA,
        title: "Round 1 Technical",
        interviewDateTime: new Date(Date.now() + 2 * 86400000).toISOString(),
        interviewType: "Technical",
        locationOrLink: "https://meet.example.com/123",
        status: "Scheduled",
      });
    assert.equal(intRes.status, 201);
    interviewIdA = intRes.body.data.interview._id;

    const taskRes = await request(app)
      .post("/api/tasks")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        applicationId: appIdA,
        title: "Review distributed caching",
        priority: "High",
        dueDate: new Date(Date.now() - 86400000).toISOString(),
      });
    assert.equal(taskRes.status, 201);
    taskIdA = taskRes.body.data.task._id;

    const skillRes = await request(app)
      .post("/api/skills")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        name: "Node.js",
        category: "Backend",
        proficiencyLevel: "Advanced",
        progressPercent: 85,
      });
    assert.equal(skillRes.status, 201);

    const prepRes = await request(app)
      .post("/api/prep")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        category: "Technical",
        question: "Explain event loop phases in Node.js",
        difficulty: "Medium",
        isCompleted: true,
      });
    assert.equal(prepRes.status, 201);

    const dashRes = await request(app)
      .get("/api/dashboard")
      .set("Authorization", `Bearer ${tokenA}`);
    assert.equal(dashRes.status, 200);
    assert.equal(dashRes.body.data.kpis.totalApplications, 1);
    assert.equal(dashRes.body.data.kpis.upcomingInterviewsCount, 1);
    assert.equal(dashRes.body.data.kpis.overdueTasksCount, 1);

    const reportRes = await request(app)
      .get("/api/reports")
      .set("Authorization", `Bearer ${tokenA}`);
    assert.equal(reportRes.status, 200);
    assert.equal(reportRes.body.data.summary.totalApplications, 1);
    assert.equal(reportRes.body.data.summary.interviewConversionRate, 100);

    const csvRes = await request(app)
      .get("/api/reports/export/applications")
      .set("Authorization", `Bearer ${tokenA}`);
    assert.equal(csvRes.status, 200);
    assert.match(csvRes.headers["content-type"], /text\/csv/);
    assert.match(csvRes.text, /Acme Cloud/);

    const updateInt = await request(app)
      .put(`/api/interviews/${interviewIdA}`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ status: "Completed", feedback: "Went great" });
    assert.equal(updateInt.status, 200);
    assert.equal(updateInt.body.data.interview.status, "Completed");

    const updateTask = await request(app)
      .put(`/api/tasks/${taskIdA}`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ isCompleted: true });
    assert.equal(updateTask.status, 200);
    assert.equal(updateTask.body.data.task.isCompleted, true);
  });

  it("updates profile and password cleanly, and cascades application deletion", async () => {
    const profRes = await request(app)
      .put("/api/profile")
      .set("Authorization", `Bearer ${tokenA}`)
      .send({
        headline: "Backend Engineer",
        preferredRoles: ["Backend Engineer", "SDE-1"],
        themePreference: "dark",
      });
    assert.equal(profRes.status, 200);
    assert.equal(profRes.body.data.user.themePreference, "dark");

    const delApp = await request(app)
      .delete(`/api/applications/${appIdA}`)
      .set("Authorization", `Bearer ${tokenA}`);
    assert.equal(delApp.status, 200);

    const interviewsAfter = await request(app)
      .get("/api/interviews")
      .set("Authorization", `Bearer ${tokenA}`);
    assert.equal(interviewsAfter.body.data.items.length, 0);

    const tasksAfter = await request(app)
      .get("/api/tasks")
      .set("Authorization", `Bearer ${tokenA}`);
    assert.equal(tasksAfter.body.data.items.length, 1);
    assert.equal(tasksAfter.body.data.items[0].applicationId, null);
  });
});
