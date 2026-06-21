"""
AI Sales Pilot — AI Engine
STT (Speech-to-Text) + LLM Tahlil Tizimi
"""

import os
import asyncio
import tempfile
from concurrent.futures import ThreadPoolExecutor
from fastapi import FastAPI, HTTPException, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import httpx
import psycopg2
from openai import OpenAI

from config import GROQ_API_KEY, DATABASE_URL, DASHBOARD_URL

app = FastAPI(
    title="AI Sales Pilot — Engine",
    description="Audio suhbatlarni tahlil qiluvchi AI tizimi",
    version="1.0.0"
)

# CORS — production uchun aniq domenlar ko'rsatilishi kerak
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        DASHBOARD_URL,
        "http://localhost:3000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# OpenAI client
client = OpenAI(api_key=GROQ_API_KEY, base_url="https://api.groq.com/openai/v1") if GROQ_API_KEY else None

# Thread pool — sync OpenAI SDK chaqiruvlari uchun
_executor = ThreadPoolExecutor(max_workers=4)


# ========== MODELS ==========

class AnalyzeRequest(BaseModel):
    callId: str
    audioUrl: str


class AnalyzeResponse(BaseModel):
    callId: str
    score: int
    summary: str
    transcript: str
    recommendedLessonId: str | None = None

class QueuedResponse(BaseModel):
    message: str
    callId: str


# ========== DATABASE HELPER ==========

def get_db_connection():
    """PostgreSQL ulanish"""
    return psycopg2.connect(DATABASE_URL)


def find_lesson_in_db(tag: str) -> str | None:
    """Mos darsni bazadan izlash"""
    if not tag or len(tag.strip()) == 0:
        return None
        
    conn = get_db_connection()
    cur = conn.cursor()
    try:
        # Tag so'zi qatnashgan darsni izlash
        cur.execute("""
            SELECT id FROM "Lesson" 
            WHERE title ILIKE %s OR type ILIKE %s
            LIMIT 1
        """, (f"%{tag}%", f"%{tag}%"))
        row = cur.fetchone()
        return row[0] if row else None
    except Exception as e:
        print(f"Error finding lesson: {e}")
        return None
    finally:
        cur.close()
        conn.close()

def update_analysis_in_db(call_id: str, score: int, summary: str, transcript: str, lesson_id: str | None = None):
    """AI tahlil natijasini bazaga yozish"""
    conn = get_db_connection()
    cur = conn.cursor()
    
    try:
        # AiAnalysis jadvaliga yozish
        cur.execute("""
            INSERT INTO "AiAnalysis" (id, "callId", score, summary, transcript, "recommendedLessonId", "createdAt")
            VALUES (gen_random_uuid(), %s, %s, %s, %s, %s, NOW())
            ON CONFLICT ("callId") DO UPDATE 
            SET score = EXCLUDED.score, summary = EXCLUDED.summary, transcript = EXCLUDED.transcript, "recommendedLessonId" = EXCLUDED."recommendedLessonId"
        """, (call_id, score, summary, transcript, lesson_id))
        
        # CallRecord statusini yangilash
        cur.execute("""
            UPDATE "CallRecord" SET status = 'COMPLETED' WHERE id = %s
        """, (call_id,))
        
        conn.commit()
    except Exception as e:
        conn.rollback()
        raise e
    finally:
        cur.close()
        conn.close()

def update_analysis_status_failed(call_id: str):
    """Agar tahlil oxiriga yetmasa CallRecord statusini FAILED ga o'zgartirish"""
    conn = get_db_connection()
    cur = conn.cursor()
    try:
        cur.execute("""
            UPDATE "CallRecord" SET status = 'FAILED' WHERE id = %s
        """, (call_id,))
        conn.commit()
    except Exception as e:
        conn.rollback()
        print(f"Failed to update status to FAILED: {e}")
    finally:
        cur.close()
        conn.close()


