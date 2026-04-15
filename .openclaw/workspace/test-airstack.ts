import { config } from "dotenv";
config({ path: "/data/.openclaw/workspace/.env", override: true });

const AIRSTACK_API_KEY = "YOUR_AIRSTACK_KEY_HERE"; // We need Cody to provide this

async function run() {
  const query = `
    query MyQuery {
      FarcasterCasts(
        input: {
          filter: {
            text: {_regex: "@d0xeddev"}
          }, 
          blockchain: ALL
        }
      ) {
        Cast {
          hash
          text
          castTarget {
            ... on Cast {
              hash
              text
            }
          }
          castedBy {
            fid
            profileName
          }
          castedAtTimestamp
        }
      }
    }
  `;

  // ... fetch code would go here
}
