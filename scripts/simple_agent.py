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

class N8NOutput:
    def __init__(
        self,
        message: str,
        success: bool = True,
        recipients: List[str] = None,
        group_ids: List[str] = None,
        sources: List[Dict] = None,
        error: str = None,
    ):
        self.message = message
        self.success = success
        self.recipients = recipients or []
        self.group_ids = group_ids or []
        self.sources = sources or []
        self.error = error
        self.timestamp = datetime.now().isoformat()

    
    def to_json(self) -> str:
        """
        Output as JSON string - THIS IS WHAT N8N READS.
        
        Example output:
        {
            "success": true,
            "message": "🎉 *Weekend Events*\n\n• *Event Name*...",
            "recipients": ["919876543210"],
            "group_ids": ["123456789@g.us"],
            "sources": [{"title": "EventBrite", "uri": "https://..."}],
            "timestamp": "2026-02-21T10:30:00"
        }
        """
        return json.dumps({
            "success": self.success,
            "message": self.message,
            "recipients": self.recipients,
            "group_ids": self.group_ids,
            "sources": self.sources,
            "error": self.error,
            "timestamp": self.timestamp,
        })

    def print_for_n8n(self):
        """
        Print JSON to stdout for n8n to capture.
        
        IMPORTANT: This must be the ONLY print statement when running in n8n mode.
        Any other prints (debug, errors) will break JSON parsing.
        """
        print(self.to_json())

# =============================================================================
# BASE CLIENT (Abstract)
# =============================================================================
# Abstract base class defines the interface all LLM clients must implement.
# This is the "contract" - any new provider (OpenAI, Claude) must have these methods.

class BaseLLMClient(ABC):
    """Abstract base class for LLM clients"""

    @abstractmethod
    def query(self, prompt: str, **kwargs) -> LLMResponse:
        pass

    @abstractmethod
    def query_with_search(self, prompt: str, **kwargs) -> LLMResponse:
        pass

# =============================================================================
# GEMINI CLIENT
# =============================================================================
# Concrete implementation for Google's Gemini API.
# Supports both regular queries and search-grounded queries.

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
            thinking_budget: int = 8192
    ) -> LLMResponse:
        """Query with search grounding using Gemini's Search API."""

        try:
            # Enable Google search grounding
            google_search_tool = types.Tool(
                google_search = types.GoogleSearch()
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
        raise ValueError(f"Unknonwn Provider: {provider}")

def main():
    try:
        client = get_client("gemini", model="gemini-3-pro-preview")

        # Calculate next 7 days
        today = datetime.now() + timedelta(days=1)  # Start from tomorrow
        end_date = today + timedelta(days=10)
        
        # Format dates for prompt
        today_str = today.strftime("%B %d, %Y")  # e.g., "February 15, 2026"
        end_date_str = end_date.strftime("%B %d, %Y")  # e.g., "February 22, 2026"
        
        # TODO: Move the prompts to a prompts folder with versioning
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

        system_prompt = "Format for WhatsApp. Group events by date and then by popularity."

        result = client.query_with_search(
                prompt=prompt, 
                system_prompt=system_prompt)

        if result.success:
            output = N8NOutput(
                success=True,
                message=result.content,
                sources=result.sources,
                recipients=["120363421880728363@g.us", "918886525500"]
            )
        else:
            output = N8NOutput(
                success=False,
                message="Failed to fetch events, Please try again later.",
                error=result.error,
            )
    except Exception as e:
        output = N8NOutput(
            success=False,
            message="An error occurred while processing your request.",
            error=f"{type(e).__name__}: {str(e)}",
        )

    output.print_for_n8n()

if __name__ == "__main__":
    main()