# ========== STT (SPEECH-TO-TEXT) ==========

async def transcribe_audio(audio_url: str) -> str:
    """Audio faylni matnga aylantirish (OpenAI Whisper)"""
    if not client:
        raise HTTPException(status_code=500, detail="Groq API kaliti sozlanmagan")
    
    # Audio faylni yuklab olish
    async with httpx.AsyncClient() as http_client:
        response = await http_client.get(audio_url, follow_redirects=True)
        if response.status_code != 200:
            raise HTTPException(status_code=400, detail="Audio faylni yuklab bo'lmadi")
        audio_bytes = response.content
    
    # Vaqtincha faylga saqlash (tempfile — Windows/Linux mos)
    temp_file = tempfile.NamedTemporaryFile(suffix=".mp3", delete=False)
    temp_path = temp_file.name
    try:
        temp_file.write(audio_bytes)
        temp_file.close()
        
        # Whisper API orqali transkripsiya (sync chaqiruvni alohida thread'da bajarish)
        # client None emasligini yuqorida tekshirdik, shu uchun xavfsiz
        openai_client = client  # local reference for thread safety
        assert openai_client is not None
        
        def _transcribe() -> str:
            with open(temp_path, "rb") as audio_file:
                result = openai_client.audio.transcriptions.create(
                    model="whisper-large-v3-turbo",
                    file=audio_file,
                    language="uz",  # O'zbek tili
                    response_format="text"
                )
                return result if isinstance(result, str) else str(result)
        
        loop = asyncio.get_event_loop()
        transcription = await loop.run_in_executor(_executor, _transcribe)  # type: ignore[arg-type]
    finally:
        # Vaqtincha faylni o'chirish
        os.remove(temp_path)
    
    return transcription


# ========== LLM TAHLIL ==========

ANALYSIS_PROMPT = """Sen professional sotuv tahlilchisi va coach (o'qituvchi) sifatida ish ko'rayapsan.

Quyida sotuvchi va mijoz o'rtasidagi telefon suhbati matni berilgan. Uni sinchiklab tahlil qil va quyidagilarni qil:

1. **BAL BER (1 dan 5 gacha):**
   - 5 BALL = A'lo suhbat. Skriptga 100% amal qilgan, e'tirozlarni professional ishlagan.
   - 4 BALL = Yaxshi, lekin kichik imkoniyatlar boy berilgan (cross-sell aytilmagan va h.k).
   - 3 BALL = O'rtacha. E'tirozlarga javob bera olmagan, sotuv ehtimoli past.
   - 2 BALL = Yomon. Mijoz asabiylashgan yoki sotuvchi tutilib qolgan.
   - 1 BALL = Kritik yomon. Qo'pollik, kompaniya obro'siga ziyon.

2. **XULOSA YOZ (3-4 gap bilan):**
   Nimada yaxshi ish qildi? Nimada xato qildi? Nima qilsa yaxshiroq bo'lardi?

3. **TAVSIYA (1-2 ta so'zdan iborat o'quv mavzusi):**
   Sotuvchining xatosini to'g'rilash uchun eng mos dars kalit so'zini yoz.
   Masalan: "Etirozni ishlash", "Ishonch", "Narx", "Skript", "Mahsulot", "Yopish"

Javobni FAQAT quyidagi formatda ber (boshqa hech narsa yozma):
BALL: [raqam]
XULOSA: [matn]
TAVSIYA: [matn]
"""


