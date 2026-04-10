import { config } from "dotenv";
config({ path: "/data/.openclaw/workspace/.env" });
import fetch from "node-fetch";
import fs from "fs";

async function generate(voiceId: string, name: string) {
    const text = "Yo Cody. This is the " + name + " profile. Testing the flow to see if this is the deeper, urban vibe we need for the timeline.";
    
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
        const filename = `/tmp/voice-${name}.mp3`;
        fs.writeFileSync(filename, buffer);
        console.log(`Saved ${filename}`);
        return filename;
    } else {
        console.error(`Error for ${name}:`, await response.text());
        return null;
    }
}

async function run() {
    // Roger - Laid-Back, Casual, Resonant
    await generate("CwhRBWXzGAHq8TQ4Fs17", "roger");
    // Brian - Deep, Resonant and Comforting
    await generate("nPczCjzI2devNBz1zQrb", "brian");
    // Adam - Dominant, Firm
    await generate("pNInz6obpgDQGcFmaJgB", "adam");
}

run();
