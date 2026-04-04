"""
Agents package — AI agent modules for event discovery.

Modules:
    llm_response    - Standardized LLM response wrapper
    n8n_output      - N8N JSON output formatter
    base_client     - Abstract LLM client interface
    gemini_client   - Google Gemini implementation + factory
    simple_agent    - Main entry point (invoked by n8n)
"""

from llm_response import LLMResponse
from n8n_output import N8NOutput
from base_client import BaseLLMClient
from gemini_client import GeminiClient, get_client

__all__ = [
    "LLMResponse",
    "N8NOutput",
    "BaseLLMClient",
    "GeminiClient",
    "get_client",
]
