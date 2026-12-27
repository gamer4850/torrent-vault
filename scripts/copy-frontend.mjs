import { cpSync, mkdirSync, rmSync } from "node:fs";

rmSync("public", { recursive: true, force: true });
mkdirSync("public", { recursive: true });
cpSync("frontend", "public", { recursive: true });
console.log("Frontend copied to public/ for Vercel static hosting.");
