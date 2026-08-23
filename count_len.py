import sys
text = sys.stdin.read().strip()
n = len(text.encode('utf-16-le')) // 2
print("UTF-16 length:", n)
print("Chars:", len(text))
