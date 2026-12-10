# DocChat – Ask your documents (React + FastAPI + Groq)

Upload **PDF, DOCX/DOC, TXT/MD, XLSX/CSV, PPTX** files and chat with them.
Answers come only from your files and show their sources (page / slide / sheet rows / section).

```
Groq_DocChat/
├── backend/                 # Python + FastAPI
│   ├── app/
│   │   ├── main.py          # API routes
│   │   ├── loaders.py       # PDF, DOCX, DOC, TXT, CSV, XLSX, PPTX readers
│   │   ├── chunker.py       # overlapping word chunks
│   │   ├── embeddings.py    # sentence-transformers (all-MiniLM-L6-v2)
│   │   ├── store.py         # per-session vector store (numpy)
│   │   ├── llm.py           # Groq prompt + call
│   │   └── config.py
│   ├── requirements.txt
│   └── .env.example
└── frontend/                # React + Vite
    ├── src/ (App.jsx, api.js, components/, styles.css)
    ├── package.json
    └── vite.config.js       # proxies /api -> http://127.0.0.1:8000
```

## 1. Run the backend (Terminal 1)
```powershell
cd backend
python -m venv .venv
.venv\Scripts\activate
python -m pip install --upgrade pip
python -m pip install -r requirements.txt
copy .env.example .env        # then put your GROQ_API_KEY inside .env
uvicorn app.main:app --reload --port 8000
```
API docs: http://127.0.0.1:8000/docs

## 2. Run the frontend (Terminal 2) – needs Node.js 18+
```powershell
cd frontend
npm install
npm run dev
```
Open http://localhost:5173

## Notes
- Legacy **.doc** needs LibreOffice installed (used to convert it). Otherwise save it as .docx.
- Scanned PDFs (images only) have no text and can't be read without OCR.
- Spreadsheets are indexed as row groups plus a column overview. Questions about a few rows work
  well; "sum of the whole column" over big sheets needs more than retrieval.
- Uploaded data is kept in memory per browser session and is lost when the backend restarts.
- First start downloads the embedding model (~90 MB) once.
