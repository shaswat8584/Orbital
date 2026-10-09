# Orbital

> A fast, keyboard-first, Linear-inspired issue and project management platform built for software development teams.

---

## 📖 Specifications & Architecture Docs

- [PRD.md](./PRD.md) — Product Requirements Document (Goals, Non-Goals, Feature Specs)
- [TECHNICAL_ARCHITECTURE.md](./TECHNICAL_ARCHITECTURE.md) — System Architecture, Modules, Security, and Conventions
- [DATABASE_SCHEMA.md](./DATABASE_SCHEMA.md) — MongoDB Schemas, Indexes, and Relational Rules
- [DESIGN.md](./DESIGN.md) — Design Tokens, Dark/Light Themes, Information Density, and Shortcuts
- [IMPLEMENTATION_PLAN.md](./IMPLEMENTATION_PLAN.md) — Step-by-Step Delivery Roadmap & Milestones

---

## 🛠️ Technology Stack

- **Architecture:** Modular Monolith with `npm workspaces`
- **Frontend (`apps/web`):** React 18, Vite, Tailwind CSS, Lucide React, TanStack Query, React Router, Zod
- **Backend (`apps/api`):** Node.js, Express, MongoDB, Mongoose, Zod, Session Auth
- **Testing:** Vitest, React Testing Library, Supertest, Playwright
- **Language Constraint:** **JavaScript & JSX ONLY** (No TypeScript)

---

## 📁 Repository Structure

```text
orbital/
├── apps/
│   ├── web/                     # React + Vite frontend
│   │   ├── src/
│   │   │   ├── app/             # Application shell & routing
│   │   │   ├── components/      # UI components (atoms/layout)
│   │   │   ├── features/        # Feature modules
│   │   │   ├── styles/          # Design tokens & Tailwind CSS
│   │   │   └── main.jsx         # App entrypoint
│   │   ├── index.html
│   │   ├── vite.config.js
│   │   └── package.json
│   │
│   └── api/                     # Express REST API
│       ├── src/
│       │   ├── config/          # Centralized Zod environment validation
│       │   ├── database/        # Mongoose database connection
│       │   ├── middleware/      # Error handlers, auth, security
│       │   ├── app.js           # Express app setup & health routes
│       │   └── server.js        # Server listener & graceful shutdown
│       ├── tests/               # API integration & unit tests
│       └── package.json
│
├── .env.example                 # Documented environment template
├── .gitignore
├── eslint.config.js             # Monorepo ESLint 9 configuration
├── playwright.config.js         # Playwright E2E configuration
├── package.json                 # Monorepo workspace orchestration
└── README.md
```

---

## 🚀 Getting Started

### 1. Prerequisites

- **Node.js** >= 18 (Tested on v24.18.0)
- **npm** >= 9
- **MongoDB** running locally on port `27017` (or remote MongoDB URI)

### 2. Installation

Clone the repository and install dependencies from the root:

```bash
npm install
```

### 3. Environment Configuration

Copy the example environment file:

```bash
cp .env.example .env
```

Ensure your `.env` contains:

```dotenv
# API Configuration
NODE_ENV=development
PORT=5000
WEB_ORIGIN=http://localhost:5173
MONGODB_URI=mongodb://127.0.0.1:27017/orbital
SESSION_SECRET=dev-secret-replace-with-a-random-32-char-string-in-production
SESSION_COOKIE_NAME=orbital.sid

# Frontend Configuration
VITE_API_URL=http://localhost:5000/api/v1
```

### 4. Running the Development Servers

Start both frontend and backend concurrently:

```bash
npm run dev
```

Or run them individually:

```bash
# Start API only (http://localhost:5000)
npm run dev:api

# Start Web frontend only (http://localhost:5173)
npm run dev:web
```

---

## 🧪 Testing & Quality Checks

Run all automated tests across workspaces:

```bash
# Run Vitest test suites
npm test

# Run API tests only (Health & Environment validation)
npm run test:api

# Run Web tests only (Component & rendering tests)
npm run test:web

# Run ESLint across the monorepo
npm run lint

# Build production bundles
npm run build
```

---

## 🏥 Health Check Endpoints

- **Root Health:** `GET http://localhost:5000/health`
- **Versioned API Health:** `GET http://localhost:5000/api/v1/health`

Expected response:

```json
{
  "status": "ok",
  "service": "orbital-api",
  "version": "1.0.0",
  "timestamp": "2026-10-09T08:00:00.000Z",
  "uptime": 42,
  "database": {
    "status": "connected"
  }
}
```
