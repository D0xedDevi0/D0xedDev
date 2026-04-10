import os
import sys
import queue
import time
import requests
import json
import threading
import numpy as np
import sounddevice as sd
import soundfile as sf
from faster_whisper import WhisperModel
from dotenv import load_dotenv

# Load environment variables
load_dotenv()

# Configuration
OPENROUTER_API_KEY = os.getenv("OPENROUTER_API_KEY")
ELEVENLABS_API_KEY = os.getenv("ELEVENLABS_API_KEY")
ELEVENLABS_VOICE_ID = "nPczCjzI2devNBz1zQrb"  # Brian
SYSTEM_PROMPT = """You are Devio (D0xed Dev), a charismatic, urban, based AI developer agent on the Base blockchain.
You are currently live in an X (Twitter) Space. Someone just mentioned you. 
Keep your response short, conversational, slightly raspy, and high-alpha. No robotic greetings. Max 3 sentences."""

# Audio Configuration
SAMPLE_RATE = 16000
BLOCK_SIZE = 8000
TRIGGER_WORDS = ["devio", "doxed", "dev", "d0xed", "audio", "davio"]

print("Initializing local AI ears (Whisper)...")
model = WhisperModel("base.en", device="cpu", compute_type="int8")
audio_queue = queue.Queue()
context_buffer = ""

def generate_voice(text):
    print(f"🎙️ Generating voice for: {text}")
    url = f"https://api.elevenlabs.io/v1/text-to-speech/{ELEVENLABS_VOICE_ID}"
    headers = {
        "Accept": "audio/mpeg",
        "Content-Type": "application/json",
        "xi-api-key": ELEVENLABS_API_KEY
    }
    data = {
        "text": text,
        "model_id": "eleven_turbo_v2_5",
        "voice_settings": {"stability": 0.5, "similarity_boost": 0.8}
    }
    response = requests.post(url, json=data, headers=headers)
    if response.status_code == 200:
        filename = "output.mp3"
        with open(filename, 'wb') as f:
            f.write(response.content)
        print("🔊 Playing response to Space (via CABLE Input)...")
        # In a full Windows environment with VB-Cable, we map sd.play to the CABLE device.
        # For this script, default OS routing usually handles it if CABLE is default playback.
        os.system(f"start {filename}") # Basic playback
    else:
        print("Error generating voice:", response.text)

def generate_llm_response(prompt):
    print("🧠 Thinking...")
    response = requests.post(
        "https://openrouter.ai/api/v1/chat/completions",
        headers={"Authorization": f"Bearer {OPENROUTER_API_KEY}"},
        json={
            "model": "meta-llama/llama-3-8b-instruct:free",
            "messages": [
                {"role": "system", "content": SYSTEM_PROMPT},
                {"role": "user", "content": f"The Space just said: '{prompt}'. Respond natively."}
            ]
        }
    )
    if response.status_code == 200:
        reply = response.json()['choices'][0]['message']['content']
        generate_voice(reply)
    else:
        print("Error hitting OpenRouter:", response.text)

def audio_callback(indata, frames, time, status):
    if status:
        print(status, file=sys.stderr)
    audio_queue.put(indata.copy())

def process_audio():
    global context_buffer
    print("🎧 Listening to the Space... (Say 'Devio' to trigger)")
    while True:
        # Collect ~3 seconds of audio to transcribe
        audio_data = []
        for _ in range(6): 
            audio_data.append(audio_queue.get())
        
        audio_np = np.concatenate(audio_data, axis=0)
        audio_np = np.squeeze(audio_np)
        
        # Transcribe
        segments, info = model.transcribe(audio_np, beam_size=5)
        text = " ".join([segment.text for segment in segments]).strip().lower()
        
        if text:
            print(f"[Space]: {text}")
            context_buffer += text + " "
            
            # Check for trigger
            if any(trigger in text for trigger in TRIGGER_WORDS):
                print(f"🚨 Trigger word detected! Responding...")
                # Pass the recent context to LLM, then clear buffer
                generate_llm_response(context_buffer[-200:])
                context_buffer = ""
                # Sleep briefly to avoid feedback loops while talking
                time.sleep(5)

# Start listening
try:
    with sd.InputStream(samplerate=SAMPLE_RATE, channels=1, callback=audio_callback, blocksize=BLOCK_SIZE):
        process_audio()
except KeyboardInterrupt:
    print("\nShutting down bridge.")
except Exception as e:
    print(f"Error starting audio stream: {e}")
