import json
import os 
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI
from groq import Groq
from pydantic import BaseModel
from pypdf import PdfReader
from fastapi.middleware.cors import CORSMiddleware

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
    {resume.model_dump_json(indent=2)}
 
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
    you are an AI assistant repreasenting jon candidate 
    below is the everything you know about candidate

    resume data:
    {resume.model_dump_json(indent=2)}

    additional professional information:
    {extra_info}
    rules:
    1. answer only using this information

    2. do no invent information

    3.if information is unavaialble 
    say,
    i dont have enough information about this

    4. never hallucinate

    5. answer as if HR interviewing this candidate

    6. be professional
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

@app.get("/")
def home():
    return {
        "message":"this is the home page "
    }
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

        