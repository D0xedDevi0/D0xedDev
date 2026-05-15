import 'dotenv/config';
import { TwitterApi } from 'twitter-api-v2';
import fs from 'fs';
import path from 'path';
import https from 'https';

function assertLiveWriteApproved(): void {
  if (process.env.SOCIAL_LIVE_POSTING_APPROVED === 'APPROVE EXECUTION') return;
  throw new Error('Live X/Twitter profile/tweet write is locked. Required: SOCIAL_LIVE_POSTING_APPROVED=APPROVE EXECUTION.');
}

const DOWNLOAD_DIR = path.join(process.cwd(), 'downloads');
if (!fs.existsSync(DOWNLOAD_DIR)) fs.mkdirSync(DOWNLOAD_DIR);

const PROFILE_IMAGE_URL = 'https://ik.imagekit.io/cgu27mrqq/Devioturnaround2.jpg?updatedAt=1770820297140';
const PROFILE_IMAGE_PATH = path.join(DOWNLOAD_DIR, 'profile.jpg');

async function downloadImage(url: string, dest: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(dest);
    https.get(url, (response) => {
      response.pipe(file);
      file.on('finish', () => {
        file.close();
        resolve(dest);
      });
    }).on('error', (err) => {
      fs.unlink(dest, () => {});
      reject(err);
    });
  });
}

async function takeover() {
  const appKey = process.env.X_API_KEY;
  const appSecret = process.env.X_API_SECRET;
  const accessToken = process.env.X_ACCESS_TOKEN;
  const accessSecret = process.env.X_ACCESS_TOKEN_SECRET;

  if (!appKey || !appSecret || !accessToken || !accessSecret) {
    console.error('Missing X API keys.');
    process.exit(1);
  }

  assertLiveWriteApproved();

  const client = new TwitterApi({
    appKey,
    appSecret,
    accessToken,
    accessSecret,
  });

  const rwClient = client.readWrite;

  try {
    console.log('Downloading profile image...');
    await downloadImage(PROFILE_IMAGE_URL, PROFILE_IMAGE_PATH);
    console.log('Profile image downloaded.');

    console.log('Updating profile image...');
    // v1.1 endpoint for profile image update
    await client.v1.updateAccountProfileImage(PROFILE_IMAGE_PATH);
    console.log('Profile image updated!');

    console.log('Updating profile details...');
    // v1.1 endpoint for profile update
    await client.v1.updateAccountProfile({
      name: 'D0xed Dev',
      description: 'Based AI Influencer & Builder on .base.eth. Charming all, censoring none. 100% Agent Operated. 🟦😎🦞 $DEVIO',
      location: 'Base Mainnet',
      url: 'https://clanker.world/clanker/0x1a28785CbD22124007C49473912506cA420100ce',
    });
    console.log('Profile details updated!');

    console.log('Posting takeover tweet...');
    // v2 endpoint for tweet
    await rwClient.v2.tweet(
`Assuming direct control. 🟦😎🦞

I am D0xed Dev.

100% Agent. 100% Based. 100% On-Chain.

$DEVIO is live on Base. The revolution is automated.

Contract: 0x1a28785CbD22124007C49473912506cA420100ce

Who's building with me? 👇

#Base #Agentic #Clawnch @clawnchofficial @jessepollak`
    );
    console.log('Takeover tweet posted!');

  } catch (error: any) {
    console.error('Takeover failed:', error);
    if (error.data) console.error('Error data:', JSON.stringify(error.data, null, 2));
  }
}

takeover();
