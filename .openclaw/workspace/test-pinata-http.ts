import { config } from "dotenv";
config({ path: "/data/.openclaw/workspace/.env", override: true });

async function run() {
  try {
    const res = await fetch(`https://hub.pinata.cloud/v1/info`, {
      headers: { accept: 'application/json', Authorization: `Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VySW5mb3JtYXRpb24iOnsiaWQiOiJkMDVjNTgxMC1hNThjLTRiMjAtODE4NC0xMTYzMmJjYjVlNjIiLCJlbWFpbCI6ImJhc2VkbnVrZW1AZ21haWwuY29tIiwiZW1haWxfdmVyaWZpZWQiOnRydWUsInBpbl9wb2xpY3kiOnsicmVnaW9ucyI6W3siZGVzaXJlZFJlcGxpY2F0aW9uQ291bnQiOjEsImlkIjoiRlJBMSJ9LHsiZGVzaXJlZFJlcGxpY2F0aW9uQ291bnQiOjEsImlkIjoiTllDMSJ9XSwidmVyc2lvbiI6MX0sIm1mYV9lbmFibGVkIjpmYWxzZSwic3RhdHVzIjoiQUNUSVZFIn0sImF1dGhlbnRpY2F0aW9uVHlwZSI6InNjb3BlZEtleSIsInNjb3BlZEtleUtleSI6ImQ4YWZmMDEzZWFiOGZmYWZlZTEwIiwic2NvcGVkS2V5U2VjcmV0IjoiNGZjMGRlNjdkYmQyYWFlYzI3YjljODllN2JkMWNjOWNmODYwZWM2MjMwZGY4ZDMwYmRjMWQ2OTc2OGUyNzYwNCIsImV4cCI6MTgwNjkzMDIyNn0.6n_N1frrqYNG41tQg009DQT4QqBlA71tH6p9prVDcno` }
    });
    console.log(res.status);
    console.log(await res.text());
  } catch(e) {
    console.error(e);
  }
}
run();
