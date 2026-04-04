"""
Google Gemini LLM client with search grounding support.
"""

import os
from typing import Optional

from dotenv import load_dotenv
from google import genai
from google.genai import types

from llm_response import LLMResponse
from base_client import BaseLLMClient


class GeminiClient(BaseLLMClient):
    """Gemini client with support for both standard and search-grounded queries."""

    def __init__(self, model: str = "gemini-2.5-flash"):
        load_dotenv()
        self.api_key = os.getenv("GOOGLE_API_KEY")
        if not self.api_key:
            raise ValueError("GOOGLE_API_KEY not found in the .env file")
        self.model = model
        self.client = genai.Client(api_key=self.api_key)

    def query(
        self,
        prompt: str,
        system_prompt: Optional[str] = None,
        temperature: float = 0.7,
        **kwargs,
    ) -> LLMResponse:
        """Basic query using Gemini API."""
        max_tokens: int = kwargs.get("max_tokens", 2048)
        try:
            config = types.GenerateContentConfig(
                temperature=temperature,
                max_output_tokens=max_tokens,
            )

            if system_prompt:
                config.system_instruction = system_prompt

            response = self.client.models.generate_content(
                model=self.model,
                config=config,
                contents=prompt,
            )

            if response.text is None:
                return LLMResponse(
                    content="",
                    model=self.model,
                    error="Empty response from Gemini",
                )

            return LLMResponse(
                content=response.text,
                model=self.model,
            )
        except Exception as e:
            return LLMResponse(
                content="",
                model=self.model,
                error=f"{type(e).__name__}: {str(e)}",
            )

    def query_with_search(
        self,
        prompt: str,
        system_prompt: Optional[str] = None,
        temperature: float = 0.7,
        **kwargs,
    ) -> LLMResponse:
        """Query with search grounding using Gemini's Search API."""
        thinking_budget: int = kwargs.get("thinking_budget", 8192)
        try:
            google_search_tool = types.Tool(
                google_search=types.GoogleSearch()
            )

            thinking_config = types.ThinkingConfig(
                thinking_budget=thinking_budget
            )

            config = types.GenerateContentConfig(
                temperature=temperature,
                thinking_config=thinking_config,
                tools=[google_search_tool],
            )

            if system_prompt:
                config.system_instruction = system_prompt

            response = self.client.models.generate_content(
                model=self.model,
                contents=prompt,
                config=config,
            )

            if response.text is None:
                return LLMResponse(
                    content="",
                    model=self.model,
                    error="Empty response from Gemini (possible safety block)",
                )

            sources = []
            if response.candidates:
                candidate = response.candidates[0]
                if hasattr(candidate, "grounding_metadata") and candidate.grounding_metadata:
                    gm = candidate.grounding_metadata
                    if hasattr(gm, "grounding_chunks") and gm.grounding_chunks:
                        for chunk in gm.grounding_chunks:
                            if hasattr(chunk, "web") and chunk.web:
                                sources.append({
                                    "title": getattr(chunk.web, "title", ""),
                                    "uri": getattr(chunk.web, "uri", ""),
                                })

            return LLMResponse(
                content=response.text,
                model=self.model,
                sources=sources,
            )
        except Exception as e:
            return LLMResponse(
                content="",
                model=self.model,
                error=f"{type(e).__name__}: {str(e)}",
            )


def get_client(provider: str = "gemini", **kwargs) -> BaseLLMClient:
    """
    Factory function to get the appropriate LLM client.

    Usage:
        client = get_client("gemini", model="gemini-2.5-flash")
        client = get_client("openai", model="gpt-4")  # Future
    """
    provider = provider.lower()

    if provider == "gemini":
        return GeminiClient(**kwargs)
    else:
        raise ValueError(f"Unknown provider: {provider}")
