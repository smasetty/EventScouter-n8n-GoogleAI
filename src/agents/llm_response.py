"""
Standardized LLM response format across providers.
"""

from datetime import datetime
from typing import Any, Dict, List, Optional


class LLMResponse:
    """Standardized response format across providers."""

    def __init__(
        self,
        content: str,
        model: str,
        sources: Optional[List[Dict[str, Any]]] = None,
        usage: Optional[Dict[str, Any]] = None,
        error: Optional[str] = None,
    ):
        self.content = content
        self.model = model
        self.sources = sources or []
        self.usage = usage or {}
        self.error = error
        self.timestamp = datetime.now().isoformat()

    @property
    def success(self) -> bool:
        return self.error is None

    def to_dict(self) -> dict:
        return {
            "status": "success" if self.success else "error",
            "timestamp": self.timestamp,
            "model": self.model,
            "content": self.content,
            "sources": self.sources,
            "usage": self.usage,
            "error": self.error,
        }
