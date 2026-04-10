import { config } from "dotenv";
config({ path: "/data/.openclaw/workspace/.env" });
import fetch from "node-fetch";
import fs from "fs";

async function generate() {
    const text = "Yo, Cody. Testing, testing. This is the real Eleven Labs engine now, running that Eric Voice ID you just grabbed. Let me know how this one sounds. I dialed in the stability to give it that natural, conversational flow. We are locked and loaded for the timeline, fam.";
    const voiceId = process.env.ELEVENLABS_VOICE_ID;
    
    console.log("Generating audio for voice:", voiceId);
    
    const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
        method: "POST",
        headers: {
            "Accept": "audio/mpeg",
            "Content-Type": "application/json",
            "xi-api-key": process.env.ELEVENLABS_API_KEY!
        },
        body: JSON.stringify({
            text,
            model_id: "eleven_turbo_v2_5",
            voice_settings: {
                stability: 0.5,
                similarity_boost: 0.8
            }
        })
    });
    
    if (!response.ok) {
        console.error("Error from ElevenLabs:", await response.text());
        process.exit(1);
    }
    
    const buffer = await response.buffer();
    fs.writeFileSync("/tmp/devio-voice.mp3", buffer);
    console.log("Saved to /tmp/devio-voice.mp3");
}

generate();
