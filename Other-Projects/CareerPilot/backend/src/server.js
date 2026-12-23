import app from "./app.js";
import { connectDB } from "./config/db.js";
import env from "./config/env.js";

async function startServer() {
  try {
    await connectDB();
    app.listen(env.port, () => {
      console.log(`CareerPilot API listening on http://localhost:${env.port}`);
    });
  } catch (error) {
    console.error("Failed to start server:", error.message);
    process.exit(1);
  }
}

startServer();
