# Orbis ISP Billing System

> Connect every subscriber. Bill every shilling.

A full-stack multi-tenant ISP billing platform built for Kenyan ISPs. Automate M-Pesa billing, manage MikroTik devices remotely, generate invoices, send SMS alerts, and give subscribers a self-service portal.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 18 + Vite + TailwindCSS + shadcn/ui |
| State / Data | TanStack Query v5 + Zustand |
| Charts | Recharts |
| Real-time | Socket.io |
| Backend | Node.js + Express.js |
| ORM | Prisma |
| Database | PostgreSQL |
| Cache + Queue | Redis + BullMQ |
| Payments | M-Pesa Daraja API + Airtel Money Kenya |
| SMS | Africa's Talking |
| MikroTik | node-routeros (RouterOS API) |
| PDF | Puppeteer |
| Email | Nodemailer + Mailgun |
| Storage | Cloudflare R2 (S3-compatible) |

---

## Project Structure

```
orbis/
├── frontend/          # React + Vite app
├── backend/           # Node.js + Express API
├── docker-compose.yml # Local dev: PostgreSQL + Redis
└── README.md
```

---

## Quick Start

### 1. Prerequisites
- Node.js 20+
- Docker & Docker Compose
- A Safaricom Daraja API account
- Africa's Talking account
- MikroTik router with API enabled

### 2. Clone and install
```bash
git clone https://github.com/yourname/orbis.git
cd orbis

# Backend
cd backend && npm install

# Frontend
cd ../frontend && npm install
```

### 3. Start infrastructure
```bash
# From project root
docker-compose up -d
```

### 4. Set up backend environment
```bash
cd backend
cp .env.example .env
# Fill in your credentials (see .env.example)
npx prisma migrate dev
npx prisma db seed
```

### 5. Start dev servers
```bash
# Terminal 1 — Backend
cd backend && npm run dev

# Terminal 2 — Frontend
cd frontend && npm run dev
```

Backend: http://localhost:4000
Frontend: http://localhost:5173

---

## Environment Variables

See `backend/.env.example` for all required variables.

---

## Deployment

- **Backend**: Railway or Render (Node.js service)
- **Frontend**: Vercel or Cloudflare Pages
- **Database**: Railway PostgreSQL or Supabase
- **Redis**: Railway Redis or Upstash
- **Storage**: Cloudflare R2

---

## License
MIT
