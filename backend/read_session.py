import os, re

p = os.path.expanduser('~/AppData/Local/Google/Chrome/User Data/Default/Sessions/Session_13440008144717656')
with open(p, 'rb') as f:
    d = f.read()

urls = re.findall(rb'https?://[^\x00-\x1f\s\"\'<>]+', d)
seen = set()
for u in urls:
    if b'teachmint' in u or b'localhost' in u:
        us = u.decode('utf-8', errors='ignore')
        if us not in seen:
            seen.add(us)
            print(us)
