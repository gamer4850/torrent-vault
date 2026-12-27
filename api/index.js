import express from "express";
import { createApp } from "../backend/src/app.js";

// Import Express explicitly so Vercel detects this as an Express application.
const app = createApp();

export default app;
