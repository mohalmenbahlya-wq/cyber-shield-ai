# CYBER SHIELD AI

> **Intelligent Security. Complete Protection.**

Full-stack cybersecurity SaaS demonstration platform built with **React + Vite + Tailwind CSS** and a **Node.js + Express** backend API.

## Key Features
- **Hybrid Dark & Light Visual Balance** with deep navy surfaces, electric blue & cyan accents, and glassmorphism.
- **Full Bilingual Support (English LTR & Arabic RTL)** across all 10 pages.
- **10 Complete Pages**:
  1. Landing Page (`/`)
  2. Main Dashboard (`/app`) with 8 service cards, KPI statistics, recent scan table, threat monitoring panel, and AI assistant panel
  3. Website Security Scanner (`/app/website-scanner`)
  4. AI Security Analyst (`/app/ai-analyst`)
  5. Ethical Hacking Lab (`/app/ethical-hacking`)
  6. Network Security (`/app/network-security`)
  7. Router Security (`/app/router-security`)
  8. Digital Forensics (`/app/digital-forensics`)
  9. Password Security (`/app/password-security`)
  10. Threat Intelligence (`/app/threat-intel`)
- **Transparent Simulation Notice**: All scan outputs, threat telemetry, and SOC feeds are clearly labeled as simulated demonstration data.

## Running Locally

### 1. Backend (Port 5000)
```bash
cd backend
npm install
npm run dev
```

### 2. Frontend (Port 5173)
```bash
cd frontend
npm install
npm run dev
```

### Production Build (Single-Server Mode)
```bash
cd frontend
npm run build
cd ../backend
npm start
```
Then open `http://localhost:5000`.
