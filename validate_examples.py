import json, os, sys, subprocess, tempfile

# Ensure jsonschema available via uv
schema_dir = "schema"
store = {}
for f in os.listdir(schema_dir):
    if f.endswith(".json"):
        s = json.load(open(os.path.join(schema_dir, f)))
        if "$id" in s:
            store[s["$id"]] = s
record = json.load(open("schema/evidence-record.json"))

from jsonschema import validate, RefResolver
res = RefResolver(base_uri=record.get("$id", ""), referrer=record, store=store)
errors = []
for f in sorted(os.listdir("examples")):
    if not f.endswith(".json"):
        continue
    inst = json.load(open(os.path.join("examples", f)))
    try:
        validate(instance=inst, schema=record, resolver=res)
        print("  OK  ", f)
    except Exception as e:
        errors.append((f, str(e)))
        print("  FAIL", f, e)
print("ALL VALID" if not errors else f"{len(errors)} errors")
