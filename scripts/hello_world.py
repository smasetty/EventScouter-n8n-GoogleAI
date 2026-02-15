#!/usr/bin/env python3
"""
Simple test script to verify n8n can execute Python on the host.
"""

import json
from datetime import datetime

def main():
    output = {
        "status": "success",
        "message": "Hello from Python on Raspberry Pi!",
        "timestamp": datetime.now().isoformat(),
        "python_location": "/home/smasetty/projects/n8n-orchestration"
    }
    
    # Output JSON for n8n to parse
    print(json.dumps(output))

if __name__ == "__main__":
    main()
