import os

# Starlette's test client sends "Host: testserver". Only tests accept that name.
os.environ["ALLOWED_HOSTS"] = "127.0.0.1,localhost,testserver"
