import requests
import subprocess
import time
import os
import shutil
import yaml

API = "http://localhost:4000"
WORKSPACE = "./workspace"

os.makedirs(WORKSPACE, exist_ok=True)

def log(job_id, line):
    print(line)
    requests.post(f"{API}/logs/{job_id}", json={"line": line})

def run_job(job):
    repo = job["repo"]
    job_id = job["id"]
    path = f"{WORKSPACE}/job-{job_id}"

    if os.path.exists(path):
        shutil.rmtree(path)

    subprocess.run(["git", "clone", repo, path])

    pipeline_file = os.path.join(path, "runxr.yml")
    if os.path.exists(pipeline_file):
        with open(pipeline_file) as f:
            pipeline = yaml.safe_load(f)
        for step in pipeline.get("steps", []):
            log(job_id, f">> Step: {step['name']}")
            result = subprocess.run(step["run"], shell=True, cwd=path, capture_output=True, text=True)
            for line in result.stdout.splitlines():
                log(job_id, line)
            if result.stderr:
                for line in result.stderr.splitlines():
                    log(job_id, f"ERR: {line}")
    else:
        log(job_id, "No runxr.yml found, skipping pipeline")

    requests.post(f"{API}/jobs/{job_id}/done")

while True:
    try:
        res = requests.get(f"{API}/jobs/next")
        job = res.json()
        if job:
            print(f"Running job {job['id']}")
            run_job(job)
    except Exception as e:
        print("Error:", e)
    time.sleep(5)
