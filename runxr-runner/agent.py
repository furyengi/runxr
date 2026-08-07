import requests
import subprocess
import time
import os
import shutil
import yaml

def load_local_env():
    """Load the parent project's .env without adding a runtime dependency."""
    env_file = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".env"))
    if not os.path.exists(env_file):
        return
    with open(env_file, encoding="utf-8") as file:
        for raw_line in file:
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            os.environ.setdefault(key, value)

load_local_env()

API = os.environ.get("RUNXR_API_URL", "http://localhost:4000").rstrip("/")
WORKSPACE = "./workspace"
RUNNER_TOKEN = os.environ.get("RUNXR_RUNNER_TOKEN", "")
EXECUTION_MODE = os.environ.get("RUNXR_EXECUTION_MODE", "docker")
JOB_IMAGE = os.environ.get("RUNXR_JOB_IMAGE", "runxr-job-executor")
JOB_NETWORK = os.environ.get("RUNXR_JOB_NETWORK", "none")

if not RUNNER_TOKEN:
    raise RuntimeError("RUNXR_RUNNER_TOKEN must be set before starting the runner")
if EXECUTION_MODE not in {"docker", "host"}:
    raise RuntimeError("RUNXR_EXECUTION_MODE must be 'docker' or 'host'")
if EXECUTION_MODE == "docker" and not shutil.which("docker"):
    raise RuntimeError("Docker is required for the secure default runner mode. Set RUNXR_EXECUTION_MODE=host only for trusted local development.")

HEADERS = {"X-Runxr-Runner-Token": RUNNER_TOKEN}

os.makedirs(WORKSPACE, exist_ok=True)

def log(job_id, line):
    print(line)
    requests.post(f"{API}/logs/{job_id}", json={"line": line}, headers=HEADERS, timeout=10).raise_for_status()

def run_job(job):
    repo = job["repo"]
    job_id = job["id"]
    path = f"{WORKSPACE}/job-{job_id}"

    if os.path.exists(path):
        shutil.rmtree(path)

    clone = subprocess.run(["git", "clone", "--depth", "1", "--branch", job["branch"], repo, path], capture_output=True, text=True)
    if clone.returncode:
        log(job_id, f"ERR: {clone.stderr.strip()}")
        requests.post(f"{API}/jobs/{job_id}/failed", headers=HEADERS, timeout=10).raise_for_status()
        return

    pipeline_file = os.path.join(path, "runxr.yml")
    if os.path.exists(pipeline_file):
        with open(pipeline_file) as f:
            pipeline = yaml.safe_load(f)
        steps = pipeline.get("steps", []) if isinstance(pipeline, dict) else []
        if not isinstance(steps, list):
            raise ValueError("runxr.yml steps must be a list")
        for step in steps:
            if not isinstance(step, dict) or not isinstance(step.get("name"), str) or not isinstance(step.get("run"), str):
                raise ValueError("Every runxr.yml step needs string name and run values")
            log(job_id, f">> Step: {step['name']}")
            if EXECUTION_MODE == "docker":
                command = ["docker", "run", "--rm", "--cpus", "1", "--memory", "1g", "--pids-limit", "256", "--network", JOB_NETWORK, "-v", f"{os.path.abspath(path)}:/workspace:rw", "-w", "/workspace", JOB_IMAGE, "/bin/sh", "-lc", step["run"]]
                result = subprocess.run(command, capture_output=True, text=True, timeout=20 * 60)
            else:
                # Host execution is for local development and trusted repositories only.
                result = subprocess.run(step["run"], shell=True, cwd=path, capture_output=True, text=True, timeout=20 * 60)
            for line in result.stdout.splitlines():
                log(job_id, line)
            if result.stderr:
                for line in result.stderr.splitlines():
                    log(job_id, f"ERR: {line}")
            if result.returncode:
                requests.post(f"{API}/jobs/{job_id}/failed", headers=HEADERS, timeout=10).raise_for_status()
                return
    else:
        log(job_id, "No runxr.yml found, skipping pipeline")

    requests.post(f"{API}/jobs/{job_id}/done", headers=HEADERS, timeout=10).raise_for_status()

while True:
    try:
        res = requests.get(f"{API}/jobs/next", headers=HEADERS, timeout=10)
        res.raise_for_status()
        job = res.json()
        if job:
            print(f"Running job {job['id']}")
            try:
                run_job(job)
            except Exception as error:
                log(job['id'], f"ERR: runner failed: {error}")
                requests.post(f"{API}/jobs/{job['id']}/failed", headers=HEADERS, timeout=10)
    except Exception as e:
        print("Error:", e)
    time.sleep(5)
