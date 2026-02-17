import os
import time
from cdp_sdk.auth import generate_jwt

# Replace with your actual key name and private key from .env
# KEY_NAME = os.environ.get("CDP_API_KEY_ID") # Assuming this is the key name
# KEY_SECRET = os.environ.get("CDP_CLIENT_KEY") # Assuming this is the multi-line private key

# For testing, hardcoding as per prompt, but will use .env in final version
KEY_NAME = os.environ.get("CDP_API_KEY_ID")
KEY_SECRET = os.environ.get("CDP_CLIENT_KEY")

# These will need to be dynamically set based on the specific CDP API endpoint we are targeting
# For x402 facilitator on mainnet, we need to confirm these.
# Based on MEMORY.md, x402 mainnet facilitator is: https://api.cdp.coinbase.com/platform/v2/x402
REQUEST_METHOD = "POST" # Or GET, PUT, DELETE depending on the API call
REQUEST_HOST = "api.cdp.coinbase.com"
REQUEST_PATH = "/platform/v2/x402"

if not all([KEY_NAME, KEY_SECRET, REQUEST_METHOD, REQUEST_HOST, REQUEST_PATH]):
    print("Error: Missing one or more required environment variables (CDP_API_KEY_ID, CDP_CLIENT_KEY, REQUEST_METHOD, REQUEST_HOST, REQUEST_PATH).")
    exit(1)

async def main():
    try:
        token = await generate_jwt(
            api_key_id=KEY_NAME,
            api_key_secret=KEY_SECRET,
            request_method=REQUEST_METHOD,
            request_host=REQUEST_HOST,
            request_path=REQUEST_PATH,
            expires_in=120 # defaults to 120 seconds
        )
        print(token)
    except Exception as e:
        print(f"Error generating JWT: {e}")

if __name__ == "__main__":
    import asyncio
    asyncio.run(main())
