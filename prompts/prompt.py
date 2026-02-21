"""
Prompt dataclass for storing loaded prompt data.
"""

from dataclasses import dataclass
from typing import Dict, Any


@dataclass
class Prompt:
    """
    Loaded prompt with config and metadata.
    
    Attributes:
        name: Identifier for the prompt
        version: Version string for tracking changes
        system_prompt: Instructions for the AI's behavior
        user_prompt: Template with {variables} for user input
        config: LLM settings (temperature, thinking_budget, etc.)
    """
    name: str
    version: str
    system_prompt: str
    user_prompt: str
    config: Dict[str, Any]
    
    def render(self, **kwargs) -> str:
        """
        Render user prompt with variables.
        
        Args:
            **kwargs: Variables to substitute in the prompt
            
        Returns:
            Rendered prompt string
            
        Example:
            prompt.render(start_date="Feb 22", end_date="Mar 04")
        """
        return self.user_prompt.format(**kwargs)
    
    def get_metadata(self) -> Dict[str, str]:
        """
        Get prompt metadata for logging.
        
        Returns:
            Dictionary with name and version
        """
        return {
            "name": self.name,
            "version": self.version,
        }
