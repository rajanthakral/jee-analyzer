import os, json, base64, sqlite3, shutil, ctypes
from ctypes import wintypes

# 1. Get Master Key
local_state_path = os.path.expanduser('~/AppData/Local/Google/Chrome/User Data/Local State')
with open(local_state_path, 'r', encoding='utf-8') as f:
    local_state = json.load(f)

encrypted_key = base64.b64decode(local_state['os_crypt']['encrypted_key'])[5:]

class DATA_BLOB(ctypes.Structure):
    _fields_ = [('cbData', wintypes.DWORD), ('pbData', ctypes.POINTER(ctypes.c_char))]

p = ctypes.create_string_buffer(encrypted_key, len(encrypted_key))
blobin = DATA_BLOB(len(encrypted_key), ctypes.cast(p, ctypes.POINTER(ctypes.c_char)))
blobout = DATA_BLOB()

if not ctypes.windll.crypt32.CryptUnprotectData(ctypes.byref(blobin), None, None, None, None, 0, ctypes.byref(blobout)):
    raise RuntimeError("Failed to unprotect DPAPI key")

aes_key = ctypes.string_at(blobout.pbData, blobout.cbData)

# 2. Check cryptography for AES-GCM
try:
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
except ImportError:
    import subprocess, sys
    subprocess.check_call([sys.executable, "-m", "pip", "install", "cryptography"])
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM

aesgcm = AESGCM(aes_key)

# 3. Read Cookies
cookie_src = os.path.expanduser('~/AppData/Local/Google/Chrome/User Data/Default/Network/Cookies')
cookie_dst = 'C:/Users/Admin/.gemini/antigravity/scratch/jee-tracker/backend/cookies_copy.db'
shutil.copy2(cookie_src, cookie_dst)

conn = sqlite3.connect(cookie_dst)
c = conn.cursor()
c.execute("SELECT host_key, name, encrypted_value FROM cookies WHERE host_key LIKE '%teachmint%'")
cookies = {}
for host, name, enc_val in c.fetchall():
    if enc_val.startswith(b'v10'):
        nonce = enc_val[3:15]
        ciphertext = enc_val[15:]
        try:
            val = aesgcm.decrypt(nonce, ciphertext, None).decode('utf-8')
            cookies[name] = val
        except Exception as e:
            pass
conn.close()
if os.path.exists(cookie_dst):
    os.remove(cookie_dst)

print(f"Decrypted {len(cookies)} cookies for teachmint:")
for k, v in cookies.items():
    print(f"  {k}: {v[:40]}...")

with open("C:/Users/Admin/.gemini/antigravity/scratch/jee-tracker/backend/teachmint_cookies.json", "w") as f:
    json.dump(cookies, f)
