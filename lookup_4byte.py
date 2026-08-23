#!/usr/bin/env python3
import subprocess, json

hashes = [
    "0x9d20fe25d5b18ddf053eb042d606b6f438ec532c9978753d5284b6128063a1bd",
    "0x6a750d0aaea2df37b3b72b79412df54b9e55109ccfaedf5dcecc2af9993a61de",
    "0x01c13b316ce9327f58f220b36e368c197eda79df0102d7f4363f1e7fe29323e8",
    "0xd0ac65cbccd4e7062356a9be37735153d991bdc4de08f024a8fffc0600f70488",
]
import urllib.request
for h in hashes:
    try:
        url = f"https://www.4byte.directory/api/v1/event-signatures/?hex_signature={h}"
        with urllib.request.urlopen(url, timeout=10) as resp:
            data = json.loads(resp.read())
        results = data.get("results", [])
        text = results[0]["text_signature"] if results else "unknown"
        print(f"{h[:18]}... -> {text}")
    except Exception as e:
        print(f"{h[:18]}... -> ERROR: {e}")