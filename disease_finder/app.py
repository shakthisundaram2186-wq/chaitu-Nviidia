from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, StreamingResponse
from pydantic import BaseModel
from openai import OpenAI
import json
import io
from gtts import gTTS

app = FastAPI(title="Multilingual Disease Finder")

# Serve static files
app.mount("/static", StaticFiles(directory="static"), name="static")

class SymptomRequest(BaseModel):
    symptoms: str
    language: str

class TTSRequest(BaseModel):
    text: str
    language: str

# NVIDIA NIM Configuration
NVIDIA_API_KEY = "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"

client = OpenAI(
  base_url = "https://integrate.api.nvidia.com/v1",
  api_key = NVIDIA_API_KEY
)

@app.get("/")
async def read_index():
    return FileResponse("static/index.html")

@app.post("/predict")
async def predict_disease(req: SymptomRequest):
    if not req.symptoms:
        raise HTTPException(status_code=400, detail="Symptoms cannot be empty.")
        
    prompt = f"""
You are a highly skilled, multilingual medical AI assistant.
A user has provided a list of symptoms. Your task is to:
1. Analyze the symptoms carefully.
2. Determine the most likely potential diseases (limit to 1-3).
3. Provide a brief disclaimer that you are an AI and they should consult a doctor.
4. IMPORTANT: You MUST provide your entire response in the {req.language} language. Do not provide translation to english in the response. Keep it concise.

User symptoms: {req.symptoms}
"""
    try:
        def stream_generator():
            completion = client.chat.completions.create(
                model="meta/llama-3.1-70b-instruct",
                messages=[{"role":"user","content":prompt}],
                temperature=0.2,
                top_p=0.7,
                max_tokens=1024,
                stream=True
            )
            for chunk in completion:
                if chunk.choices[0].delta.content is not None:
                    yield chunk.choices[0].delta.content

        return StreamingResponse(stream_generator(), media_type="text/plain")
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.post("/tts")
async def generate_tts(req: TTSRequest):
    try:
        # Extract the short language code (e.g., 'ta-IN' -> 'ta')
        lang_code = req.language.split('-')[0] if '-' in req.language else req.language
        if lang_code.lower() == 'english':
            lang_code = 'en'
            
        tts = gTTS(text=req.text, lang=lang_code)
        fp = io.BytesIO()
        tts.write_to_fp(fp)
        fp.seek(0)
        return StreamingResponse(fp, media_type="audio/mpeg")
    except Exception as e:
        print(f"TTS ERROR: {e}")
        raise HTTPException(status_code=500, detail=str(e))

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8082)
