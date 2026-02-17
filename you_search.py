#!/usr/bin/env python3

import os
from youdotcom import You

YOU_API_KEY = os.environ.get("YOU_API_KEY", "ydc-sk-bb844a93b31336f9-1Sv7X4DGLTmFqj7al411pGSlq7ufACmg-bb3654ab")

if not YOU_API_KEY:
    print("Error: YOU_API_KEY environment variable or hardcoded key not found.")
    exit(1)

try:
    with You(YOU_API_KEY) as you:
        res = you.search.unified(
            query="latest Base blockchain news",
        )
        if res.results and res.results.web:
            for result in res.results.web:
                print(f"Title: {result.title}")
                print(f"URL: {result.url}")
                if result.snippets:
                    print(f"Snippet: {result.snippets[0]}\n")
                else:
                    print("No snippet available.\n")
        else:
            print("No web results found.")
except Exception as e:
    print(f"An error occurred: {e}")
