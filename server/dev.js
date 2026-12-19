// Local dev server: mounts the same handlers that Vercel runs as serverless functions.
import "dotenv/config";
import express from "express";
import chat from "../api/chat.js";
import health from "../api/health.js";

const app = express();
app.use(express.json({ limit: "4mb" }));
app.post("/api/chat", chat);
app.get("/api/health", health);
const port = process.env.PORT || 4000;
app.listen(port, () => console.log(`API on http://localhost:${port}`));
