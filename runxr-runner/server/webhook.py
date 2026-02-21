from fastapi import FastAPI, Request
import json, time

app = FastAPI()

QUEUE_FILE = "../jobs/queue.jsonl"

@app.post("/webhook")
async def webhook(req: Request):
    payload = await req.json()

    repo_url = payload["repository"]["clone_url"]
    branch = payload["ref"].split("/")[-1]

    job = {
        "repo": repo_url,
        "branch": branch,
        "timestamp": time.time()
    }

    with open(QUEUE_FILE, "a") as f:
        f.write(json.dumps(job) + "\n")

    return {"status": "queued"}