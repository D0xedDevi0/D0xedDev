import json
cands = {
"p2a": """\U0001F7E6 THE TICKER WALL IS COMING DOWN

The Base lead put out an open call today: tokenizing non-US equities or stocks, he wants to help you do it on @base.

A 100M day of tokenized stock volume came 26 days after launch. Now it goes global.

@jessepollak @base NFA DYOR""",
"p2b": """\U0001F7E6 THE TICKER WALL IS COMING DOWN

The Base lead put out an open call today: tokenizing non-US equities or stocks, he wants to help you do it on @base.

A 100M day in tokenized stock volume came 26 days after launch. Global is next.

Equities are going onchain. All of them.

@jessepollak @base NFA DYOR""",
}
for n, t in cands.items():
    print(n, len(t.encode('utf-16-le')) // 2, "apostrophe:", "'" in t)
    print(t)
    print("=" * 40)
