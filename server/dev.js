// Local dev server: mounts the same handlers that Vercel runs as serverless functions.
import "dotenv/config";
import express from "express";
import chat from "../api/chat.js";
import summary from "../api/summary.js";
import invoices from "../api/invoices.js";

const app = express();
app.use(express.json());
app.post("/api/chat", chat);
app.get("/api/summary", summary);
app.get("/api/invoices", invoices);
const port = process.env.PORT || 4000;
app.listen(port, () => console.log(`API on http://localhost:${port}`));
