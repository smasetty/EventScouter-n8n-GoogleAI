"""
Prompts Library - YAML-based prompt management.

Usage:
    from prompts import load_prompt, list_prompts, Prompt
    
    # Load a prompt
    prompt = load_prompt("events/hyderabad_v1.yaml")
    
    # Render with variables
    user_prompt = prompt.render(start_date="Feb 22, 2026", end_date="Mar 04, 2026")
    
    # Access other fields
    system_prompt = prompt.system_prompt
    temperature = prompt.config["temperature"]
    
    # List available prompts
    all_prompts = list_prompts()
    event_prompts = list_prompts("events")
"""

from prompts.prompt import Prompt
from prompts.loader import load_prompt, list_prompts

__all__ = [
    "Prompt",
    "load_prompt",
    "list_prompts",
]