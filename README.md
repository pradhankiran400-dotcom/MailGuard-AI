# MailGuard AI

AI-powered Gmail Security & Reply Advisory application with FastAPI, scikit-learn spam probability scoring, Groq LLM analysis (with multi-key failover), SQLite user/activity audit logging, and a React + Vite frontend.

## Local Setup

### 1. Backend
1. Copy `.env.example` to `.env` and fill in your secrets (`SESSION_SECRET`, `GROQ_API_KEY`, etc.).
2. Place your Google OAuth client file at `backend/credentials.json`.
3. Install dependencies and start the server:
   ```powershell
   cd backend
   ..\venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
   ```

### 2. Frontend
```powershell
cd frontend
npm install
npm run dev
```

## Deploying on Render

1. Push this repository to GitHub (`.env`, `credentials.json`, `token.json`, and `*.db` are gitignored).
2. In Render, create services using `render.yaml` (Blueprint) or manually:
   - **Backend (`mailguard-api`)**:
     - Root Directory: `backend`
     - Build Command: `pip install -r requirements.txt`
     - Start Command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
     - Env Vars: `SESSION_SECRET`, `COOKIE_SECURE=true`, `FRONTEND_URL`, `GOOGLE_REDIRECT_URI` (`https://<your-backend>.onrender.com/auth/callback`), `GOOGLE_CLIENT_SECRET_JSON` (paste contents of `credentials.json`), `GROQ_API_KEY`, `GROQ_API_KEY_2`, `GROQ_API_KEY_3`.
   - **Frontend (`mailguard-web`)**:
     - Root Directory: `frontend`
     - Build Command: `npm install && npm run build`
     - Publish Directory: `dist`
     - Env Var: `VITE_API_BASE_URL=https://<your-backend>.onrender.com`
3. Add `https://<your-backend>.onrender.com/auth/callback` to **Authorized redirect URIs** in Google Cloud Console.
