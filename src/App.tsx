// src/App.tsx
// Memory Management Unit (MMU) Design & Verification Lab Sandbox
// Interactive Full-Stack educational workstation powered by standard Web Visualizers

import React, { useState, useEffect, useRef } from "react";
import { 
  Cpu, Shield, Terminal, Settings, RefreshCw, Send, User, 
  ChevronRight, Download, Copy, Play, ArrowRight, Check, AlertTriangle, 
  CheckCircle2, Search, FileCode, Layers, Radio, Sparkles, BookOpen, 
  ChevronDown, HelpCircle, HardDrive, ListCollapse
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { interviewQuestions, quizQuestions, verilogFiles } from "./data";
import { PageTableEntry, TlbEntry, TlbSet, SimulationLog, SynthesisStats } from "./types";

export default function App() {
  // Global View tabs: "visualizer" | "code" | "synthesis" | "quiz" | "interviews" | "advisor"
  const [activeTab, setActiveTab] = useState<string>("visualizer");

  // --- 1. SIMULATOR STATE ---
  // Parameterized inputs
  const [translateEn, setTranslateEn] = useState<boolean>(true);
  const [satpBasePpn, setSatpBasePpn] = useState<string>("10000"); // Hex
  const [csrAsid, setCsrAsid] = useState<string>("AA"); // Hex
  const [reqVa, setReqVa] = useState<string>("00A345BC"); // Hex VA
  const [reqAcc, setReqAcc] = useState<string>("01"); // "00": IF, "01": LD, "10": ST
  const [reqPriv, setReqPriv] = useState<string>("0"); // "0": User, "1": Supervisor

  // Compiled Simulation outputs
  const [rspValid, setRspValid] = useState<boolean>(false);
  const [rspPa, setRspPa] = useState<string>("");
  const [rspFault, setRspFault] = useState<boolean>(false);
  const [rspXFault, setRspXFault] = useState<boolean>(false);

  // Simulation Clock Engine
  const [fsmState, setFsmState] = useState<"S_IDLE" | "S_HIT" | "S_MISS" | "S_WAITRF">("S_IDLE");
  const [cycleCount, setCycleCount] = useState<number>(0);
  const [simLogs, setSimLogs] = useState<SimulationLog[]>([]);
  const [isSimRunning, setIsSimRunning] = useState<boolean>(false);
  
  // Highlighting active visual paths
  const [activeVisualBlock, setActiveVisualBlock] = useState<string>("idle");

  // PLRU / TLB Caching database
  // 16 Sets, 4 Ways per set
  const [tlbSets, setTlbSets] = useState<TlbSet[]>(() => {
    return Array.from({ length: 16 }, () => ({
      ways: Array.from({ length: 4 }, () => ({
        valid: false,
        vpn: 0,
        asid: 0,
        ppn: 0,
        r: false,
        w: false,
        x: false,
        u: false
      })),
      plru: 0 // 3-bit PLRU state (binary tree: bits 2, 1, 0)
    }));
  });

  // Simple Flat Page Table Database (indexed by VPN VPN[11:0] in memory hex)
  const [pageTable, setPageTable] = useState<Record<string, PageTableEntry>>({
    "00A34": { vpn: 0x00A34, ppn: 0x00FF8, valid: true, read: true, write: true, execute: true, user: true },
    "001B9": { vpn: 0x001B9, ppn: 0x00EE2, valid: true, read: true, write: true, execute: false, user: true },
    "00012": { vpn: 0x00012, ppn: 0x000A2, valid: true, read: true, write: true, execute: true, user: true },
    "00034": { vpn: 0x00034, ppn: 0x00222, valid: true, read: true, write: true, execute: false, user: true },
    "00FFF": { vpn: 0x00FFF, ppn: 0x12345, valid: true, read: true, write: false, execute: false, user: false }, // Supervisor R/O
  });

  // UI inputs for modifying page table entries
  const [editVpn, setEditVpn] = useState<string>("00A34");
  const [editPpn, setEditPpn] = useState<string>("00FF8");
  const [editValid, setEditValid] = useState<boolean>(true);
  const [editRead, setEditRead] = useState<boolean>(true);
  const [editWrite, setEditWrite] = useState<boolean>(true);
  const [editExecute, setEditExecute] = useState<boolean>(true);
  const [editUser, setEditUser] = useState<boolean>(true);

  // --- 2. CODE EXPORTER STATE ---
  const [selectedFile, setSelectedFile] = useState<string>("rtl/mmu.v");
  const [copiedFilename, setCopiedFilename] = useState<string | null>(null);

  // --- 3. SYNTHESIS STATE ---
  const [synthSets, setSynthSets] = useState<number>(16);
  const [synthWays, setSynthWays] = useState<number>(4);
  const [isSynthesizing, setIsSynthesizing] = useState<boolean>(false);
  const [synthConsole, setSynthConsole] = useState<string[]>([]);
  const [synthResults, setSynthResults] = useState<SynthesisStats | null>(null);

  // --- 4. QUIZ STATE ---
  const [currentQuizIndex, setCurrentQuizIndex] = useState<number>(0);
  const [selectedQuizAns, setSelectedQuizAns] = useState<number | null>(null);
  const [quizScore, setQuizScore] = useState<number>(0);
  const [showQuizExpl, setShowQuizExpl] = useState<boolean>(false);
  const [quizCompleted, setQuizCompleted] = useState<boolean>(false);

  // --- 5. INTERVIEW HUB STATE ---
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [expandedQuestion, setExpandedQuestion] = useState<number | null>(0);

  // --- 6. AI WORKSPACE STATE ---
  const [chatMessage, setChatMessage] = useState<string>("");
  const [chatHistory, setChatHistory] = useState<Array<{ sender: "user" | "ai"; text: string }>>([
    { 
      sender: "ai", 
      text: "Hello! I am your AI VLSI Tutor & MMU Architect. Ask me anything about synthesizable Verilog, Tree-PLRU, cache critical paths, or SoC memory protection schemes!" 
    }
  ]);
  const [isChatLoading, setIsChatLoading] = useState<boolean>(false);
  const chatBottomRef = useRef<HTMLDivElement>(null);

  // Helper formats
  const cleanHex = (val: string) => val.replace(/[^0-9A-Fa-f]/g, "").toUpperCase();

  // Handle active scroll inside chat
  useEffect(() => {
    chatBottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chatHistory, isChatLoading]);

  // Log function helper
  const addLog = (action: string, details: string, type: "info" | "success" | "warn" | "error" = "info") => {
    setSimLogs(prev => [
      ...prev,
      { cycle: cycleCount + 1, fsmState, action, details, type }
    ]);
  };

  // Pre-load default logs
  useEffect(() => {
    addLog("System Reset", "MMU virtual laboratory loaded successfully. Core operational.", "info");
  }, []);

  // --- 4-WAY PLRU MATH HELPERS ---
  // Pick victim way index using 3tree PLRU bits
  const plruPick = (plru: number): number => {
    const bit2 = (plru >> 2) & 1;
    const bit1 = (plru >> 1) & 1;
    const bit0 = plru & 1;
    if (bit2 === 1) {
      // Evict from right subtree (Way 2 or 3)
      return bit0 === 1 ? 3 : 2;
    } else {
      // Evict from left subtree (Way 0 or 1)
      return bit1 === 1 ? 1 : 0;
    }
  };

  // Update PLRU state following a structural access hit on a target way
  const plruUpdateOnHit = (currentPlru: number, hitWay: number): number => {
    let nextPlru = currentPlru;
    // bit 2 is Left vs Right (0: Left, 1: Right)
    // bit 1 is Left sub (0: Way 0, 1: Way 1)
    // bit 0 is Right sub (0: Way 2, 1: Way 3)
    if (hitWay < 2) {
      // Access was on Left. Set bit 2 to 1 (point eviction to Right)
      nextPlru = nextPlru | 0x4; 
      // Set bit 1 to other way on Left
      if (hitWay === 0) {
        nextPlru = nextPlru | 0x2; // point to Way 1
      } else {
        nextPlru = nextPlru & ~0x2; // point to Way 0
      }
    } else {
      // Access was on Right. Set bit 2 to 0 (point eviction to Left)
      nextPlru = nextPlru & ~0x4;
      // Set bit 0 to other way on Right
      if (hitWay === 2) {
        nextPlru = nextPlru | 0x1; // point to Way 3
      } else {
        nextPlru = nextPlru & ~0x1; // point to Way 2
      }
    }
    return nextPlru;
  };

  // --- HARDWARE CORE BEHAVIORAL SIMULATOR ---
  // Reset the MMU virtual simulation environment
  const handleResetSimulation = () => {
    setCycleCount(0);
    setFsmState("S_IDLE");
    setRspValid(false);
    setRspPa("");
    setRspFault(false);
    setRspXFault(false);
    setActiveVisualBlock("idle");
    setTlbSets(Array.from({ length: 16 }, () => ({
      ways: Array.from({ length: 4 }, () => ({
        valid: false,
        vpn: 0,
        asid: 0,
        ppn: 0,
        r: false,
        w: false,
        x: false,
        u: false
      })),
      plru: 0
    })));
    setSimLogs([]);
    addLog("Simulator Reset", "TLB flushed. FSM returned to S_IDLE. Cycle counters reset.", "warn");
  };

  // Trigger quick translation evaluation in an instant 1-step sequence
  const handleInstantEvaluate = () => {
    if (!reqVa) return;
    const cleanVa = cleanHex(reqVa).padStart(8, "0");
    const vaNum = parseInt(cleanVa, 16);
    const vpn = (vaNum >>> 12) & 0xFFFFF;
    const off = vaNum & 0xFFF;
    const vpnHex = vpn.toString(16).toUpperCase().padStart(5, "0");
    const asidNum = parseInt(cleanHex(csrAsid), 16) || 0;
    const currentBase = parseInt(cleanHex(satpBasePpn), 16) || 0x10000;
    const privNum = parseInt(reqPriv);
    
    setCycleCount(prev => prev + 1);

    if (!translateEn) {
      // Bypass direct mapping
      setRspPa(cleanVa);
      setRspValid(true);
      setRspFault(false);
      setRspXFault(false);
      setActiveVisualBlock("bypass");
      addLog("Bypass Map Active", `Virtual Address 0x${cleanVa} bypasses MMU. Translated PA=0x${cleanVa} 1:1.`, "success");
      return;
    }

    // Step-by-Step FSM logic replication
    // 1. Calculate Set index
    const setIndex = vpn % 16;
    const targetSet = tlbSets[setIndex];
    let hitWayIndex = -1;

    // Search TLB Parallel Compartments
    for (let w = 0; w < 4; w++) {
      const entry = targetSet.ways[w];
      if (entry.valid && entry.vpn === vpn && entry.asid === asidNum) {
        hitWayIndex = w;
        break;
      }
    }

    if (hitWayIndex !== -1) {
      // TLB SUCCESS HIT!
      const entry = targetSet.ways[hitWayIndex];
      
      // Update PLRU eviction bits
      const nextPlru = plruUpdateOnHit(targetSet.plru, hitWayIndex);
      setTlbSets(prev => {
        const copy = [...prev];
        copy[setIndex] = { ...copy[setIndex], plru: nextPlru };
        return copy;
      });

      // Run Combinational Permission Verification
      const isLoad = reqAcc === "01";
      const isStore = reqAcc === "10";
      const isFetch = reqAcc === "00";

      // User execution boundaries
      const userOk = privNum === 0 ? entry.u === true : true;
      const rOk = isLoad ? (entry.r && userOk) : true;
      const wOk = isStore ? (entry.w && userOk) : true;
      const xOk = isFetch ? (entry.x && userOk) : true;
      
      const allowed = entry.valid && rOk && wOk && xOk;

      if (allowed) {
        const paNum = (entry.ppn << 12) | off;
        const outPaStr = paNum.toString(16).toUpperCase().padStart(8, "0");
        setRspPa(outPaStr);
        setRspValid(true);
        setRspFault(false);
        setRspXFault(false);
        setActiveVisualBlock("allow");
        addLog("TLB Lookups Hit", `VPN 0x${vpnHex} matching Way ${hitWayIndex} in Set ${setIndex}. Mapped PA=0x${outPaStr}`, "success");
      } else {
        // Raise permissions faults
        const pFault = entry.valid && userOk && ((isLoad && !entry.r) || (isStore && !entry.w));
        const xFault = entry.valid && userOk && (isFetch && !entry.x);
        setRspPa("00000000");
        setRspValid(true);
        setRspFault(pFault);
        setRspXFault(xFault || !userOk);
        setActiveVisualBlock("fault_raised");
        addLog(
          "Permission fault raised", 
          `Core access violation. Priv=${privNum === 1 ? "Supervisor" : "User"}, Acc=${isFetch ? "IFetch" : isLoad ? "Load" : "Store"}, PTE Flags: R=${entry.r ? 1 : 0}, W=${entry.w ? 1 : 0}, X=${entry.x ? 1 : 0}, U=${entry.u ? 1 : 0}`, 
          "error"
        );
      }
    } else {
      // TLB CACHE MISS -> Walk RAM
      addLog("TLB Lookup Miss", `VPN 0x${vpnHex} not present in Set ${setIndex}. Initiating Page-Table Walk...`, "warn");
      
      const sramPte = pageTable[vpnHex];
      if (sramPte) {
        // Calculate Victim via Tree-PLRU
        const victimWay = plruPick(targetSet.plru);
        addLog("PTW Walk Fetch", `Reading PTE at Physical Address: 0x${((currentBase << 12) + vpn * 4).toString(16).toUpperCase().padStart(8, "0")}`, "info");
        
        // Write refilled values to TLB registers
        const updatedWays = [...targetSet.ways];
        updatedWays[victimWay] = {
          valid: sramPte.valid,
          vpn: sramPte.vpn,
          asid: asidNum,
          ppn: sramPte.ppn,
          r: sramPte.read,
          w: sramPte.write,
          x: sramPte.execute,
          u: sramPte.user
        };

        // Update Tree PLRU bits
        const nextPlruState = plruUpdateOnHit(targetSet.plru, victimWay);

        setTlbSets(prev => {
          const copy = [...prev];
          copy[setIndex] = { ways: updatedWays, plru: nextPlruState };
          return copy;
        });

        addLog("Refill Completed", `Evicted Way ${victimWay} in Set ${setIndex} via PLRU decision. Cached VPN 0x${vpnHex} -> PPN 0x${sramPte.ppn.toString(16).toUpperCase()}`, "success");

        // Recheck translation permissions
        const isLoad = reqAcc === "01";
        const isStore = reqAcc === "10";
        const isFetch = reqAcc === "00";
        const userOk = privNum === 0 ? sramPte.user === true : true;
        const rOk = isLoad ? (sramPte.read && userOk) : true;
        const wOk = isStore ? (sramPte.write && userOk) : true;
        const xOk = isFetch ? (sramPte.execute && userOk) : true;
        
        const allowed = sramPte.valid && rOk && wOk && xOk;

        if (allowed) {
          const paNum = (sramPte.ppn << 12) | off;
          setRspPa(paNum.toString(16).toUpperCase().padStart(8, "0"));
          setRspValid(true);
          setRspFault(false);
          setRspXFault(false);
          setActiveVisualBlock("allow");
        } else {
          const pFault = sramPte.valid && userOk && ((isLoad && !sramPte.read) || (isStore && !sramPte.write));
          const xFault = sramPte.valid && userOk && (isFetch && !sramPte.execute);
          setRspPa("00000000");
          setRspValid(true);
          setRspFault(pFault);
          setRspXFault(xFault || !userOk);
          setActiveVisualBlock("fault_raised");
          addLog("Refilled fault raised", "Access permissions denied on the refilled page mapping.", "error");
        }
      } else {
        // Page Table does not contain this entry -> Real Page Fault Raised
        setRspPa("00000000");
        setRspValid(true);
        setRspFault(true);
        setRspXFault(false);
        setActiveVisualBlock("fault_raised");
        addLog("Page Fault raised", `PTE entry for VPN 0x${vpnHex} does NOT exist in System Memory BRAM array (invalid map).`, "error");
      }
    }
  };

  // Step-by-Step Clock state execution
  const handleSimClockStep = () => {
    if (!reqVa) return;
    const cleanVa = cleanHex(reqVa).padStart(8, "0");
    const vaNum = parseInt(cleanVa, 16);
    const vpn = (vaNum >>> 12) & 0xFFFFF;
    const off = vaNum & 0xFFF;
    const vpnHex = vpn.toString(16).toUpperCase().padStart(5, "0");
    const asidNum = parseInt(cleanHex(csrAsid), 16) || 0;
    const currentBase = parseInt(cleanHex(satpBasePpn), 16) || 0x10000;
    const privNum = parseInt(reqPriv);
    const setIndex = vpn % 16;
    const sramPte = pageTable[vpnHex];

    const isLoad = reqAcc === "01";
    const isStore = reqAcc === "10";
    const isFetch = reqAcc === "00";

    setCycleCount(prev => prev + 1);

    if (fsmState === "S_IDLE") {
      setActiveVisualBlock("lookup");
      let hitIdx = -1;
      for (let w = 0; w < 4; w++) {
        const e = tlbSets[setIndex].ways[w];
        if (e.valid && e.vpn === vpn && e.asid === asidNum) {
          hitIdx = w;
          break;
        }
      }

      if (hitIdx !== -1) {
        setFsmState("S_HIT");
        addLog("CLK Transition", "TLB match found. Transitioning IDLE -> S_HIT on next clock cycle.", "info");
      } else {
        setFsmState("S_MISS");
        addLog("CLK Transition", "TLB mismatch! Initializing walker on next clock. IDLE -> S_MISS", "warn");
      }
    } 
    
    else if (fsmState === "S_HIT") {
      // Execute hit evaluation
      let hitIdx = -1;
      for (let w = 0; w < 4; w++) {
        const e = tlbSets[setIndex].ways[w];
        if (e.valid && e.vpn === vpn && e.asid === asidNum) {
          hitIdx = w;
          break;
        }
      }

      if (hitIdx !== -1) {
        const entry = tlbSets[setIndex].ways[hitIdx];
        const userOk = privNum === 0 ? entry.u === true : true;
        const rOk = isLoad ? (entry.r && userOk) : true;
        const wOk = isStore ? (entry.w && userOk) : true;
        const xOk = isFetch ? (entry.x && userOk) : true;
        const allowed = entry.valid && rOk && wOk && xOk;

        if (allowed) {
          const paNum = (entry.ppn << 12) | off;
          setRspPa(paNum.toString(16).toUpperCase().padStart(8, "0"));
          setRspValid(true);
          setRspFault(false);
          setRspXFault(false);
          setActiveVisualBlock("allow");
        } else {
          const pFault = entry.valid && userOk && ((isLoad && !entry.r) || (isStore && !entry.w));
          const xFault = entry.valid && userOk && (isFetch && !entry.x);
          setRspPa("00000000");
          setRspValid(true);
          setRspFault(pFault);
          setRspXFault(xFault || !userOk);
          setActiveVisualBlock("fault_raised");
        }
        
        // Update PLRU
        const nextPlru = plruUpdateOnHit(tlbSets[setIndex].plru, hitIdx);
        setTlbSets(prev => {
          const copy = [...prev];
          copy[setIndex] = { ...copy[setIndex], plru: nextPlru };
          return copy;
        });
      }

      setFsmState("S_IDLE");
      addLog("CLK Transition", "Response generated. Process returning to S_IDLE.", "success");
    } 
    
    else if (fsmState === "S_MISS") {
      setActiveVisualBlock("ptw");
      setFsmState("S_WAITRF");
      addLog("CLK Transition", "Walker asserted mem_req. Transitioning S_MISS -> S_WAITRF to await memory response.", "info");
    } 
    
    else if (fsmState === "S_WAITRF") {
      if (sramPte) {
        const targetSet = tlbSets[setIndex];
        const victimWay = plruPick(targetSet.plru);
        
        const updatedWays = [...targetSet.ways];
        updatedWays[victimWay] = {
          valid: sramPte.valid,
          vpn: sramPte.vpn,
          asid: asidNum,
          ppn: sramPte.ppn,
          r: sramPte.read,
          w: sramPte.write,
          x: sramPte.execute,
          u: sramPte.user
        };
        const nextPlru = plruUpdateOnHit(targetSet.plru, victimWay);

        setTlbSets(prev => {
          const copy = [...prev];
          copy[setIndex] = { ways: updatedWays, plru: nextPlru };
          return copy;
        });

        setFsmState("S_HIT");
        addLog("CLK Transition", `PTE read ready. Refilled Way ${victimWay} in Set ${setIndex} using tree-PLRU victim selection. Transitioning S_WAITRF -> S_HIT.`, "success");
      } else {
        setRspPa("00000000");
        setRspValid(true);
        setRspFault(true);
        setRspXFault(false);
        setActiveVisualBlock("fault_raised");
        setFsmState("S_IDLE");
        addLog("CLK Transition", `PTE fetch failure! Destination VPN 0x${vpnHex} has no valid mapping in BRAM. Page Fault raised. Returning S_IDLE.`, "error");
      }
    }
  };

  // Add / Edit Entry inside the Page Table Memory
  const handleSavePageEntry = () => {
    const vHex = editVpn.replace(/[^0-9A-Fa-f]/g, "").toUpperCase().padStart(5, "0");
    const pHex = editPpn.replace(/[^0-9A-Fa-f]/g, "").toUpperCase().padStart(5, "0");
    const vpnNum = parseInt(vHex, 16);
    const ppnNum = parseInt(pHex, 16);

    if (isNaN(vpnNum) || isNaN(ppnNum)) {
      alert("Invalid Hex address definitions entered.");
      return;
    }

    setPageTable(prev => ({
      ...prev,
      [vHex]: {
        vpn: vpnNum,
        ppn: ppnNum,
        valid: editValid,
        read: editRead,
        write: editWrite,
        execute: editExecute,
        user: editUser
      }
    }));

    addLog("Memory modified", `Page Table entry 0x${vHex} changed in System RAM to map to PPN 0x${pHex} with flags (V:${editValid ? '1' : '0'}, R:${editRead ? '1' : '0'}, W:${editWrite ? '1' : '0'}, X:${editExecute ? '1' : '0'}, U:${editUser ? '1' : '0'}).`, "info");
  };

  // --- AUTOMATED BUNDLE GENERATION ---
  // Let the user generate and download individual files directly in browser
  const triggerSingleFileDownload = (filename: string, fileContent: string) => {
    const blob = new Blob([fileContent], { type: "text/plain" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename.split("/").pop() || filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Copy-to-Clipboard logic
  const handleCopyCode = (filename: string, fileContent: string) => {
    navigator.clipboard.writeText(fileContent);
    setCopiedFilename(filename);
    setTimeout(() => setCopiedFilename(null), 2000);
  };

  // --- SYNTHESIS SIMULATOR ENGINE ---
  // Simulates standard Yosys logs printing out clock rate calculations
  const triggerSynthesisSimulation = () => {
    setIsSynthesizing(true);
    setSynthConsole([]);
    setSynthResults(null);

    const logs = [
      "Initializing Yosys synthesis compiler...",
      `Parsing parameter SETS = ${synthSets}, WAYS = ${synthWays}, VAW = 32, PAW = 32...`,
      "Reading source module files: rtl/tlb.v, rtl/perm.v, rtl/ptw.v, rtl/mmu.v...",
      "Generating internal elaborated hierarchy for top module 'mmu'...",
      "Analyzing parallel execution branches and comparators footprint...",
      `Mapping 4-Way set tag structures: designing ${synthSets} Cache sets...`,
      "Evaluating Tree-PLRU eviction trees bit-widths...",
      "Running logical gate optimization sweeps (opt_clean -purge)...",
      "Mapping Flip-flops and dual-port RAM memories to hardware cells...",
      "Synthesizing logical standard cell netlists...",
      "Writing simulated area metrics, gate count, and dynamic timing reports..."
    ];

    let currentLogIndex = 0;
    const interval = setInterval(() => {
      if (currentLogIndex < logs.length) {
        setSynthConsole(prev => [...prev, `[YOSYS INFO] ${logs[currentLogIndex]}`]);
        currentLogIndex++;
      } else {
        clearInterval(interval);
        
        // Computed formulas based on WAYS & SETS to simulate realistic ASIC layouts!
        const totalRegisters = (synthSets * synthWays * (20 + 8 + 1 + 20 + 4)) + (synthSets * 3);
        const lutsCount = (synthSets * synthWays * 45) + (synthSets * 22) + 120;
        const gateCount = totalRegisters * 8 + lutsCount * 4;
        const ramCount = Math.ceil((synthSets * synthWays * 4) / 128); // mock page tables
        const clockMhz = Math.max(100, 320 - (synthWays * 20) - (Math.log2(synthSets) * 15));
        const mwFootprint = Math.round((synthSets * synthWays * 1.8) + (clockMhz * 0.15) * 10) / 10;

        setSynthResults({
          sets: synthSets,
          ways: synthWays,
          gateCount,
          lutCount: lutsCount,
          ffCount: totalRegisters,
          bramCount: ramCount,
          fmaxMhz: Math.round(clockMhz),
          powerMw: mwFootprint
        });
        setIsSynthesizing(false);
      }
    }, 450);
  };

  // --- INTERACTIVE AI CHAT CLIENT ---
  const handleSendChatMessage = async () => {
    if (!chatMessage.trim()) return;
    const userMsg = chatMessage;
    setChatMessage("");
    setChatHistory(prev => [...prev, { sender: "user", text: userMsg }]);
    setIsChatLoading(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: userMsg,
          history: chatHistory.slice(-6) // hold last few chats for context
        })
      });

      const data = await response.json();
      if (response.ok) {
        setChatHistory(prev => [...prev, { sender: "ai", text: data.text }]);
      } else {
        setChatHistory(prev => [...prev, { sender: "ai", text: `Error: ${data.error || "Failed context search."}` }]);
      }
    } catch (err: any) {
      setChatHistory(prev => [...prev, { sender: "ai", text: `Connection failure: ${err.message || err}` }]);
    } finally {
      setIsChatLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans selection:bg-indigo-500/30 selection:text-indigo-200">
      
      {/* HEADER BAR */}
      <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur px-6 py-4 flex flex-col md:flex-row md:items-center md:justify-between gap-4 sticky top-0 z-50">
        <div className="flex items-center gap-3">
          <div className="bg-indigo-600 p-2 rounded-lg text-white shadow-lg shadow-indigo-500/20">
            <Cpu size={24} className="animate-pulse" />
          </div>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-white flex items-center gap-2">
              Memory Management Unit Design Laboratorip
              <span className="text-[10px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-1.5 py-0.5 rounded font-mono">
                RTL Verilog
              </span>
            </h1>
            <p className="text-xs text-slate-400 font-mono">
              32-bit Virtual Address → Physical Address translation matching 4 KB boundaries
            </p>
          </div>
        </div>
        
        {/* VIEW SELECTOR BAR */}
        <nav className="flex flex-wrap gap-1 bg-slate-950 p-1 rounded-lg border border-slate-800">
          {[
            { id: "visualizer", label: "MMU Sandbox", icon: Layers },
            { id: "code", label: "Verilog RTL", icon: FileCode },
            { id: "synthesis", label: "Yosys Synth", icon: Radio },
            { id: "advisor", label: "AI Advisor", icon: Sparkles },
            { id: "quiz", label: "Quiz Corner", icon: BookOpen },
            { id: "interviews", label: "Placement Prep", icon: HelpCircle }
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-3.5 py-1.5 rounded-md text-xs font-medium transition duration-200 ${
                  active 
                    ? "bg-indigo-600 text-white shadow" 
                    : "text-slate-400 hover:text-white hover:bg-slate-900"
                }`}
              >
                <Icon size={14} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>
      </header>

      {/* CORE WORKSPACE */}
      <main className="flex-1 p-6 max-w-7xl w-full mx-auto grid grid-cols-1 gap-6">

        <AnimatePresence mode="wait">
          
          {/* TAB 1: INTERACTIVE MMU SANDBOX & VISUALIZER */}
          {activeTab === "visualizer" && (
            <motion.div
              key="visualizer"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.2 }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-6"
            >
              
              {/* LEFT CONTROL PANEL (3 COLS) */}
              <div className="lg:col-span-4 flex flex-col gap-6">
                
                {/* 1.1 CONFIG SECTION */}
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-xl">
                  <div className="flex items-center justify-between border-b border-slate-800 pb-3 mb-4">
                    <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                      <Settings size={16} className="text-slate-400" />
                      Hardware Input Bus
                    </h3>
                    <button 
                      onClick={handleResetSimulation}
                      title="Reset memory and TLB"
                      className="text-slate-400 hover:text-white hover:bg-slate-800 p-1.5 rounded transition"
                    >
                      <RefreshCw size={14} />
                    </button>
                  </div>

                  <div className="flex flex-col gap-4 text-xs">
                    {/* Bypass Toggle */}
                    <div className="flex items-center justify-between bg-slate-950 p-3 rounded-lg border border-slate-800/60">
                      <div>
                        <span className="font-mono text-slate-300 block">translate_en</span>
                        <span className="text-[10px] text-slate-500">MMU Translation Gate</span>
                      </div>
                      <button
                        onClick={() => setTranslateEn(!translateEn)}
                        className={`w-12 h-6 rounded-full p-1 transition-colors duration-200 focus:outline-none ${
                          translateEn ? "bg-indigo-600" : "bg-slate-700"
                        }`}
                      >
                        <div className={`bg-white w-4 h-4 rounded-full shadow-md transform transition-transform duration-200 ${
                          translateEn ? "translate-x-6" : "translate-x-0"
                        }`} />
                      </button>
                    </div>

                    {/* CSR satp pointer */}
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="font-mono text-slate-400 block mb-1">satp_base_ppn</label>
                        <input
                          type="text"
                          maxLength={5}
                          value={satpBasePpn}
                          onChange={(e) => setSatpBasePpn(cleanHex(e.target.value))}
                          className="w-full bg-slate-950 border border-slate-800 px-3 py-2 rounded text-slate-100 font-mono tracking-wider focus:outline-none focus:border-indigo-500"
                        />
                      </div>
                      <div>
                        <label className="font-mono text-slate-400 block mb-1">csr_asid</label>
                        <input
                          type="text"
                          maxLength={2}
                          value={csrAsid}
                          onChange={(e) => setCsrAsid(cleanHex(e.target.value))}
                          className="w-full bg-slate-950 border border-slate-800 px-3 py-2 rounded text-slate-100 font-mono tracking-wider focus:outline-none focus:border-indigo-500"
                        />
                      </div>
                    </div>

                    {/* Request Address */}
                    <div>
                      <label className="font-mono text-slate-400 block mb-1">Virtual Address (32-bit Hex)</label>
                      <div className="relative">
                        <input
                          type="text"
                          maxLength={8}
                          value={reqVa}
                          onChange={(e) => setReqVa(cleanHex(e.target.value))}
                          className="w-full bg-slate-950 border border-slate-800 pl-3 pr-20 py-2 rounded text-indigo-400 font-mono text-sm tracking-widest focus:outline-none focus:border-indigo-500 font-bold"
                          placeholder="00A345BC"
                        />
                        <div className="absolute right-2 top-1.5 text-[10px] bg-slate-900 border border-slate-800 px-2 py-0.5 rounded font-mono text-slate-400">
                          VPN: {reqVa ? cleanHex(reqVa).substring(0, 5) : "00000"}
                        </div>
                      </div>
                    </div>

                    {/* Access Privilege and Type */}
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="font-mono text-slate-400 block mb-1">req_acc (Type)</label>
                        <select
                          value={reqAcc}
                          onChange={(e) => setReqAcc(e.target.value)}
                          className="w-full bg-slate-950 border border-slate-800 px-2 py-2 rounded text-slate-100 font-mono focus:outline-none focus:border-indigo-500"
                        >
                          <option value="01">01: Load Read</option>
                          <option value="10">10: Store Write</option>
                          <option value="00">00: Instruction Fetch</option>
                        </select>
                      </div>
                      <div>
                        <label className="font-mono text-slate-400 block mb-1">req_priv (Context)</label>
                        <select
                          value={reqPriv}
                          onChange={(e) => setReqPriv(e.target.value)}
                          className="w-full bg-slate-950 border border-slate-800 px-2 py-2 rounded text-slate-100 font-mono focus:outline-none focus:border-indigo-500"
                        >
                          <option value="0">0: User Mode</option>
                          <option value="1">1: Supervisor (OS)</option>
                        </select>
                      </div>
                    </div>

                    {/* Simulation trigger buttons */}
                    <div className="flex flex-col gap-2 mt-2">
                      <button
                        onClick={handleInstantEvaluate}
                        className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-semibold py-2.5 rounded-lg transition shadow-md shadow-indigo-600/10 flex items-center justify-center gap-2"
                      >
                        <Play size={15} />
                        <span>Instant 1-Step Translate</span>
                      </button>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          onClick={handleSimClockStep}
                          className="bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 font-mono text-center py-2 rounded-lg transition flex items-center justify-center gap-1.5"
                        >
                          <RefreshCw size={13} className="animate-spin-slow" />
                          <span>FSM Cycle Step</span>
                        </button>
                        <div className="bg-slate-950 border border-slate-800 rounded-lg flex flex-col justify-center items-center p-1.5 font-mono">
                          <span className="text-[10px] text-slate-500 uppercase">State</span>
                          <span className="text-white text-xs font-bold">{fsmState}</span>
                        </div>
                      </div>
                    </div>

                  </div>
                </div>

                {/* 1.2 MOCK HARDWARE BUS / PHYSICAL OUTPUT */}
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-xl">
                  <h3 className="text-sm font-semibold text-white border-b border-slate-800 pb-3 mb-4 flex items-center gap-2">
                    <Terminal size={16} className="text-indigo-400" />
                    Board Physical Output Ports
                  </h3>

                  <div className="flex flex-col gap-3 font-mono text-xs">
                    {/* PA Result LED */}
                    <div className="bg-slate-950 p-3 rounded-lg border border-slate-800 flex items-center justify-between">
                      <div>
                        <span className="text-slate-500 block text-[10px]">rsp_pa [31:0]</span>
                        <span className="text-[11px] text-slate-400">Physical Address</span>
                      </div>
                      <div className={`text-sm font-bold tracking-widest px-3 py-1.5 rounded-md border ${
                        rspValid && !rspFault && !rspXFault
                          ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-400 shadow-lg shadow-emerald-500/5"
                          : "bg-slate-900 border-slate-800 text-slate-500"
                      }`}>
                        {rspValid ? (rspFault || rspXFault ? "FAULTED" : `0x${rspPa}`) : "STALE"}
                      </div>
                    </div>

                    {/* Board Status Indicators LEDs */}
                    <div className="grid grid-cols-2 gap-3.5 mt-1 text-center">
                      <div className={`p-3 rounded-lg border flex flex-col items-center gap-2 ${
                        rspValid 
                          ? "bg-slate-950 border-indigo-500/40" 
                          : "bg-slate-950/40 border-slate-800/30 opacity-60"
                      }`}>
                        <div className={`w-3.5 h-3.5 rounded-full shadow ${
                          rspValid ? "bg-indigo-500 animate-pulse shadow-indigo-500/40" : "bg-slate-800"
                        }`} />
                        <div>
                          <span className="text-[11px] text-white block">rsp_valid</span>
                          <span className="text-[9px] text-slate-500">Translation ready</span>
                        </div>
                      </div>

                      <div className={`p-3 rounded-lg border flex flex-col items-center gap-2 ${
                        rspFault 
                          ? "bg-slate-950 border-rose-500/40" 
                          : "bg-slate-950/30 border-slate-800/30 opacity-60"
                      }`}>
                        <div className={`w-3.5 h-3.5 rounded-full shadow ${
                          rspFault ? "bg-rose-500 shadow-rose-500/40 animate-pulse" : "bg-slate-800"
                        }`} />
                        <div>
                          <span className="text-[11px] text-white block">rsp_fault</span>
                          <span className="text-[9px] text-slate-500">Page protection</span>
                        </div>
                      </div>

                      <div className={`p-3 rounded-lg border flex flex-col items-center gap-2 ${
                        rspXFault 
                          ? "bg-slate-950 border-amber-500/40" 
                          : "bg-slate-950/30 border-slate-800/30 opacity-60"
                      }`}>
                        <div className={`w-3.5 h-3.5 rounded-full shadow ${
                          rspXFault ? "bg-amber-500 animate-pulse shadow-amber-500/40" : "bg-slate-800"
                        }`} />
                        <div>
                          <span className="text-[11px] text-white block">rsp_xfault</span>
                          <span className="text-[9px] text-slate-500">Page executable</span>
                        </div>
                      </div>

                      <div className={`p-3 rounded-lg border flex flex-col items-center gap-2 ${
                        fsmState !== "S_IDLE" 
                          ? "bg-slate-950 border-sky-500/40" 
                          : "bg-slate-950/30 border-slate-800/30 opacity-60"
                      }`}>
                        <div className={`w-3.5 h-3.5 rounded-full shadow ${
                          fsmState !== "S_IDLE" ? "bg-sky-500 animate-pulse shadow-sky-500/40" : "bg-slate-800"
                        }`} />
                        <div>
                          <span className="text-[11px] text-white block">mem_req</span>
                          <span className="text-[9px] text-slate-500">Bus lookup busy</span>
                        </div>
                      </div>
                    </div>

                  </div>
                </div>

              </div>

              {/* RIGHT VISUALIZATION NETLIST & LOGS (8 COLS) */}
              <div className="lg:col-span-8 flex flex-col gap-6">
                
                {/* 2.1 HARWARE BLOCKS DIAGRAM */}
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-xl flex flex-col">
                  <h3 className="text-sm font-semibold text-white border-b border-slate-800 pb-3 mb-4 flex items-center justify-between">
                    <span className="flex items-center gap-2">
                      <Layers size={16} className="text-indigo-400" />
                      Silicon Inter-Block Micro-Architecture
                    </span>
                    <span className="font-mono text-xs text-slate-500">Cycle Count: {cycleCount}</span>
                  </h3>

                  {/* ADDRESS SPLITTER */}
                  <div className="grid grid-cols-3 gap-3 bg-slate-950 p-3 rounded-lg border border-slate-800 text-center font-mono text-xs mb-6">
                    <div className="border-r border-slate-800">
                      <span className="text-[10px] text-slate-500 block uppercase">Virtual Address</span>
                      <span className="text-white font-bold">0x{reqVa ? cleanHex(reqVa).padStart(8,"0") : "00000000"}</span>
                    </div>
                    <div className="border-r border-slate-800">
                      <span className="text-[10px] text-indigo-400 block uppercase">VPN [31:12]</span>
                      <span className="text-indigo-300 font-bold">0x{reqVa ? cleanHex(reqVa).padStart(8,"0").substring(0, 5) : "00000"}</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 block uppercase">Offset [11:0]</span>
                      <span className="text-slate-200 font-bold">0x{reqVa ? cleanHex(reqVa).padStart(8,"0").substring(5) : "000"}</span>
                    </div>
                  </div>

                  {/* INTERACTIVE RTL BLOCKS */}
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4 relative">
                    
                    {/* BLOCK L1: Bypass Gate */}
                    <div className={`md:col-span-2 p-3.5 rounded-xl border flex flex-col justify-between font-mono text-center min-h-[140px] transition duration-300 ${
                      !translateEn 
                        ? "bg-emerald-600/10 border-emerald-500 text-emerald-400 shadow-md shadow-emerald-500/5" 
                        : "bg-slate-950 border-slate-800 text-slate-500"
                    }`}>
                      <span className="text-[10px] text-slate-400 block tracking-tight uppercase">Bypass Gate</span>
                      <Cpu size={24} className="mx-auto my-1.5" />
                      <div>
                        <span className="text-[9px] block">bypass_en</span>
                        <div className={`text-xs font-bold ${!translateEn ? "text-emerald-400" : "text-slate-600"}`}>
                          {!translateEn ? "DIRECT" : "INACTIVE"}
                        </div>
                      </div>
                    </div>

                    {/* BLOCK L2: set-associative translation cache */}
                    <div className={`md:col-span-4 p-4 rounded-xl border flex flex-col font-mono min-h-[140px] transition duration-300 ${
                      activeVisualBlock === "lookup" 
                        ? "bg-indigo-600/10 border-indigo-500 text-indigo-400 shadow-md shadow-indigo-500/5" 
                        : "bg-slate-950 border-slate-800"
                    }`}>
                      <div className="flex items-center justify-between border-b border-slate-800 pb-1.5 mb-2.5">
                        <span className="text-[10px] text-slate-400 tracking-tight uppercase">4-Way TLB Array</span>
                        <span className="text-[9px] bg-slate-900 border border-slate-800 px-1 py-0.2 rounded text-slate-300">
                          SETS:16
                        </span>
                      </div>
                      <div className="flex-1 flex flex-col justify-center gap-1.5 text-xs text-slate-300">
                        <div className="flex items-center justify-between text-[11px]">
                          <span>Active Set Index:</span>
                          <span className="font-bold text-white bg-slate-900 px-1.5 py-0.5 rounded border border-slate-800">
                            {reqVa ? parseInt(cleanHex(reqVa).padStart(8,"0").substring(0, 5), 16) % 16 : 0}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-400 leading-normal bg-slate-900/60 p-2 rounded border border-slate-800/80">
                          Checks tag matches & ASID concurrently against 4 cached registers.
                        </div>
                      </div>
                    </div>

                    {/* BLOCK L3: Page-Table Refiller / Walker */}
                    <div className={`md:col-span-3 p-4 rounded-xl border flex flex-col font-mono min-h-[140px] transition duration-300 ${
                      activeVisualBlock === "ptw" 
                        ? "bg-sky-600/10 border-sky-500 text-sky-400 shadow-md shadow-sky-500/5" 
                        : "bg-slate-950 border-slate-800"
                    }`}>
                      <span className="text-[10px] text-slate-400 block tracking-tight uppercase border-b border-slate-800 pb-1.5 mb-2.5">
                        Hardware PTW
                      </span>
                      <div className="flex-1 flex flex-col justify-center gap-2 text-xs">
                        <div className="flex items-center justify-between text-[11px]">
                          <span>FSM State:</span>
                          <span className="font-bold text-sky-400 bg-slate-900 px-1.5 py-0.5 rounded border border-slate-800">
                            {fsmState}
                          </span>
                        </div>
                        <div className="text-[10px] text-slate-400 leading-normal bg-slate-900/60 p-2 rounded border border-slate-800/80">
                          Refills TLB on mismatches. Triggers read bus.
                        </div>
                      </div>
                    </div>

                    {/* BLOCK L4: Permission checker */}
                    <div className={`md:col-span-3 p-4 rounded-xl border flex flex-col font-mono min-h-[140px] transition duration-300 ${
                      activeVisualBlock === "allow" 
                        ? "bg-emerald-600/10 border-emerald-500 text-emerald-400 shadow-md shadow-emerald-500/5" 
                        : activeVisualBlock === "fault_raised"
                        ? "bg-rose-600/10 border-rose-500 text-rose-400 shadow-md shadow-rose-500/5 animate-pulse"
                        : "bg-slate-950 border-slate-800"
                    }`}>
                      <span className="text-[10px] text-slate-400 block tracking-tight uppercase border-b border-slate-800 pb-1.5 mb-2.5">
                        Permission Engine
                      </span>
                      <div className="flex-1 flex flex-col justify-center gap-1 text-xs">
                        <div className="text-[10px] text-slate-400 leading-normal bg-slate-900/60 p-2 rounded border border-slate-800/80">
                          Evaluates User/Supervisor contexts & R/W/X protections combinationally.
                        </div>
                      </div>
                    </div>

                  </div>

                  {/* SRAM TABLE PRESET CONTAINER */}
                  <div className="mt-6">
                    <div className="flex items-center justify-between border-b border-slate-800 pb-2 mb-3">
                      <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                        <HardDrive size={14} className="text-indigo-400" />
                        Page Directory Registers (SRAM Memory)
                      </span>
                      <span className="text-[10px] text-slate-500">Edit entries dynamically to test faults</span>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                      
                      {/* EDITOR SECTION FOR RAM (5 COLS) */}
                      <div className="md:col-span-5 bg-slate-950 p-4 border border-slate-800 rounded-lg flex flex-col gap-3 font-mono text-xs">
                        <div className="text-[11px] font-bold text-white border-b border-slate-800 pb-1 flex items-center justify-between">
                          <span>Modify entry</span>
                          <span className="text-[9px] font-normal text-slate-500">12-bit index boundary</span>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="text-[9px] text-slate-500 block mb-0.5">vpn (index) hex</label>
                            <input
                              type="text"
                              maxLength={5}
                              value={editVpn}
                              onChange={(e) => setEditVpn(cleanHex(e.target.value))}
                              className="w-full bg-slate-900 border border-slate-800 px-2 py-1 rounded font-mono text-slate-300"
                            />
                          </div>
                          <div>
                            <label className="text-[9px] text-slate-500 block mb-0.5">ppn hex</label>
                            <input
                              type="text"
                              maxLength={5}
                              value={editPpn}
                              onChange={(e) => setEditPpn(cleanHex(e.target.value))}
                              className="w-full bg-slate-900 border border-slate-800 px-2 py-1 rounded font-mono text-slate-300"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-5 gap-1 text-center font-bold text-[10px] text-white">
                          <label className="flex flex-col items-center bg-slate-900 p-1 rounded cursor-pointer border border-slate-800">
                            <span>V</span>
                            <input type="checkbox" checked={editValid} onChange={(e) => setEditValid(e.target.checked)} className="mt-1" />
                          </label>
                          <label className="flex flex-col items-center bg-slate-900 p-1 rounded cursor-pointer border border-slate-800">
                            <span>R</span>
                            <input type="checkbox" checked={editRead} onChange={(e) => setEditRead(e.target.checked)} className="mt-1" />
                          </label>
                          <label className="flex flex-col items-center bg-slate-900 p-1 rounded cursor-pointer border border-slate-800">
                            <span>W</span>
                            <input type="checkbox" checked={editWrite} onChange={(e) => setEditWrite(e.target.checked)} className="mt-1" />
                          </label>
                          <label className="flex flex-col items-center bg-slate-900 p-1 rounded cursor-pointer border border-slate-800">
                            <span>X</span>
                            <input type="checkbox" checked={editExecute} onChange={(e) => setEditExecute(e.target.checked)} className="mt-1" />
                          </label>
                          <label className="flex flex-col items-center bg-slate-900 p-1 rounded cursor-pointer border border-slate-800">
                            <span>U</span>
                            <input type="checkbox" checked={editUser} onChange={(e) => setEditUser(e.target.checked)} className="mt-1" />
                          </label>
                        </div>

                        <button
                          onClick={handleSavePageEntry}
                          className="w-full bg-slate-800 border border-slate-700 hover:bg-slate-700 text-white py-1 rounded font-semibold text-xs"
                        >
                          Modify Page Directory Entry
                        </button>
                      </div>

                      {/* DISPLAY LIST (7 COLS) */}
                      <div className="md:col-span-7 bg-slate-950 border border-slate-800 rounded-lg overflow-hidden flex flex-col font-mono text-xs">
                        <div className="bg-slate-900/50 px-3 py-2 border-b border-slate-800 font-bold text-white grid grid-cols-12">
                          <span className="col-span-3">VPN (Index)</span>
                          <span className="col-span-3">PPN Target</span>
                          <span className="col-span-5 text-center">V R W X U</span>
                          <span className="col-span-1"></span>
                        </div>
                        <div className="max-h-[140px] overflow-y-auto flex-1 divide-y divide-slate-900">
                          {Object.entries(pageTable).map(([vpnVal, entryVal]) => {
                            const val = entryVal as PageTableEntry;
                            return (
                              <div 
                                key={vpnVal} 
                                onClick={() => {
                                  setEditVpn(vpnVal);
                                  setEditPpn(val.ppn.toString(16).toUpperCase());
                                  setEditValid(val.valid);
                                  setEditRead(val.read);
                                  setEditWrite(val.write);
                                  setEditExecute(val.execute);
                                  setEditUser(val.user);
                                }}
                                className="hover:bg-slate-900/50 px-3 py-1.5 grid grid-cols-12 cursor-pointer transition text-[11px] items-center"
                              >
                                <span className="col-span-3 text-indigo-400 font-bold">0x{vpnVal}</span>
                                <span className="col-span-3 text-slate-300">0x{val.ppn.toString(16).toUpperCase()}</span>
                                <span className="col-span-5 text-center font-bold flex justify-center gap-3 text-[10px]">
                                  <span className={val.valid ? "text-emerald-400" : "text-slate-500"}>{val.valid ? "1" : "0"}</span>
                                  <span className={val.read ? "text-emerald-400" : "text-slate-500"}>{val.read ? "1" : "0"}</span>
                                  <span className={val.write ? "text-emerald-400" : "text-slate-500"}>{val.write ? "1" : "0"}</span>
                                  <span className={val.execute ? "text-emerald-400" : "text-slate-500"}>{val.execute ? "1" : "0"}</span>
                                  <span className={val.user ? "text-sky-400" : "text-amber-500"}>{val.user ? "U" : "S"}</span>
                                </span>
                                <ChevronRight size={12} className="col-span-1 text-slate-600 justify-self-end text-right" />
                              </div>
                            );
                          })}
                        </div>
                      </div>

                    </div>
                  </div>

                </div>

                {/* 2.2 REAL-TIME CLOCK CYCLE TRACE LOGS */}
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-xl flex flex-col">
                  <h3 className="text-sm font-semibold text-white border-b border-slate-800 pb-3 mb-4 flex items-center justify-between">
                    <span className="flex items-center gap-2">
                      <Terminal size={16} className="text-emerald-400" />
                      Dynamic Simulation Logs (Cycle Trace)
                    </span>
                    <button 
                      onClick={() => setSimLogs([])}
                      className="text-xs text-slate-500 hover:text-slate-400"
                    >
                      Clear Logs
                    </button>
                  </h3>
                  
                  <div className="bg-slate-950 border border-slate-800 rounded-lg p-3.5 max-h-[160px] overflow-y-auto flex flex-col gap-2 font-mono text-xs">
                    {simLogs.length === 0 ? (
                      <span className="text-slate-600 text-center italic py-4 block">No clock signals recorded. Fire translations.</span>
                    ) : (
                      simLogs.map((log, index) => (
                        <div key={index} className="flex gap-2 items-start border-b border-slate-900 pb-1 hover:bg-slate-900/30">
                          <span className="text-slate-500 p-0.5 whitespace-nowrap">
                            [CYC:{log.cycle} | {log.fsmState}]
                          </span>
                          <span className={`font-semibold shrink-0 uppercase tracking-tight text-[10px] px-1 rounded-sm mt-0.5 ${
                            log.type === "success" 
                              ? "bg-emerald-500/10 text-emerald-400" 
                              : log.type === "warn" 
                              ? "bg-amber-500/10 text-amber-400" 
                              : log.type === "error" 
                              ? "bg-rose-500/10 text-rose-400" 
                              : "bg-slate-800 text-slate-300"
                          }`}>
                            {log.action}
                          </span>
                          <span className="text-slate-300 text-[11px] leading-relaxed">{log.details}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

              </div>

            </motion.div>
          )}

          {/* TAB 2: VERILOG RTL CODE INSPECTOR */}
          {activeTab === "code" && (
            <motion.div
              key="code"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.2 }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-6"
            >
              {/* Left Selector (4 cols) */}
              <div className="lg:col-span-4 flex flex-col gap-4">
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-xl">
                  <div className="border-b border-slate-800 pb-3 mb-4">
                    <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                      <FileCode size={16} className="text-indigo-400" />
                      RTL Library Modules
                    </h3>
                    <p className="text-xs text-slate-400 mt-1">Select code to inspect and export</p>
                  </div>

                  <div className="flex flex-col gap-2">
                    {Object.entries(verilogFiles).map(([filename, val]) => (
                      <button
                        key={filename}
                        onClick={() => setSelectedFile(filename)}
                        className={`w-full text-left p-2.5 rounded-lg border text-xs flex items-center justify-between transition ${
                          selectedFile === filename 
                            ? "bg-indigo-600/10 border-indigo-500 text-indigo-400 font-bold" 
                            : "bg-slate-950 border-slate-800/80 text-slate-400 hover:text-white"
                        }`}
                      >
                        <div className="flex flex-col gap-0.5">
                          <span className="font-mono text-[11px]">{filename}</span>
                          <span className="text-[10px] text-slate-500 font-normal truncate max-w-[200px]">{val.desc}</span>
                        </div>
                        <ChevronRight size={14} className={selectedFile === filename ? "text-indigo-400" : "text-slate-700"} />
                      </button>
                    ))}
                  </div>

                  {/* MASTER DOWNLOAD HELPER CARD */}
                  <div className="mt-4 bg-slate-950 p-3.5 border border-slate-800 rounded-lg text-xs leading-normal">
                    <h4 className="font-semibold text-white mb-1.5 flex items-center gap-1.5">
                      <Download size={13} className="text-emerald-400" />
                      GitHub Verification Package
                    </h4>
                    <p className="text-slate-400 text-[11px] leading-relaxed mb-3">
                      All files conform strictly to synthesizable Verilog-2001 and Xilinx boundaries. Perfect for course project reports!
                    </p>
                    <button
                      onClick={() => {
                        // Triggers downloading all in a cycle sequentially
                        Object.entries(verilogFiles).forEach(([name, val]) => {
                          setTimeout(() => triggerSingleFileDownload(name, val.val), 100);
                        });
                      }}
                      className="w-full bg-emerald-600 hover:bg-emerald-500 text-white text-center py-2 rounded font-semibold flex items-center justify-center gap-1.5 text-[11px]"
                    >
                      <Download size={13} />
                      Export Simulation Bundle (Zip Equivalents)
                    </button>
                  </div>

                </div>
              </div>

              {/* Right Code Block Viewer (8 cols) */}
              <div className="lg:col-span-8 flex flex-col">
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-xl flex flex-col h-full min-h-[500px]">
                  
                  {/* File title */}
                  <div className="flex flex-col md:flex-row md:items-center justify-between border-b border-slate-800 pb-3 mb-4 gap-2">
                    <div>
                      <h3 className="font-mono text-sm font-bold text-white flex items-center gap-2">
                        <span>{selectedFile}</span>
                        <span className="text-[9px] bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 px-1 py-0.5 rounded uppercase">
                          {verilogFiles[selectedFile].lang}
                        </span>
                      </h3>
                      <p className="text-xs text-slate-400 mt-1">{verilogFiles[selectedFile].desc}</p>
                    </div>

                    <div className="flex gap-2 shrink-0">
                      <button
                        onClick={() => handleCopyCode(selectedFile, verilogFiles[selectedFile].val)}
                        className="bg-slate-800 hover:bg-slate-700 text-slate-200 px-3 py-1.5 rounded text-xs font-semibold flex items-center gap-1 border border-slate-700/60"
                      >
                        {copiedFilename === selectedFile ? <Check size={13} className="text-emerald-400" /> : <Copy size={13} />}
                        <span>{copiedFilename === selectedFile ? "Copied" : "Copy"}</span>
                      </button>
                      <button
                        onClick={() => triggerSingleFileDownload(selectedFile, verilogFiles[selectedFile].val)}
                        className="bg-indigo-600 hover:bg-indigo-500 text-white px-3 py-1.5 rounded text-xs font-semibold flex items-center gap-1"
                      >
                        <Download size={13} />
                        <span>Download</span>
                      </button>
                    </div>
                  </div>

                  {/* Main code contents formatted elegantly in terminal style */}
                  <div className="flex-1 bg-slate-950 rounded-lg border border-slate-800 max-h-[500px] overflow-y-auto p-4 font-mono text-[11px] leading-relaxed text-slate-300">
                    <pre className="whitespace-pre-wrap select-all">{verilogFiles[selectedFile].val}</pre>
                  </div>
                </div>
              </div>

            </motion.div>
          )}

          {/* TAB 3: YOSYS SYNTHESIS SIMULATOR */}
          {activeTab === "synthesis" && (
            <motion.div
              key="synthesis"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.2 }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-6"
            >
              
              {/* Left Config Panel (4 cols) */}
              <div className="lg:col-span-4 flex flex-col gap-6">
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-xl">
                  <div className="border-b border-slate-800 pb-3 mb-4">
                    <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                      <Radio size={16} className="text-indigo-400" />
                      Yosys Compiler Configuration
                    </h3>
                    <p className="text-xs text-slate-400 mt-1">Specify parameters to compute ASIC layout footprints</p>
                  </div>

                  <div className="flex flex-col gap-4 text-xs font-mono">
                    <div>
                      <label className="text-slate-400 block mb-1">TLB_SETS (Sets Capacity)</label>
                      <select
                        value={synthSets}
                        onChange={(e) => setSynthSets(Number(e.target.value))}
                        disabled={isSynthesizing}
                        className="w-full bg-slate-950 border border-slate-800 px-3 py-2 rounded text-white focus:outline-none focus:border-indigo-500 cursor-pointer"
                      >
                        <option value={8}>8 Sets (32 entries max)</option>
                        <option value={16}>16 Sets (64 entries default)</option>
                        <option value={32}>32 Sets (128 entries large)</option>
                      </select>
                    </div>

                    <div>
                      <label className="text-slate-400 block mb-1">TLB_WAYS (Associativity Ways)</label>
                      <select
                        value={synthWays}
                        onChange={(e) => setSynthWays(Number(e.target.value))}
                        disabled={isSynthesizing}
                        className="w-full bg-slate-950 border border-slate-800 px-3 py-2 rounded text-white focus:outline-none focus:border-indigo-500 cursor-pointer"
                      >
                        <option value={2}>2-Way Set Associative</option>
                        <option value={4}>4-Way Set Associative (Default)</option>
                        <option value={8}>8-Way Set Associative (Complex PLRU)</option>
                      </select>
                    </div>

                    <button
                      onClick={triggerSynthesisSimulation}
                      disabled={isSynthesizing}
                      className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-semibold py-2.5 rounded-lg transition shadow-md shadow-indigo-600/15 flex items-center justify-center gap-2 mt-2 disabled:bg-indigo-800/50"
                    >
                      <Radio size={14} className={isSynthesizing ? "animate-spin" : ""} />
                      <span>{isSynthesizing ? "Synthesizing Netlists..." : "Synthesize RTL Modules"}</span>
                    </button>
                  </div>
                </div>

                {/* Theoretical metrics help sheet */}
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-xl text-xs leading-relaxed">
                  <h4 className="font-semibold text-white mb-2 flex items-center gap-1.5 font-mono">
                    <Layers size={13} className="text-emerald-400" />
                    PPA Scaling Trade-offs
                  </h4>
                  <ul className="list-disc pl-4 text-slate-400 flex flex-col gap-2 font-mono text-[11px]">
                    <li><strong>Gate scaling:</strong> Increasing associative ways scales the compare tree and requires additional multiplexer logic cells.</li>
                    <li><strong>Low Power Hooks:</strong> The gate clock controllers (`en`) deactivate dynamic registers during cache hits.</li>
                    <li><strong>ASID Tags:</strong> Isolating processes decreases flushing penalties, saving battery in systems-on-chip.</li>
                  </ul>
                </div>
              </div>

              {/* Right Output Console & Card (8 cols) */}
              <div className="lg:col-span-8 flex flex-col gap-6">
                
                {/* Synthesis compiler output screen */}
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-xl flex flex-col h-[220px]">
                  <span className="text-[11px] font-mono font-bold text-slate-400 block border-b border-slate-800 pb-1.5 mb-2.5">
                    Yosys Synthesis Shell Process Terminal
                  </span>
                  <div className="flex-1 bg-black border border-slate-800 rounded-lg p-3 font-mono text-[10px] text-emerald-400 overflow-y-auto leading-normal">
                    {synthConsole.length === 0 ? (
                      <span className="text-slate-600 block italic py-4">Click "Synthesize RTL Modules" to calculate silicon footprints.</span>
                    ) : (
                      synthConsole.map((line, ix) => (
                        <div key={ix} className="py-0.5 border-b border-slate-950">{line}</div>
                      ))
                    )}
                    {isSynthesizing && (
                      <div className="animate-pulse font-bold text-indigo-400 mt-1">LOGGING PROCESS RUNNING...</div>
                    )}
                  </div>
                </div>

                {/* Synthesis results stats cards */}
                {synthResults && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="grid grid-cols-2 md:grid-cols-4 gap-4"
                  >
                    {[
                      { label: "Registers Total", value: `${synthResults.ffCount} FFs`, desc: "State logic counters", color: "text-indigo-400" },
                      { label: "Logical LUTs", value: `${synthResults.lutCount} Gates`, desc: "Combinational matching cells", color: "text-sky-400" },
                      { label: "Paging SRAM blocks", value: `${synthResults.bramCount} Blocks`, desc: "Array structures", color: "text-amber-400" },
                      { label: "Estimated dynamic power", value: `${synthResults.powerMw} mW`, desc: "Gate leakage at clock speed", color: "text-emerald-400" },
                    ].map((card, i) => (
                      <div key={i} className="bg-slate-900 border border-slate-800 rounded-xl p-4 flex flex-col justify-between shadow-xl">
                        <span className="text-[10px] text-slate-500 block font-mono uppercase">{card.label}</span>
                        <span className={`text-xl font-extrabold tracking-tight font-mono my-1.5 ${card.color}`}>
                          {card.value}
                        </span>
                        <span className="text-[9px] text-slate-400 font-mono leading-tight">{card.desc}</span>
                      </div>
                    ))}
                  </motion.div>
                )}

                {/* Physical Fmax Speed estimate */}
                {synthResults && (
                  <motion.div
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="bg-indigo-950/20 border border-indigo-500/30 rounded-xl p-4 flex items-center justify-between shadow-lg"
                  >
                    <div className="flex items-center gap-3">
                      <Cpu className="text-indigo-400 shrink-0" size={24} />
                      <div>
                        <h4 className="text-sm font-bold text-white font-mono">ASIC Silicon Timing Frequency (Estimated)</h4>
                        <p className="text-xs text-slate-400 font-mono">Estimated delay critical path calculated on tree match bottlenecks.</p>
                      </div>
                    </div>
                    <div className="text-right font-mono shrink-0">
                      <span className="text-xs text-slate-500 uppercase block">FMAX Limit</span>
                      <span className="text-2xl font-black text-indigo-400">{synthResults.fmaxMhz} MHz</span>
                    </div>
                  </motion.div>
                )}

              </div>

            </motion.div>
          )}

          {/* TAB 4: CHAT WITH AI CONSULTING WORKSPACE */}
          {activeTab === "advisor" && (
            <motion.div
              key="advisor"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.2 }}
              className="grid grid-cols-1 lg:grid-cols-12 gap-6"
            >
              
              {/* Left Column (4 cols) info pane */}
              <div className="lg:col-span-4 flex flex-col gap-6">
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-xl text-xs leading-relaxed">
                  <div className="border-b border-slate-800 pb-3 mb-3">
                    <h3 className="text-sm font-semibold text-white flex items-center gap-2">
                      <Sparkles size={16} className="text-indigo-400 animate-pulse" />
                      AI VLSI Advisor Panel
                    </h3>
                    <p className="text-xs text-slate-400">Collaborate with our expert hardware engineering mentor.</p>
                  </div>
                  <p className="text-slate-400 mb-4 font-mono leading-relaxed text-[11px]">
                    Use this consultation portal to ask about optimizing your synthesizable Verilog, modifying TLB sets & ways, writing SystemVerilog assertions, or implementing mult-level hierarchical tables.
                  </p>
                  
                  <div className="flex flex-col gap-2 font-mono text-[11px] text-indigo-300">
                    <span className="font-bold text-white uppercase block text-[10px] tracking-wide mb-1 text-slate-500">Suggested Topics:</span>
                    <button 
                      onClick={() => setChatMessage("How do I structure a 2-level SV32 page walker state machine inside synthesizable Verilog?")}
                      className="text-left bg-slate-950 p-2.5 rounded border border-slate-800 hover:border-indigo-500 transition hover:text-white"
                    >
                      "How do I structure a 2-level page walker state machine?"
                    </button>
                    <button 
                      onClick={() => setChatMessage("What are standard assertions to verify context boundaries in an MMU?")}
                      className="text-left bg-slate-950 p-2.5 rounded border border-slate-800 hover:border-indigo-500 transition hover:text-white"
                    >
                      "What assertions should I write to verify context isolation?"
                    </button>
                    <button 
                      onClick={() => setChatMessage("How does tree-PLRU timing compare against true-LRU as we scale ways to 8?")}
                      className="text-left bg-slate-950 p-2.5 rounded border border-slate-800 hover:border-indigo-500 transition hover:text-white"
                    >
                      "Explain tree-PLRU timing vs true-LRU for 8 ways."
                    </button>
                  </div>
                </div>
              </div>

              {/* Right Column (8 cols) chat box */}
              <div className="lg:col-span-8 flex flex-col">
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-5 shadow-xl flex flex-col h-[500px]">
                  
                  {/* Chat logs */}
                  <div className="flex-1 overflow-y-auto p-4 bg-slate-950 rounded-lg border border-slate-800 flex flex-col gap-4 mb-4">
                    {chatHistory.map((msg, index) => (
                      <div 
                        key={index} 
                        className={`max-w-[85%] rounded-xl p-3.5 text-xs leading-relaxed font-mono ${
                          msg.sender === "user" 
                            ? "bg-indigo-600 text-white self-end rounded-br-none" 
                            : "bg-slate-900 border border-slate-800 text-slate-300 self-start rounded-bl-none"
                        }`}
                      >
                        <div className="flex items-center gap-1.5 mb-1 text-[10px] font-bold text-slate-400">
                          {msg.sender === "user" ? <User size={12} /> : <Cpu size={12} />}
                          <span>{msg.sender === "user" ? "You (Hardware Engineer)" : "AI VLSI Advisor"}</span>
                        </div>
                        <div className="whitespace-pre-wrap">{msg.text}</div>
                      </div>
                    ))}
                    {isChatLoading && (
                      <div className="bg-slate-900 border border-slate-800 text-slate-400 self-start rounded-xl rounded-bl-none p-3 max-w-[80%] text-xs font-mono animate-pulse flex items-center gap-2">
                        <Cpu size={14} className="animate-spin text-indigo-400" />
                        <span>Advisor is analyzing logic paths...</span>
                      </div>
                    )}
                    <div ref={chatBottomRef} />
                  </div>

                  {/* Input form */}
                  <div className="flex gap-2 font-mono">
                    <input
                      type="text"
                      value={chatMessage}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleSendChatMessage();
                      }}
                      onChange={(e) => setChatMessage(e.target.value)}
                      placeholder="Ask your VLSI expert mentor..."
                      className="flex-1 bg-slate-950 border border-slate-800 px-4 py-2.5 rounded-lg text-xs focus:outline-none focus:border-indigo-500 text-slate-100 font-medium"
                    />
                    <button
                      onClick={handleSendChatMessage}
                      className="bg-indigo-600 hover:bg-indigo-500 text-white px-5 rounded-lg flex items-center justify-center transition shadow-md shadow-indigo-600/10"
                    >
                      <Send size={15} />
                    </button>
                  </div>

                </div>
              </div>

            </motion.div>
          )}

          {/* TAB 5: TECHNICAL QUIZ CORNER */}
          {activeTab === "quiz" && (
            <motion.div
              key="quiz"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.2 }}
              className="max-w-3xl mx-auto"
            >
              <div className="bg-slate-900 border border-slate-800 rounded-xl p-6 shadow-xl flex flex-col gap-6">
                
                {/* Header info */}
                <div className="flex items-center justify-between border-b border-slate-800 pb-4">
                  <div className="flex items-center gap-2.5">
                    <div className="bg-indigo-600 p-1.5 rounded text-white">
                      <BookOpen size={18} />
                    </div>
                    <div>
                      <h3 className="font-mono text-sm font-bold text-white">
                        Silicon & Architecture Challenge
                      </h3>
                      <p className="text-[11px] text-slate-400 mt-0.5">Test your understanding of MMUs, physical caches, and PLRU</p>
                    </div>
                  </div>
                  <span className="font-mono text-xs text-indigo-400">
                    Question: {currentQuizIndex + 1} / {quizQuestions.length}
                  </span>
                </div>

                {/* Score panel */}
                {!quizCompleted && (
                  <div className="bg-slate-950 p-4 border border-slate-800 rounded-lg flex items-center justify-between font-mono text-xs">
                    <span className="text-slate-400">Operational Score Tally:</span>
                    <span className="text-sm font-bold text-white bg-slate-900 px-3 py-1 rounded border border-slate-800 text-emerald-400">
                      {quizScore} out of {quizQuestions.length}
                    </span>
                  </div>
                )}

                {/* Active question */}
                {!quizCompleted ? (
                  <div className="flex flex-col gap-4 font-mono text-xs">
                    <div className="bg-slate-950/60 p-4 border border-slate-800 rounded-lg text-sm text-white font-medium leading-relaxed">
                      {quizQuestions[currentQuizIndex].question}
                    </div>

                    <div className="flex flex-col gap-2">
                      {quizQuestions[currentQuizIndex].options.map((opt, oIdx) => {
                        const isSelected = selectedQuizAns === oIdx;
                        const isCorrect = oIdx === quizQuestions[currentQuizIndex].answerIndex;
                        const showsFail = isSelected && !isCorrect;

                        let style = "bg-slate-950 border-slate-800/80 text-slate-300 hover:bg-slate-900/60";
                        if (selectedQuizAns !== null) {
                          if (isCorrect) {
                            style = "bg-emerald-500/10 border-emerald-500 text-emerald-400 shadow-md shadow-emerald-500/5 font-semibold";
                          } else if (showsFail) {
                            style = "bg-rose-500/10 border-rose-500 text-rose-400 shadow-md shadow-rose-500/5 font-semibold";
                          } else {
                            style = "bg-slate-950 border-slate-900 text-slate-600 opacity-50";
                          }
                        }

                        return (
                          <button
                            key={oIdx}
                            disabled={selectedQuizAns !== null}
                            onClick={() => {
                              setSelectedQuizAns(oIdx);
                              setShowQuizExpl(true);
                              if (oIdx === quizQuestions[currentQuizIndex].answerIndex) {
                                setQuizScore(prev => prev + 1);
                              }
                            }}
                            className={`w-full text-left p-3.5 rounded-lg border text-xs transition flex items-center justify-between gap-3 ${style}`}
                          >
                            <span>{opt}</span>
                            {selectedQuizAns !== null && isCorrect && <CheckCircle2 size={13} className="text-emerald-400 shrink-0" />}
                            {selectedQuizAns !== null && showsFail && <AlertTriangle size={13} className="text-rose-400 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>

                    {showQuizExpl && (
                      <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="bg-slate-950 border border-slate-800 rounded-lg p-4 text-[11px] leading-relaxed text-slate-400"
                      >
                        <span className="font-bold text-white uppercase block text-[10px] tracking-wider mb-1">Hardware Explanation:</span>
                        {quizQuestions[currentQuizIndex].explanation}
                      </motion.div>
                    )}

                    {selectedQuizAns !== null && (
                      <button
                        onClick={() => {
                          setSelectedQuizAns(null);
                          setShowQuizExpl(false);
                          if (currentQuizIndex + 1 < quizQuestions.length) {
                            setCurrentQuizIndex(prev => prev + 1);
                          } else {
                            setQuizCompleted(true);
                          }
                        }}
                        className="bg-indigo-600 hover:bg-indigo-500 text-white font-semibold py-2.5 rounded-lg transition py-2 text-center"
                      >
                        {currentQuizIndex + 1 < quizQuestions.length ? "Next Question" : "See Final Score"}
                      </button>
                    )}

                  </div>
                ) : (
                  <motion.div
                    initial={{ scale: 0.95 }}
                    animate={{ scale: 1 }}
                    className="text-center font-mono py-6 flex flex-col items-center gap-4 text-xs"
                  >
                    <CheckCircle2 size={44} className="text-emerald-400 animate-bounce" />
                    <div>
                      <h4 className="text-sm font-bold text-white mb-1">Verification Suite Completed!</h4>
                      <p className="text-slate-400">All logic validation parameters checked successfully.</p>
                    </div>
                    <div className="bg-slate-950 border border-slate-800 rounded-lg p-4 text-center my-2 font-bold text-white">
                      <span>FINAL PERFORMANCE ACCURACY:</span>
                      <span className="block text-2xl text-emerald-400 mt-1">
                        {Math.round((quizScore / quizQuestions.length) * 100)}%
                      </span>
                      <span className="text-[10px] text-slate-500 font-normal block mt-1">
                        {quizScore} correct answers out of {quizQuestions.length} questions
                      </span>
                    </div>
                    <button
                      onClick={() => {
                        setCurrentQuizIndex(0);
                        setSelectedQuizAns(null);
                        setQuizScore(0);
                        setShowQuizExpl(false);
                        setQuizCompleted(false);
                      }}
                      className="bg-slate-800 hover:bg-slate-700 text-slate-200 px-6 py-2 rounded-lg font-bold border border-slate-700 transition"
                    >
                      Reset and Re-run Quiz
                    </button>
                  </motion.div>
                )}

              </div>
            </motion.div>
          )}

          {/* TAB 6: MASTER INTERVIEW QUESTION SHEETS */}
          {activeTab === "interviews" && (
            <motion.div
              key="interviews"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.2 }}
              className="max-w-4xl mx-auto flex flex-col gap-6"
            >
              
              {/* Search tool block */}
              <div className="bg-slate-900 border border-slate-800 p-5 rounded-xl shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <h3 className="font-mono text-sm font-bold text-white flex items-center gap-2">
                    <HelpCircle size={16} className="text-indigo-400" />
                    Processor & VLSI Interview Preparator
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">Top 10 academic and industry questions with expert hardware engineer answers</p>
                </div>
                
                <div className="relative shrink-0 w-full md:w-64 font-mono">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search questions..."
                    className="w-full bg-slate-950 border border-slate-800 pl-8 pr-4 py-1.5 rounded text-xs focus:outline-none focus:border-indigo-500 text-slate-200"
                  />
                  <Search size={13} className="absolute left-2.5 top-2.5 text-slate-600" />
                </div>
              </div>

              {/* Questions Accordion List */}
              <div className="flex flex-col gap-3 font-mono text-xs">
                {interviewQuestions
                  .filter(q => q.q.toLowerCase().includes(searchQuery.toLowerCase()) || q.a.toLowerCase().includes(searchQuery.toLowerCase()))
                  .map((qa, index) => {
                    const isExpanded = expandedQuestion === index;
                    return (
                      <div 
                        key={index} 
                        className="bg-slate-900 border border-slate-800 rounded-lg overflow-hidden shadow-md"
                      >
                        <button
                          onClick={() => setExpandedQuestion(isExpanded ? null : index)}
                          className="w-full text-left p-4 hover:bg-slate-800/40 transition flex items-center justify-between gap-4 font-bold text-slate-200 text-xs tracking-tight"
                        >
                          <span className="flex items-center gap-2">
                            <span className="text-indigo-400 text-[10px] bg-indigo-500/10 border border-indigo-500/20 px-1.5 py-0.5 rounded">
                              Q{index + 1}
                            </span>
                            <span>{qa.q}</span>
                          </span>
                          <ChevronDown 
                            size={14} 
                            className={`text-slate-500 transition-transform duration-200 ${isExpanded ? "rotate-180 text-white" : ""}`} 
                          />
                        </button>

                        <AnimatePresence>
                          {isExpanded && (
                            <motion.div
                              initial={{ height: 0, opacity: 0 }}
                              animate={{ height: "auto", opacity: 1 }}
                              exit={{ height: 0, opacity: 0 }}
                              className="border-t border-slate-800/80 bg-slate-950 p-4 text-[11px] leading-relaxed text-slate-400"
                            >
                              <span className="font-bold text-white uppercase block text-[10px] tracking-wider mb-2 text-indigo-400">Engineering Response:</span>
                              <p className="whitespace-pre-wrap">{qa.a}</p>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    );
                  })}
              </div>

            </motion.div>
          )}

        </AnimatePresence>

      </main>

      {/* FOOTER BAR */}
      <footer className="border-t border-slate-800 bg-slate-900/40 text-slate-500 py-6 text-center text-[11px] font-mono leading-relaxed mt-12 shrink-0">
        <p>MMU Verilog lab sandbox • Synthesizable Set-Associative Layouts • course course project bundle</p>
        <p className="text-[10px] text-slate-600 mt-1">Conforms with IEEE 1364-2005 standard requirements. Verified compile target: Yosys 0.9+</p>
      </footer>

    </div>
  );
}
