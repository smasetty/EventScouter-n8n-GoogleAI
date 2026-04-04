#!/usr/bin/env python3

"""
Main entry point for the AI event agent.
Invoked by n8n via SSH: python src/agents/simple_agent.py
"""

import os
import sys
from datetime import datetime, timedelta

# Add project root to path so we can import the prompts package
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))))
from prompts import load_prompt

from gemini_client import get_client
from n8n_output import N8NOutput


def main():
    try:
        client = get_client("gemini", model="gemini-3-pro-preview")

        today = datetime.now()
        end_date = today + timedelta(days=10)
        today_str = today.strftime("%B %d, %Y")
        end_date_str = end_date.strftime("%B %d, %Y")

        prompt = load_prompt("events/hyderabad_v1.yaml")

        result = client.query_with_search(
            prompt=prompt.render(start_date=today_str, end_date=end_date_str),
            system_prompt=prompt.system_prompt,
            temperature=prompt.config.get("temperature", 0.3),
            thinking_budget=prompt.config.get("thinking_budget", -1),
        )

        if result.success:
            output = N8NOutput(
                success=True,
                message=result.content,
                sources=result.sources,
                recipients=["120363421880728363@g.us", "918886525500"],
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