#!/usr/bin/env python3
"""
Test script for WhatsApp Baileys server API.
Tests sending messages via the local WhatsApp server.
"""

import requests
import sys
from typing import Optional

WHATSAPP_SERVER_URL = "http://localhost:3000"


def check_health() -> dict:
    """Check if WhatsApp server is running and connected."""
    try:
        response = requests.get(f"{WHATSAPP_SERVER_URL}/health", timeout=5)
        return response.json()
    except requests.exceptions.ConnectionError:
        return {"status": "error", "error": "Cannot connect to WhatsApp server"}
    except Exception as e:
        return {"status": "error", "error": str(e)}


def send_message(phone: str, message: str) -> dict:
    """Send a WhatsApp message to a phone number."""
    try:
        response = requests.post(
            f"{WHATSAPP_SERVER_URL}/send",
            json={"phone": phone, "message": message},
            timeout=30,
        )
        return response.json()
    except requests.exceptions.ConnectionError:
        return {"success": False, "error": "Cannot connect to WhatsApp server"}
    except Exception as e:
        return {"success": False, "error": str(e)}


def send_group_message(group_id: str, message: str) -> dict:
    """Send a WhatsApp message to a group."""
    try:
        response = requests.post(
            f"{WHATSAPP_SERVER_URL}/send-group",
            json={"groupId": group_id, "message": message},
            timeout=30,
        )
        return response.json()
    except requests.exceptions.ConnectionError:
        return {"success": False, "error": "Cannot connect to WhatsApp server"}
    except Exception as e:
        return {"success": False, "error": str(e)}


def list_groups() -> dict:
    """List all WhatsApp groups."""
    try:
        response = requests.get(f"{WHATSAPP_SERVER_URL}/groups", timeout=30)
        return response.json()
    except requests.exceptions.ConnectionError:
        return {"error": "Cannot connect to WhatsApp server"}
    except Exception as e:
        return {"error": str(e)}


def run_tests(phone: Optional[str] = None, group_id: Optional[str] = None):
    """Run all tests."""
    print("=" * 50)
    print("WhatsApp Server API Tests")
    print("=" * 50)
    
    # Test 1: Health check
    print("\n[1] Health Check")
    health = check_health()
    print(f"    Status: {health.get('status', 'unknown')}")
    if health.get("status") != "connected":
        print("    ⚠️  WhatsApp not connected. Some tests may fail.")
    else:
        print("    ✅ WhatsApp connected!")
    
    # Test 2: List groups
    print("\n[2] List Groups")
    groups = list_groups()
    if "error" in groups:
        print(f"    ❌ Error: {groups['error']}")
    elif "groups" in groups:
        print(f"    ✅ Found {len(groups['groups'])} groups:")
        for g in groups["groups"][:5]:  # Show first 5
            print(f"       • {g['name']} (ID: {g['id']})")
        if len(groups["groups"]) > 5:
            print(f"       ... and {len(groups['groups']) - 5} more")
    
    # Test 3: Send message (if phone provided)
    if phone:
        print(f"\n[3] Send Message to {phone}")
        result = send_message(phone, "🧪 Test message from Python script")
        if result.get("success"):
            print(f"    ✅ Message sent!")
        else:
            print(f"    ❌ Error: {result.get('error')}")
    else:
        print("\n[3] Send Message - SKIPPED (no phone number provided)")
        print("    Usage: python tests/test_whatsapp.py --phone 919876543210")
    
    print("\n" + "=" * 50)
    print("Tests complete!")
    print("=" * 50)


def main():
    import argparse
    
    parser = argparse.ArgumentParser(description="Test WhatsApp Baileys server API")
    parser.add_argument("--phone", type=str, help="Phone number to send test message (e.g., 919876543210)")
    parser.add_argument("--health", action="store_true", help="Only check health status")
    parser.add_argument("--groups", action="store_true", help="Only list groups")
    
    args = parser.parse_args()
    
    if args.health:
        health = check_health()
        print(f"Status: {health.get('status', 'unknown')}")
        sys.exit(0 if health.get("status") == "connected" else 1)
    
    run_tests(phone=args.phone, group_id=args.groups)

if __name__ == "__main__":
    main()
