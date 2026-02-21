import json
import time
import os
import subprocess
import yaml
import shutil
from git import Repo

# ---------------- PATHS ---------------- #

QUEUE_FILE = "../jobs/queue.jsonl"
REPO_DIR = "../repos"
LOG_DIR = "../logs"
ARTIFACT_DIR = "../artifacts"
GLOBAL_CONFIG = "../configs/pipeline.yml"


# ---------------- LOGGING ---------------- #

def log(msg, job_id="global"):
    os.makedirs(LOG_DIR, exist_ok=True)

    log_file = f"{LOG_DIR}/{job_id}.log"

    timestamp = time.strftime("[%Y-%m-%d %H:%M:%S]")
    full_msg = f"{timestamp} {msg}"

    print(full_msg)

    with open(log_file, "a") as f:
        f.write(full_msg + "\n")


# ---------------- STACK DETECTION ---------------- #

def detect_stack(repo_path):
    if os.path.exists(os.path.join(repo_path, "requirements.txt")):
        return "python"

    if os.path.exists(os.path.join(repo_path, "package.json")):
        return "node"

    return "unknown"


# ---------------- PIPELINE RESOLUTION ---------------- #

def get_pipeline_config(repo_path):
    # 1️⃣ Repo-specific pipeline
    local_config = os.path.join(repo_path, "pipeline.yml")
    if os.path.exists(local_config):
        return local_config

    # 2️⃣ Stack default pipeline
    stack = detect_stack(repo_path)
    stack_config = f"../stacks/{stack}.yml"
    if os.path.exists(stack_config):
        return stack_config

    # 3️⃣ Global fallback
    if os.path.exists(GLOBAL_CONFIG):
        return GLOBAL_CONFIG

    return None


# ---------------- STEP EXECUTION ---------------- #

def run_step(command, workdir, job_id):
    try:
        subprocess.run(
            command,
            shell=True,
            check=True,
            cwd=workdir,
            executable="/bin/bash"
        )
        return True

    except subprocess.CalledProcessError as e:
        log(f"Command failed: {e}", job_id)
        return False


# ---------------- PIPELINE EXECUTION ---------------- #

def execute_pipeline(repo_path, job_id):
    config_path = get_pipeline_config(repo_path)

    if not config_path:
        log("No pipeline config found", job_id)
        return False

    log(f"Using pipeline: {config_path}", job_id)

    with open(config_path) as f:
        pipeline = yaml.safe_load(f)

    for step in pipeline.get("steps", []):
        log(f"Running: {step['name']}", job_id)

        success = run_step(step["run"], repo_path, job_id)

        if not success:
            log(f"Step failed: {step['name']}", job_id)
            return False

    log("Pipeline completed successfully", job_id)
    return True


# ---------------- ARTIFACT PACKAGING ---------------- #

def save_artifacts(repo_path, job_id):
    os.makedirs(ARTIFACT_DIR, exist_ok=True)

    artifact_path = f"{ARTIFACT_DIR}/{job_id}"

    shutil.make_archive(
        artifact_path,
        "zip",
        repo_path
    )

    log(f"Artifacts saved: {artifact_path}.zip", job_id)


# ---------------- JOB PROCESSOR ---------------- #

def process_job(job):
    repo_url = job["repo"]
    branch = job["branch"]

    repo_name = repo_url.split("/")[-1].replace(".git", "")
    repo_path = f"{REPO_DIR}/{repo_name}"

    job_id = f"{repo_name}-{int(time.time())}"

    log(f"Starting job for {repo_name}", job_id)

    # Clone if missing
    if not os.path.exists(repo_path):
        log(f"Cloning {repo_name}", job_id)
        Repo.clone_from(repo_url, repo_path)

    # Pull latest
    repo = Repo(repo_path)
    repo.git.checkout(branch)
    repo.remotes.origin.pull()

    log(f"Updated {repo_name} [{branch}]", job_id)

    # Execute pipeline
    success = execute_pipeline(repo_path, job_id)

    # Save artifacts
    if success:
        save_artifacts(repo_path, job_id)


# ---------------- RUNNER LOOP ---------------- #

def runner_loop():
    while True:
        if os.path.exists(QUEUE_FILE):

            with open(QUEUE_FILE) as f:
                jobs = f.readlines()

            # Clear queue
            open(QUEUE_FILE, "w").close()

            for line in jobs:
                try:
                    job = json.loads(line)
                    process_job(job)

                except Exception as e:
                    log(f"Error processing job: {e}")

        time.sleep(3)


# ---------------- ENTRY ---------------- #

if __name__ == "__main__":
    os.makedirs(REPO_DIR, exist_ok=True)
    os.makedirs(LOG_DIR, exist_ok=True)
    os.makedirs(ARTIFACT_DIR, exist_ok=True)

    runner_loop()