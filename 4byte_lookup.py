import json, urllib.request, sys

hashes = [
 "0xdf4eefe414d2dc9d6c031eb82661052d92b0a4f41e6b8a291d45045a000b90a3",
 "0xd15a2994a2be5b325d8cf542ec472b0d5ad99afd2a4ad83fccf716de4e4c2816",
 "0xd0ac65cbccd4e7062356a9be37735153d991bdc4de08f024a8fffc0600f70488",
 "0x0e81eb0b9b7fc647560aa37f95212e9a576ae39d2ddc79246186b81dbf67f382",
 "0xba01428df926e7985ce9ea864854311888230af3154a3b78b30b8c91cc32932b",
 "0x8bf058997b307e03a787dbfaa1bb3bd64dac2642c0808c8f8d3472546b42491d",
 "0xe8514dd4be968431135580c26314ec35afafc8178268603f99625584960d9c16",
 "0x0386905d526b7c2545651918b2661db0ec68fc26bea0915e882f88484d1aff65",
 "0xca8dd8eee3a23e5897937aab3e6b92e8484502e4edcd4e4c24571a30c4a15b4a",
 "0xfceae5737285d210331d50733da382265b49ad668161ab59ce3377bceb226194",
 "0xc0d21419ea09a9aa590cd216d4ed976b34616f5af180583d0db470fc5db1f87f",
]
for h in hashes:
    url = f"https://www.4byte.directory/api/v1/event-signatures/?hex_signature={h}"
    try:
        with urllib.request.urlopen(url, timeout=20) as r:
            d = json.load(r)
        res = d.get('results', [])
        sig = res[0]['text_signature'] if res else 'UNKNOWN'
    except Exception as e:
        sig = f'ERR {e}'
    print(h, '->', sig)
