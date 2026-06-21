// src/types.ts
// Shared TypeScript interfaces, types, and structures for the MMU Laboratory Applet

export interface PageTableEntry {
  vpn: number;      // 20-bit Virtual Page Number (Hex representation)
  ppn: number;      // 20-bit Physical Page Number (Hex representation)
  valid: boolean;   // V bit
  read: boolean;    // R bit
  write: boolean;   // W bit
  execute: boolean; // X bit
  user: boolean;    // U bit (1: User page, 0: Supervisor code page)
}

export interface TlbEntry {
  valid: boolean;
  vpn: number;
  asid: number;
  ppn: number;
  r: boolean;
  w: boolean;
  x: boolean;
  u: boolean;
}

export interface TlbSet {
  ways: TlbEntry[];
  plru: number; // 3-bit binary tree PLRU bits
}

export interface SimulationLog {
  cycle: number;
  fsmState: "S_IDLE" | "S_HIT" | "S_MISS" | "S_WAITRF";
  action: string;
  details: string;
  type: "info" | "success" | "warn" | "error";
}

export interface SynthesisStats {
  sets: number;
  ways: number;
  gateCount: number;
  lutCount: number;
  ffCount: number;
  bramCount: number;
  fmaxMhz: number;
  powerMw: number;
}

export interface QuestionQuiz {
  id: number;
  question: string;
  options: string[];
  answerIndex: number;
  explanation: string;
}

export interface InterviewQA {
  q: string;
  a: string;
}
