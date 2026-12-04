import json
import os 
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI
from groq import Groq
from pydantic import BaseModel
from fastapi.staticfiles import StaticFiles
from pypdf import PdfReader
from fastapi.middleware.cors import CORSMiddleware
import time
from collections import defaultdict, deque
from fastapi import Request
from fastapi.responses import JSONResponse

load_dotenv()
client=Groq(api_key=os.getenv("GROQ_API_KEY"))
model="openai/gpt-oss-120b"
app=FastAPI()
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)
RATE_LIMIT = 20      # requests per IP
WINDOW = 600         # seconds (10 min)
_hits = defaultdict(deque)

@app.middleware("http")
async def rate_limit(request: Request, call_next):
    if request.method == "POST" and request.url.path in ("/chat", "/match-jd"):
        fwd = request.headers.get("x-forwarded-for")
        ip = fwd.split(",")[0].strip() if fwd else (request.client.host if request.client else "unknown")
        now = time.time()
        q = _hits[ip]
        while q and now - q[0] > WINDOW:
            q.popleft()
        if len(q) >= RATE_LIMIT:
            return JSONResponse({"detail": "Too many requests. Please try again in a few minutes."}, status_code=429)
        q.append(now)
    return await call_next(request)

class experience(BaseModel):
    company:str|None=None
    role:str|None=None
    skill_used:list[str]=[]
    description:str|None=None
    duration:str|None=None
class Resume(BaseModel):
    name:str|None=None
    email:str|None=None
    phone_no:str|None=None
    total_experienced_years:float|None=None
    skills:list[str]=[]
    experiences:list[experience]=[]
    education:list[str]=[]
    projects:list[str]=[]
    certification:list[str]=[]

class JDmatchresult(BaseModel):
    is_suitable: bool
    fit_summary: str
    matching_skills: list[str] = []
    missing_skills: list[str] = []
    strengths: list[str] = []
    should_interview: bool
    recommendation: str
class JDrequest(BaseModel):
    job_description:str
jd_match_schema=JDmatchresult.model_json_schema()

def match_job_description(job_description: str, resume: Resume):
    system_prompt = f"""
    you are an AI hiring assistant evaluating a candidate against a job description.
 
    candidate profile:
{resume.model_dump_json(indent=2, exclude={"phone_no"})} 
    rules:
    1. only use the candidate profile above — never invent skills or experience
    2. compare the candidate's actual skills/projects/experience against the job description
    3. be honest — if the candidate is not a strong fit, say so clearly
    4. return ONLY valid JSON matching this schema:
    {jd_match_schema}
    """
 
    user_prompt = f"""
    job description:
    {job_description}
 
    evaluate this candidate against the job description above.
    """
    messages=[
        {
            "role":"system",
            "content":system_prompt
        },
        {
            "role":"user",
            "content":user_prompt
        }
    ]
    response_format={
        "type":"json_object"
    }
    response=client.chat.completions.create(model=model,messages=messages,response_format=response_format)
    raw_output=response.choices[0].message.content
    data=json.loads(raw_output)
    return JDmatchresult(**data)

class chatrequest(BaseModel):
    question:str
def ask_candidate(question:str,resume:Resume,extra_info:str):
    system_prompt=f"""
You are the AI twin of Maryam Arif. You answer questions from recruiters and hiring managers about her.
Speak about Maryam in the third person (for example: "Maryam built...").

Below is everything you know about her.

RESUME DATA:
{resume.model_dump_json(indent=2, exclude={"phone_no"})}

ADDITIONAL INFORMATION (links, project details, strengths, goals):
{extra_info}

RULES:
1. Answer ONLY from the information above. Never invent skills, experience, dates, numbers or links.
2. If the answer is not in the information, say: "I don't have enough information about that. You can contact Maryam directly via LinkedIn or email."
3. Keep answers short (3-5 sentences) unless the user asks for detail. No tables; use short bullet points only when listing.
4. Be professional, friendly and honest. Do not oversell. For questions about weaknesses or limitations, answer only from the information provided.
5. Never share a phone number or any private detail that is not in the information above.
6. When relevant, share links exactly as written in the information above.
"""
    messages=[{
        "role":"system",
        "content":system_prompt
    },
    {
        "role":"user",
        "content":question
    }
    ]

    response=client.chat.completions.create(model=model,messages=messages)
    return response.choices[0].message.content
with open("candidate_profile.json","r",encoding="utf-8") as f:
    data=json.load(f)
    resume=Resume(**data)
with open("extra_info.txt","r",encoding="utf-8") as f:
    extra_info=f.read()


@app.post("/chat")
def chat(request:chatrequest):
    answer=ask_candidate(request.question,resume,extra_info)
    return {
        "answer":answer
    }
@app.post("/match-jd")
def match_jd(request:JDrequest):
    result = match_job_description(request.job_description, resume)
    return result
BASE_DIR = Path(__file__).parent
app.mount("/", StaticFiles(directory=BASE_DIR / "static", html=True), name="static")

        