#!usr/bin/env python3

"""
Unified LLM client supporting multiple providers and search grounding.
Designed for easy provider switching.
"""

import json
import os
from abc import ABC, abstractmethod
from datetime import datetime, timedelta
from typing import Optional, List, Dict, Any
from dotenv import load_dotenv
from google import genai  
from google.genai import types

class LLMResponse:
    """Standardized response format across providers."""

    def __init__(
        self,
        content: str,
        model: str,
        sources: List[Dict] = None,
        usage: Dict = None,
        error: str = None, 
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

class LLMResponseV2:
    def __init__(
            self,
            model: str,
            content: str,
            sources: List[Dict] = None,
            usage: Dict = None,
            error: str = None,
    ):
        self.model = model
        self.content = content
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
            "error": self.error
        }

class BaseLLMClient(ABC):
    """Abstract base class for LLM clients"""

    @abstractmethod
    def query(self, prompt: str, **kwargs) -> LLMResponse:
        pass

    @abstractmethod
    def query_with_search(self, prompt: str, **kwargs) -> LLMResponse:
        pass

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
        system_prompt: str = None,
        temperature: float = 0.7,
        max_tokens: int = 2048,
    ) -> LLMResponse:
        """Basic query using openAI compatible API."""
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

            return LLMResponse(
                content=response.text,
                model=self.model,
            )
        except Exception as e:
            return LLMResponse(
                content="",
                model=self.model,
                error=f"{type(e).__name__}: {str(e)}"
            )

    def query_with_search(
            self,
            prompt: str,
            system_prompt: str = None,
            temperature: float = 0.7,
    ) -> LLMResponse:
        """Query with search grounding using Gemini's Search API."""

        try:
            # Enable Google search grounding
            google_search_tool = types.Tool(
                google_search = types.GoogleSearch()
            )

            config = types.GenerateContentConfig(
                temperature=temperature,
                tools=[google_search_tool],
            )

            if system_prompt:
                config.system_instruction = system_prompt
            
            response = self.client.models.generate_content(
                model = self.model,
                contents = prompt,
                config = config,
            )

            sources = []
            if response.candidates:
                candidate = response.candidates[0]
                if hasattr(candidate, 'grounding_metadata') and candidate.grounding_metadata:
                    gm = candidate.grounding_metadata
                    if hasattr(gm, 'grounding_chunks') and gm.grounding_chunks:
                        for chunk in gm.grounding_chunks:
                            if hasattr(chunk, 'web') and chunk.web:
                                sources.append({
                                    "title": getattr(chunk.web, 'title', ''),
                                    "uri": getattr(chunk.web, 'uri', ''),
                                })

            return LLMResponse(
                content = response.text,
                model = self.model,
                sources = sources,
            )
        except Exception as e:
            return LLMResponse(
                content="",
                model = self.model,
                error=f"{type(e).__name__}: {str(e)}"
            )
            
def get_client(provider: str = "Gemini", **kwargs) -> BaseLLMClient:
    if provider == "gemini":
        return GeminiClient(**kwargs)
    else:
        raise ValueError(f"Unknonwn Provider: {provider}")

def main():
    client = get_client("gemini", model="gemini-3-pro-preview")

    # Calculate next 7 days
    today = datetime.now() + timedelta(days=1)  # Start from tomorrow
    end_date = today + timedelta(days=10)
    
    # Format dates for prompt
    today_str = today.strftime("%B %d, %Y")  # e.g., "February 15, 2026"
    end_date_str = end_date.strftime("%B %d, %Y")  # e.g., "February 22, 2026"
    
    prompt = f"""Find family friendly events happening between {today_str} and {end_date_str} in Hyderabad, India.

    Today's date is {today_str}.

    Format the response for WhatsApp:
    - Use *bold* for event names
    - Use _italic_ for dates/times
    - Use • for bullet points
    - Keep it concise
    - No markdown headings (no ##)
    - Include direct URLs (not markdown links)

    Include: Event name, date, time, location, and source URL."""
    result = client.query_with_search(prompt=prompt, system_prompt="Format for WhatsApp.Group events by date and then by popularity.")
    
    # Print raw content (copy this for WhatsApp)
    print("=" * 50)
    print("COPY BELOW FOR WHATSAPP:")
    print("=" * 50)
    print(result.content)
    print("=" * 50)
    
    # Also print JSON for debugging (optional)
    print(json.dumps(result.to_dict(), indent=2))


if __name__ == "__main__":
    main()