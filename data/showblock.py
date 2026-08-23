import re
logs = open('/opt/data/D0XEDDEV/data/avs_logs.json').read()
# Show full structure of first trade block
blocks = logs.strip().split('- address:')
b = [x for x in blocks if 'df4eefe4' in x][0]
print(b[:3000])
