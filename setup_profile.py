import json
import os 
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI
from groq import Groq
from pydantic import BaseModel
from pypdf import PdfReader

load_dotenv()
client=Groq(api_key=os.getenv("GROQ_API_KEY"))
model="openai/gpt-oss-120b"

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
resume_schema=Resume.model_json_schema()

def parse_resume(resume_text):
    System_prompt=f"""
    you are an expert resume parser
    extract information from resume based on their meaning not the exact heading

    different resume may have different headings
    forexample:
    - experience
    - professional experience
    - work history
    - internship
    - employment
     they may all conatin relevent experience

     skills may also appear in skills section ,work expeience project or internship

     Return only valid json format matching this schema:
     {resume_schema}
    Important rules:
    1. do not invent informarion
    2.if value is no available ,return null
    3. if a list has no informtion, return empty list
    4.include internship inside experience
    5.extract skills mention across entire resume

    """
    user_prompt=f"""
    parse the following resume
    {resume_text}
    """
    message_system={
        "role":"system",
        "content":System_prompt
    }
    message_user={
        "role":"user",
        "content":user_prompt
    }
    messages=[message_system,message_user]
    response_format={
        "type":"json_object"
    }
    response=client.chat.completions.create(model=model,messages=messages,response_format=response_format)
    raw_output=response.choices[0].message.content
    data=json.loads(raw_output)
    resume=Resume(**data)
    return resume
def read_pdf(file_path:Path):
    reader=PdfReader(file_path)
    text=""
    for page in reader.pages:
        page_text=page.extract_text()
        if page_text:
            text += page_text + "\n"
    return text

resume_text=read_pdf(Path("maryam_arif_AI_engineer_resume.pdf"))
resume=parse_resume(resume_text)
resume_data=resume.model_dump_json(indent=2)
with open("candidate_profile.json","w",encoding="utf-8") as f:
    f.write(resume_data)