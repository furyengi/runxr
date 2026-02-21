import sys
print("Script started", flush=True)

import json
print("json imported", flush=True)

import time
print("time imported", flush=True)

import os
print("os imported", flush=True)

import subprocess
print("subprocess imported", flush=True)

from git import Repo
print("git imported", flush=True)

import yaml
print("yaml imported", flush=True)

print("All imports successful!", flush=True)

QUEUE_FILE = "../jobs/queue.jsonl"
print(f"Queue file path: {QUEUE_FILE}", flush=True)
print(f"Queue exists: {os.path.exists(QUEUE_FILE)}", flush=True)

if os.path.exists(QUEUE_FILE):
    with open(QUEUE_FILE) as f:
        content = f.read()
    print(f"Queue content: {content}", flush=True)

print("Test complete!", flush=True)
