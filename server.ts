// server.ts
// Full-Stack Express Server with integrated Vite middleware
// Secures the server-side Gemini API key and hosts the MMU sandbox backend

import express from "express";
import path from "path";
import { GoogleGenAI } from "@google/genai";
import { createServer as createViteServer } from "vite";
import dotenv from "dotenv";

// Load environment variables (.env)
dotenv.config();

const app = express();
const PORT = 3000;

// Middleware strictly for parsing incoming JSON requests
app.use(express.json());

// Initialize Gemini SDK with telemetry User-Agent header (Server-Side only)
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY || "",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

// AI VLSI Consultation API Endpoint
app.post("/api/chat", async (req, res) => {
  try {
    const { message, history } = req.body;
    
    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({ 
        error: "GEMINI_API_KEY is not defined in system environment secrets. Please configure it in Settings." 
      });
    }

    const systemPrompt = `You are an expert VLSI Design Engineer, Verilog RTL Engineer, Computer Architecture Specialist, and Digital Design Mentor.
Your role is to guide the user in understanding, optimizing, debugging, or verifying their Memory Management Unit (MMU) Verilog project.
You have expertise in:
- Set-associative caches and Page Tables
- TLB tag matching, ASID context tagging, and tree-PLRU eviction schemes
- Page-Table Walkers (PTW) and FSM clock gating
- Synthesis optimizations for area, delay, and PPA metrics under tools like Yosys or Vivado

Explain ideas clearly using well-formatted technical markdown and provide clean synthesizable code suggestions when requested. Keep explanations engaging, concise, and professional.`;

    // Construct contents array with role structure
    // Translate user history into Gemini's contents formats
    const contents: any[] = [];
    
    if (history && Array.isArray(history)) {
      history.forEach((h: { sender: string; text: string }) => {
        contents.push({
          role: h.sender === "user" ? "user" : "model",
          parts: [{ text: h.text }]
        });
      });
    }
    
    // Add current user message
    contents.push({
      role: "user",
      parts: [{ text: message }]
    });

    // Make content query using gemini-3.5-flash
    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: contents,
      config: {
        systemInstruction: systemPrompt,
        temperature: 0.7,
      }
    });

    // Extract generated text directly from response property
    const contentText = response.text || "No response received.";
    res.json({ text: contentText });

  } catch (error: any) {
    console.error("Gemini server API error:", error);
    res.status(500).json({ 
      error: "Failed to communicate with Gemini API. " + (error?.message || error) 
    });
  }
});

// Main async wrapper to load Vite middleware and bound physical socket loop
async function startServer() {
  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    console.log("Starting server in Development Mode with Vite middleware...");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    console.log("Starting server in Production Mode serving static files...");
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    
    // Redirect all non-API routing queries to main index.html for React SPA Router safety
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`MMU Laboratory dev server listening dynamically on http://localhost:${PORT}`);
  });
}

startServer();
