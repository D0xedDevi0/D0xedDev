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
             console.log("Available voices in your account:");
             data.voices.forEach(v => {
                 console.log(`- ${v.name} (ID: ${v.voice_id}) [Labels: ${JSON.stringify(v.labels || {})}]`);
             });
        } else {
             console.log("No voices found or error:", data);
        }
    } catch (e) {
        console.error("Error:", e);
    }
}

getVoices();
