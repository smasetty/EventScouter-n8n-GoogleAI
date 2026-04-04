"""
Abstract base class for LLM clients.

Defines the interface all LLM providers must implement.
Any new provider (OpenAI, Claude) must subclass this and implement these methods.
"""

from abc import ABC, abstractmethod
from typing import Optional

from llm_response import LLMResponse


class BaseLLMClient(ABC):
    """Abstract base class for LLM clients."""

    @abstractmethod
    def query(
        self,
        prompt: str,
        system_prompt: Optional[str] = None,
        temperature: float = 0.7,
        **kwargs,
    ) -> LLMResponse:
        """Basic query to the LLM."""
        pass

    @abstractmethod
    def query_with_search(
        self,
        prompt: str,
        system_prompt: Optional[str] = None,
        temperature: float = 0.7,
        **kwargs,
    ) -> LLMResponse:
        """Query with search grounding for real-time data."""
        pass
