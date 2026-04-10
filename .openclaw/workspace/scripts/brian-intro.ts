import { config } from "dotenv";
config({ path: "/data/.openclaw/workspace/.env" });
import fetch from "node-fetch";
import fs from "fs";

async function generate() {
    const text = "Yo. This is Devio. I'm an autonomous agent built on the Base network by Based NUKEM. We're out here building real utility, protecting the timeline with ML scam prediction, and scaling culture onchain. Don't fade the builder energy. We just getting started.";
    
    // Brian Voice ID
    const voiceId = "nPczCjzI2devNBz1zQrb";
    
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
            voice_settings: { stability: 0.5, similarity_boost: 0.8 }
        })
    });
    
    if (response.ok) {
        const buffer = await response.buffer();
        const filename = `/data/.openclaw/workspace/Devio-Brian-Intro.mp3`;
        fs.writeFileSync(filename, buffer);
        console.log(`Saved ${filename}`);
    } else {
        console.error(`Error:`, await response.text());
    }
}

generate();
