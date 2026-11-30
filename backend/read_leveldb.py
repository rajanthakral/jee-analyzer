import os, re, json

ldb_dir = os.path.expanduser('~/AppData/Local/Google/Chrome/User Data/Default/Local Storage/leveldb')
for fname in os.listdir(ldb_dir):
    if fname.endswith(('.ldb', '.log')):
        path = os.path.join(ldb_dir, fname)
        try:
            with open(path, 'rb') as fp:
                data = fp.read()
            if b'testAttempt' in data or b'6b05aedec1b05d004eeeb66e' in data or b'DTS - 07' in data:
                print(f"=== Found in {fname} ===")
                # Find all occurrences of testAttempt or DTS - 07
                idx = 0
                while True:
                    idx = data.find(b'testAttempt', idx)
                    if idx == -1:
                        break
                    start = max(0, idx - 50)
                    end = min(len(data), idx + 10000)
                    chunk = data[start:end]
                    # Try to find JSON structure
                    j_start = chunk.find(b'{"state"')
                    if j_start != -1:
                        # find matching braces or parse
                        sub = chunk[j_start:]
                        # let's try finding the end of JSON
                        depth = 0
                        json_end = -1
                        for i, b in enumerate(sub):
                            if b == ord('{'):
                                depth += 1
                            elif b == ord('}'):
                                depth -= 1
                                if depth == 0:
                                    json_end = i + 1
                                    break
                        if json_end != -1:
                            try:
                                j_obj = json.loads(sub[:json_end].decode('utf-8', errors='ignore'))
                                print("Extracted JSON keys:", list(j_obj.keys()))
                                print("Keys in state:", list(j_obj.get('state', {}).keys()))
                                with open(f"C:/Users/Admin/.gemini/antigravity/scratch/jee-tracker/backend/extracted_{fname}.json", 'w', encoding='utf-8') as out:
                                    json.dump(j_obj, out, indent=2)
                                print(f"Saved extracted JSON from {fname}")
                            except Exception as ex:
                                print("JSON decode err:", ex)
                    idx += 10
        except Exception as e:
            pass
