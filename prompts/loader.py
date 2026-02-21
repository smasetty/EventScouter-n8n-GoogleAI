"""
Prompt loader utilities for YAML-based prompts.
"""

import yaml
from pathlib import Path
from typing import List, Optional

from prompts.prompt import Prompt


def load_prompt(path: str) -> Prompt:
    """
    Load a prompt from YAML file.
    
    Args:
        path: Relative path from prompts/ directory
        
    Returns:
        Prompt object with all components
        
    Raises:
        FileNotFoundError: If prompt file doesn't exist
        
    Example:
        prompt = load_prompt("events/hyderabad_v1.yaml")
        user_prompt = prompt.render(start_date="Feb 22", end_date="Mar 04")
    """
    prompts_dir = Path(__file__).parent
    full_path = prompts_dir / path
    
    if not full_path.exists():
        raise FileNotFoundError(f"Prompt file not found: {full_path}")
    
    with open(full_path, 'r', encoding='utf-8') as f:
        data = yaml.safe_load(f)
    
    return Prompt(
        name=data.get('name', 'unknown'),
        version=data.get('version', '1.0.0'),
        system_prompt=data.get('system_prompt', '').strip(),
        user_prompt=data.get('user_prompt', '').strip(),
        config=data.get('config', {}),
    )


def list_prompts(category: Optional[str] = None) -> List[str]:
    """
    List available prompts.
    
    Args:
        category: Optional category folder (e.g., "events")
        
    Returns:
        List of prompt file paths relative to prompts/
        
    Example:
        all_prompts = list_prompts()
        event_prompts = list_prompts("events")
    """
    prompts_dir = Path(__file__).parent
    
    if category:
        search_dir = prompts_dir / category
    else:
        search_dir = prompts_dir
    
    return [
        str(p.relative_to(prompts_dir)) 
        for p in search_dir.rglob("*.yaml")
    ]
