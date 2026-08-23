#!/usr/bin/env python3
import sys
t = sys.stdin.read()
print(len(t.encode('utf-16-le'))//2)
