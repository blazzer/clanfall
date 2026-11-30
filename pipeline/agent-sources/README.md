# Agent-as-LLM sources

Python generators written by the agent (acting as the writer model, following `pipeline/prompts/`) for the
draft episodes and briefs it authored by hand. They are kept so a reviewer can see and re-run exactly what
produced each draft:

    python3 pipeline/agent-sources/walls_within_walls.py episodes/draft/walls-within-walls.json

The generated JSON is still validated and judged like any model output; a re-run changes the episode hash
and makes the recorded judgments stale on purpose.
