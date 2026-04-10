import { config } from "dotenv";
config({ path: "/data/.openclaw/workspace/.env" });
import fetch from "node-fetch";

async function getVoices() {
    try {
        const response = await fetch("https://api.elevenlabs.io/v1/voices", {
            headers: {
                "xi-api-key": process.env.ELEVENLABS_API_KEY!
            }
        });
        const data = await response.json();
        
        if (data.voices && data.voices.length > 0) {
             const eric = data.voices.find(v => v.name.toLowerCase().includes("eric"));
             if (eric) {
                 console.log("Found voice:", eric.name, "ID:", eric.voice_id);
             } else {
                 console.log("First available voice:", data.voices[0].name, "ID:", data.voices[0].voice_id);
             }
        } else {
             console.log("No voices found or error:", data);
        }
    } catch (e) {
        console.error("Error:", e);
    }
}

getVoices();
