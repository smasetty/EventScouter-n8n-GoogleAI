#!/usr/bin/env python3

"""
Test script for prompt loading and rendering.

Usage:
    python scripts/tests/test_prompts.py
"""

import sys
import os

# Add parent directories to path
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))

from prompts import load_prompt, list_prompts


def test_list_prompts():
    """Test listing available prompts."""
    print("=" * 50)
    print("Available Prompts:")
    print("=" * 50)
    
    prompts = list_prompts()
    for p in prompts:
        print(f"  • {p}")
    
    print()
    return len(prompts) > 0


def test_load_prompt():
    """Test loading a prompt from YAML."""
    print("=" * 50)
    print("Loading Prompt: events/hyderabad_v1.yaml")
    print("=" * 50)
    
    prompt = load_prompt("events/hyderabad_v1.yaml")
    
    print(f"Name: {prompt.name}")
    print(f"Version: {prompt.version}")
    print(f"Config: {prompt.config}")
    print()
    
    return prompt.name == "hyderabad_events"


def test_render_prompt():
    """Test rendering a prompt with variables."""
    print("=" * 50)
    print("Rendering Prompt")
    print("=" * 50)
    
    prompt = load_prompt("events/hyderabad_v1.yaml")
    
    rendered = prompt.render(
        start_date="February 22, 2026",
        end_date="March 04, 2026"
    )
    
    print("Rendered User Prompt (first 500 chars):")
    print("-" * 50)
    print(rendered[:500])
    print("...")
    print()
    
    print("System Prompt (first 300 chars):")
    print("-" * 50)
    print(prompt.system_prompt[:300])
    print("...")
    print()
    
    return "February 22, 2026" in rendered


def test_metadata():
    """Test getting prompt metadata."""
    print("=" * 50)
    print("Prompt Metadata")
    print("=" * 50)
    
    prompt = load_prompt("events/hyderabad_v1.yaml")
    metadata = prompt.get_metadata()
    
    print(f"Metadata: {metadata}")
    print()
    
    return "name" in metadata and "version" in metadata


def main():
    """Run all tests."""
    tests = [
        ("List Prompts", test_list_prompts),
        ("Load Prompt", test_load_prompt),
        ("Render Prompt", test_render_prompt),
        ("Metadata", test_metadata),
    ]
    
    results = []
    
    for name, test_func in tests:
        try:
            passed = test_func()
            results.append((name, "✅ PASS" if passed else "❌ FAIL"))
        except Exception as e:
            results.append((name, f"❌ ERROR: {e}"))
    
    print("=" * 50)
    print("Test Results")
    print("=" * 50)
    
    for name, result in results:
        print(f"  {name}: {result}")
    
    print()


if __name__ == "__main__":
    main()
