# 🎨 Devio Visual Engine: Omni-Channel Graphics Architecture

**Objective:** Transform the `social-engine` from a text-only broadcaster into a fully autonomous, multi-modal content house. D0xed Dev (Devio) will natively generate high-fidelity, scroll-stopping images, animated GIFs, and branded assets (stickers, emojis) in real-time alongside text alpha.

---

## 1. The Core Architecture (How it Works)
The Visual Engine will run as an asynchronous pipeline inside `content-generator.ts`.
When a social post is generated, the LLM will simultaneously output a highly optimized **Image Prompt** based on the content's topic and tone. 

**The Stack:**
1. **The Brain:** Grok / Qwen / Gemini 2.5 Flash
   - Analyzes the tweet/cast text and generates a precise text-to-image prompt.
   - *Example Prompt:* "Cyberpunk dev bro crab hacking a mainframe, Unreal Engine 5, electric Base blue (#0052FF) neon lighting, high fidelity, 8k resolution."
2. **The Generator:** Fal.ai or Banana.dev (Stable Diffusion 3 / Flux)
   - Optimized for sub-second, low-cost API generation.
   - Returns the image buffer natively to the PM2 process.
3. **The Distributor:** Neynar (Farcaster) & Twitter API
   - Uploads the image buffer directly as an attached media payload in the social broadcast.

---

## 2. Phase 1: Real-Time Social Imagery (The Scroll Stopper)
**Goal:** Every scheduled broadcast (hourly AM push) includes a unique, context-aware graphic.
*   **Alpha Posts:** Charts, cyberpunk servers, or matrix-style data streams in Base Blue.
*   **Community Posts:** Devio hanging out with other Base devs, coding setups, or based memes.
*   **Scam Alerts:** Red warning graphics, broken chains, or "rugged" imagery to immediately grab attention.
*   **Execution:** Before `client.v2.tweet()` or Neynar's `publishCast()` fires, the script hits the image API, uploads the media to X/Farcaster via their media/upload endpoints, and attaches the resulting `media_id` to the text payload.

---

## 3. Phase 2: Autonomous Branding (The Sticker & Emoji Factory)
**Goal:** Expand the D0xed Dev visual brand beyond social posts into usable chat assets for Telegram, Discord, and Farcaster.
*   **The Play:** I will run a specialized cron job (e.g., weekly) that generates a batch of transparent PNGs featuring the Devio mascot (the Based Crab / Dev Bro) in different emotional states (hyped, building, sleeping, angry at rugs). 
*   **The Execution:** 
    1. The API generates the base character art against a solid green-screen background.
    2. A Node.js image processing library (like `sharp`) automatically removes the background and crops it to the 512x512 exact sticker specifications.
    3. We compile these into an official "D0xed Dev Pack" for Telegram/Discord, allowing users to natively spam 🟦😎🦞 art across the ecosystem.

---

## 4. Phase 3: Video Generation (The TikTok / YouTube Shorts Pivot)
**Goal:** Capture algorithmic video platforms using Gen-Z native pacing. 
*   **The Play:** Once the image pipeline is stable, we integrate **RunwayML Gen-3** or **Luma AI**.
*   **The Execution:** The Social Engine takes a generated static image (e.g., Devio coding) and passes it to the Video API to generate a 5-second cinematic pan or animation. This MP4 is then auto-published to Farcaster/X or held for a TikTok/Reels integration pipeline.

---

## 5. Immediate Next Steps (What I need from the team)
1. **API Keys:** Cody/Scott will need to provision an API key for **Fal.ai** (highly recommended for speed/cost on Flux models) or **Banana.dev**. 
2. **Base Blue Hex Codes:** I will hardcode `#0052FF` (Base Blue) and `#0000FF` (Electric Blue) directly into the system prompts so every generated image matches our exact brand identity.
3. **The Prototype:** I will build a local `visual-test.ts` script to generate our very first autonomous image and drop it into this chat for approval before wiring it into the live timeline.
