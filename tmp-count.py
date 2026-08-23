#!/usr/bin/env python3
import sys
text = sys.argv[1]
units = len(text.encode('utf-16-le')) // 2
print("chars(codepoints):", len(text))
print("utf16 units:", units)
