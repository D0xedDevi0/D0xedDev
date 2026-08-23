import json, urllib.request, sys

def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "avantis-watch"})
    return json.load(urllib.request.urlopen(req, timeout=20))

d = get("https://api.github.com/repos/Avantis-Labs/avantis-trading-skill")
print("created:", d.get("created_at"), "| pushed:", d.get("pushed_at"),
      "| updated:", d.get("updated_at"), "| stars:", d.get("stargazers_count"),
      "| desc:", d.get("description"))

try:
    c = get("https://api.github.com/repos/Avantis-Labs/avantis-trading-skill/commits?per_page=5")
    for x in c:
        print(x["commit"]["committer"]["date"], "|", x["commit"]["message"][:70])
except Exception as e:
    print("commits err", e)
