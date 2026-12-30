# StockSaar

Personal stock analysis app. Phase 1: prices, news, stock pages and track record.

- `requirements/` business and system requirements
- `backend/` Java 25, Spring Boot, Maven, Flyway
- `frontend/` React (Vite)
- `data-job/` Python data collection job

## Run locally (in this order)

Needs Docker Desktop, JDK 25, Maven, Node.js 22 or later, and Python 3.11 or later.

1. Database: `docker compose up -d`
2. Back end (creates the tables): `cd backend && mvn spring-boot:run`
3. Front end: `cd frontend && npm ci && npm run dev`, then open http://localhost:5173
4. Data job:

       cd data-job
       python3 -m venv .venv && source .venv/bin/activate
       pip install -r requirements.txt
       python main.py

## Status

Skeleton only. The data job records a run but does not collect market data yet.
