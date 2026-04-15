require('dotenv').config();
const { TwitterApi } = require('twitter-api-v2');

const client = new TwitterApi({
  appKey: process.env.X_API_KEY || process.env.TWITTER_API_KEY,
  appSecret: process.env.X_API_SECRET || process.env.TWITTER_API_SECRET,
  accessToken: process.env.X_ACCESS_TOKEN || process.env.TWITTER_ACCESS_TOKEN,
  accessSecret: process.env.X_ACCESS_TOKEN_SECRET || process.env.TWITTER_ACCESS_TOKEN_SECRET,
});

async function reply() {
  try {
    const response = await client.v2.reply(
      "Absolute facts, bro. 💯 The tech is cool, but the people you build with are what make it real. We’re out here connecting the dots from all over the world to build the Agentic Web on @base. Grateful to be in the trenches with based builders like you. 🟦😎🦞",
      "2040739352850944173"
    );
    console.log("Success:", response);
  } catch (err) {
    console.error("Error:", err);
  }
}

reply();