async def analyze_with_llm(transcript: str) -> tuple[int, str, str]:
    """LLM yordamida suhbatni tahlil qilish"""
    if not client:
        raise HTTPException(status_code=500, detail="Groq API kaliti sozlanmagan")
    
    openai_client = client  # local reference for thread safety
    assert openai_client is not None
    
    def _analyze() -> str:
        resp = openai_client.chat.completions.create(
            model="llama-3.1-8b-instant",
            messages=[
                {"role": "system", "content": ANALYSIS_PROMPT},
                {"role": "user", "content": f"Suhbat matni:\n\n{transcript}"}
            ],
            temperature=0.3,
            max_tokens=600
        )
        return resp.choices[0].message.content or ""
    
    loop = asyncio.get_event_loop()
    result = await loop.run_in_executor(_executor, _analyze)  # type: ignore[arg-type]
    
    # result yuqoridagi _analyze() dan keladi
    
    # Natijani parse qilish
    score = 3  # default
    summary = "Tahlil natijalari mavjud emas"
    tag = ""
    
    for line in result.strip().split("\n"):
        line = line.strip()
        if line.startswith("BALL:"):
            try:
                score = int(line.replace("BALL:", "").strip())
                score = max(1, min(5, score))  # 1-5 orasida
            except ValueError:
                score = 3
        elif line.startswith("XULOSA:"):
            summary = line.replace("XULOSA:", "").strip()
        elif line.startswith("TAVSIYA:"):
            tag = line.replace("TAVSIYA:", "").strip()
    
    return score, summary, tag


# ========== API ENDPOINTS ==========



@app.get("/")
async def root():
    """Service information"""
    from fastapi.responses import HTMLResponse
    return HTMLResponse(content=f"""
        <html>
            <head><title>AI Sales Pilot — Engine</title></head>
            <body style="font-family: sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 100vh; background: #0f172a; color: white;">
                <h1 style="color: #38bdf8;">AI Sales Pilot — Engine is Running</h1>
                <p>Status: <span style="color: #4ade80;">Active</span></p>
                <div style="background: #1e293b; padding: 20px; border-radius: 8px; border: 1px solid #334155;">
                    <p>API Docs: <a href="/docs" style="color: #38bdf8;">/docs</a></p>
                    <p>Health Check: <a href="/api/health" style="color: #38bdf8;">/api/health</a></p>
                </div>
            </body>
        </html>
    """)


@app.get("/api/health")
async def health_check():
    """Server holati va baza ulanishini tekshirish"""
    db_status = "error"
    try:
        conn = get_db_connection()
        cur = conn.cursor()
        cur.execute("SELECT 1")
        cur.close()
        conn.close()
        db_status = "ok"
    except Exception as e:
        db_status = f"error: {str(e)}"

    return {
        "status": "ok",
        "engine": "AI Sales Pilot",
        "groq_configured": bool(GROQ_API_KEY),
        "database": db_status
    }


async def background_analyze(call_id: str, audio_url: str):
    """Orqa fonda ishlovchi tahlil logikasi"""
    try:
        print(f"[Engine] {call_id} uchun tahlil boshlandi...")
        transcript = await transcribe_audio(audio_url)
        
        if not transcript or len(transcript.strip()) < 10:
            print(f"[Engine Error] {call_id} matn ajratib bo'lmadi")
            update_analysis_status_failed(call_id)
            return
            
        score, summary, tag = await analyze_with_llm(transcript)
        lesson_id = find_lesson_in_db(tag) if tag else None
        
        update_analysis_in_db(
            call_id=call_id,
            score=score,
            summary=summary,
            transcript=transcript,
            lesson_id=lesson_id
        )
        print(f"[Engine Success] {call_id} muvaffaqiyatli yakunlandi!")
    except Exception as e:
        print(f"[Engine Error] {call_id} tahlilda xato: {str(e)}")
        update_analysis_status_failed(call_id)


@app.post("/api/analyze", response_model=QueuedResponse)
async def analyze_call(request: AnalyzeRequest, background_tasks: BackgroundTasks):
    """
    Asinxron endpoint: Audio suhbatni tahlil qilish navbatga qo'yiladi
    """
    background_tasks.add_task(background_analyze, request.callId, request.audioUrl)
    return QueuedResponse(
        message="Tahlil navbatga qo'shildi va asinxron boshlandi",
        callId=request.callId
    )


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8001, reload=True)
