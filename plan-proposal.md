# Plan Proposal: Self-Improving Agent with Memory & Multi-Turn Orchestration

## Research Process

**Model Council**: 4 models researched independently (GPT 5.4, Codex 5.3, Claude Opus 4.6, Claude Sonnet 4.5), then 2 debate critics (Opus moderator + GPT adversarial) challenged and synthesized findings across 2 rounds, 6 total agents.

---

## Part 1: Memory System Research

### The Problem
The agent has **amnesia** — every 9 AM cron run is day zero. No preferences, no event history, no deduplication, no learning from feedback.

### Options Evaluated

#### A. YAML/JSON Preferences File ⭐⭐⭐⭐⭐
**How it works**: A human-editable YAML file stores explicit preferences. Loaded at startup, injected into the prompt template.

```yaml
# config/preferences.yaml
family:
  kids_ages: [3, 6]
  max_price_per_ticket: 500
  preferred_areas: [Jubilee Hills, Banjara Hills, Gachibowli]

filters:
  exclude_keywords: [pottery, painting classes]
  exclude_event_types: [indoor crafts, corporate events]

preferences:
  priority: outdoor
  time_preference: morning

history:
  attended_events:
    - "Shilparamam Craft Mela - 2026-06-15"
```

| Attribute | Assessment |
|-----------|-----------|
| **Complexity** | 30 minutes to implement |
| **Pi 5 footprint** | ~0 overhead, file is <10KB |
| **Maintenance** | Zero ongoing cost |
| **User interface** | SSH + text editor (or WhatsApp commands later) |
| **Querying** | Weak — no structured queries |
| **Future features** | Limited — no trend analysis, no semantic matching |

**Council verdict**: Best starting point. Reuses existing YAML loader. Git-tracked. Human-readable. "Your wife can edit it." — Sonnet

---

#### B. SQLite ⭐⭐⭐⭐⭐
**How it works**: Local relational database with structured tables for preferences, event history, and feedback.

```sql
CREATE TABLE seen_events (
    id INTEGER PRIMARY KEY,
    title TEXT NOT NULL,
    venue TEXT,
    area TEXT,
    date DATE,
    source_url TEXT,
    first_seen TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    last_seen TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE feedback (
    id INTEGER PRIMARY KEY,
    event_title TEXT,
    signal TEXT,        -- '❤️', '👎', 'attended'
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE schema_version (version INTEGER PRIMARY KEY);
```

| Attribute | Assessment |
|-----------|-----------|
| **Complexity** | 2-3 hours (schema, CRUD) |
| **Pi 5 footprint** | Very low — stdlib Python, ~1KB/day growth |
| **Maintenance** | Low — needs WAL mode for crash safety, backup script |
| **Querying** | Excellent — dedup, trend analysis, date range queries |
| **Future features** | Multi-city, multi-user, analytics, feedback trends |

**Council verdict**: Best for dynamic, append-only data (seen events, feedback, dedup). ACID-compliant. Zero extra dependencies. "The right tool once you need querying." — Opus

---

#### C. Vector Database (ChromaDB / FAISS) ⭐⭐
**How it works**: Embed preferences and event descriptions as vectors. Use semantic similarity to match events to preferences.

| Attribute | Assessment |
|-----------|-----------|
| **Complexity** | 1-2 days |
| **Pi 5 footprint** | 200-400MB RAM for embedding model (significant on 4GB Pi) |
| **Maintenance** | High — index lifecycle, model choice, re-embedding on upgrades |
| **When useful** | 100+ feedback signals, "vibe matching" ("something chill outdoors") |

**Council verdict**: **Unanimous: premature.** "Cool tech demo, zero practical value for your use case." — Sonnet. "Only if data volume justifies it at month 6+." — Opus.

---

#### D. TinyDB (Document-Oriented) ⭐⭐⭐
**How it works**: JSON file with query syntax. Pure Python, no C extensions.

**Council verdict**: "The uncanny valley between YAML and SQLite. YAML gives you simplicity; SQLite gives you power. TinyDB is neither." — Opus

---

#### E. LLM-Managed Memory ⭐⭐
**How it works**: No separate database. Accumulate a "memory document" that gets summarized by the LLM and injected into every prompt.

**Council verdict**: **Risky as primary store.** "Lossy by design. The LLM decides what to remember. It might drop a preference. It might hallucinate one." — Opus. "Sexy but brittle." — Sonnet. Acceptable as a *complement* (Phase 3 digest layer on top of structured storage).

---

#### F. Hybrid (YAML + SQLite) ⭐⭐⭐⭐⭐ — RECOMMENDED
**How it works**: YAML for explicit, human-editable preferences. SQLite for dynamic, queryable history.

**Debate resolution** (Opus moderator):
> "Use BOTH from Phase 1. YAML for preferences, SQLite for history. This is what none of the four clearly articulated — they each picked one or the other."
>
> - YAML-only for history → painful migration at ~50 events, file corruption risk on Pi 5 power loss
> - SQLite-only for preferences → user can't easily hand-edit, needs a UI or CLI they don't have yet

**Architecture**:
```
┌─────────────────────────────────────────┐
│     Layer 3: LLM Preference Digest      │  ← Phase 3: natural language summary
│     (Generated from Layer 1+2 weekly)   │     injected into prompt
├─────────────────────────────────────────┤
│     Layer 2: SQLite (Phase 1)           │  ← Structured queries, dedup,
│     (seen_events, feedback)             │     trend analysis, multi-city
├─────────────────────────────────────────┤
│     Layer 1: YAML Preferences (Phase 1) │  ← Human-editable, explicit
│     (areas, types, price, ages)         │     preferences, version-controlled
└─────────────────────────────────────────┘
```

---

### Memory: Tradeoff Summary

| Option | Complexity | Pi 5 RAM | Querying | Future-Proof | Verdict |
|--------|:----------:|:--------:|:--------:|:------------:|---------|
| YAML | Very Low | 0 | Weak | Limited | ✅ Phase 1 (static prefs) |
| SQLite | Low | 0 | Excellent | High | ✅ Phase 1 (dynamic history) |
| TinyDB | Low | 0 | Moderate | Limited | ❌ Skip |
| Vector DB | High | 200-400MB | Semantic | Specialized | ❌ Defer to Phase 4+ |
| LLM Memory | Medium | 0 | None | Risky | ⚠️ Phase 3 complement only |
| **Hybrid** | **Low-Med** | **0** | **Excellent** | **High** | **✅ Recommended** |

---

## Part 2: Multi-Turn Orchestration Research

### The Problem
Single Gemini call with search grounding has quality ceiling: possible hallucinated events, stale URLs, no cross-referencing, no preference filtering, inconsistent formatting.

### Options Evaluated

#### A. Prompt Optimization (Before Any Orchestration) ⭐⭐⭐⭐⭐
**How it works**: Improve the existing prompt — add self-check instructions, tighten constraints, inject preferences.

| Attribute | Assessment |
|-----------|-----------|
| **Quality improvement** | 20-30% (estimated) |
| **Cost** | $0 (zero extra API calls) |
| **Implementation** | 30 minutes (edit YAML) |
| **Risk** | Zero |

**Sonnet's argument** (endorsed by debate critics):
> "Before adding orchestration, try improving the prompt. Add quality controls, self-check instructions, structured preference context. This is FREE and may solve 80% of the problem."

```yaml
# Add to system_prompt:
QUALITY CONTROLS:
• Verify event dates are in the future and within the requested range
• Only include events with booking links or venue confirmation
• Mark uncertain info with "TBD"
• Do NOT include events from this exclusion list: {excluded_events}

SELF-CHECK (before outputting):
1. Are all dates valid and in the specified range?
2. Do all events have venue + price + link?
3. Is formatting WhatsApp-compatible?
```

---

#### B. Two-Pass: Search + Verify/Filter ⭐⭐⭐⭐⭐
**How it works**: Pass 1 searches with grounding. Pass 2 (no grounding) verifies and filters results.

```python
# Pass 1: Search (grounding enabled)
raw_events = client.query_with_search(search_prompt)

# Pass 2: Verify & Filter (no grounding, just reasoning)
verified = client.query(
    f"Review these events:\n{raw_events}\n\n"
    f"Check: dates are valid, venues exist, format for WhatsApp.\n"
    f"Apply preferences: {preferences}\n"
    f"Remove duplicates from: {seen_events}"
)
```

| Attribute | Assessment |
|-----------|-----------|
| **Quality improvement** | +30-40% accuracy over single-call |
| **Cost** | ~$0.001/run extra (Pass 2 has no grounding fee) |
| **Monthly cost** | ~$0.03 extra |
| **Execution time** | +15-20 seconds |
| **Complexity** | Low — two sequential calls |

**Council verdict**: Best cost/quality ratio. "The pragmatic win." — Sonnet. All four agree.

---

#### C. ReAct Pattern (Reason → Act → Observe Loop) ⭐⭐⭐
**How it works**: LLM decides which tools to use in a loop — search, verify, filter, repeat.

| Attribute | Assessment |
|-----------|-----------|
| **Quality improvement** | +50% for complex multi-step research |
| **API calls** | 3-7 per run |
| **Execution time** | 30-60s |
| **Complexity** | High (tool definitions, parser, execution loop) |

**Council verdict**: **Only valuable when you have custom tools/scrapers.** Gemini's search grounding already does implicit search. "You'd be rebuilding what Gemini provides natively." — Opus. Defer until you build dedicated BookMyShow/Eventbrite scrapers.

---

#### D. Plan-and-Execute ⭐⭐
**How it works**: LLM creates a plan, then executes each step.

**Council verdict**: **Overkill.** "Over-agentifying a routine batch job." — GPT critic. "The plan is always the same: search, verify, filter, format. Paying an LLM to 'plan' that every day is wasteful." The task isn't complex enough to benefit from dynamic planning.

---

#### E. Gemini Function Calling / Tool Use ⭐⭐⭐⭐
**How it works**: Define tools (check_preferences, check_history, verify_url). Gemini calls them during generation.

```python
tools = [
    types.Tool(google_search=types.GoogleSearch()),
    types.Tool(function_declarations=[
        types.FunctionDeclaration(
            name="check_preferences",
            description="Check if event matches user preferences",
            parameters=...
        ),
        types.FunctionDeclaration(
            name="check_history",
            description="Check if event was already recommended",
            parameters=...
        ),
    ])
]
```

| Attribute | Assessment |
|-----------|-----------|
| **Quality improvement** | High — LLM gets real data from preference store |
| **API calls** | 2-4 round-trips |
| **Execution time** | 20-40s |
| **Complexity** | Medium (tool definitions, handler loop, failure recovery) |

**Opus's architectural insight**: "Function calling is the COMPOSITION GLUE between memory and orchestration. The LLM queries your memory system naturally via tools."

**GPT critic's warning**: "Underestimates API edge cases — combining search grounding + custom function calling has integration quirks. What happens if a tool call fails mid-loop?"

**Council verdict**: Architecturally correct for Phase 3. Too risky for Phase 1 without more experience with the API.

---

#### F. Multi-Agent Pipeline (Searcher → Verifier → Formatter) ⭐⭐⭐⭐
**How it works**: Separate agents for each stage.

```python
class EventPipeline:
    def run(self):
        raw_events = SearcherAgent(client).search(dates, preferences)
        verified = VerifierAgent(client, memory).verify(raw_events)
        return PythonFormatter().format(verified)  # No LLM needed!
```

**Key insight from Opus**: The Formatter agent **should be pure Python**, not an LLM call. WhatsApp formatting is deterministic string templating.

| Attribute | Assessment |
|-----------|-----------|
| **Quality improvement** | High — separation of concerns improves each prompt |
| **API calls** | 2 LLM calls (search + verify), formatter is free |
| **Execution time** | 15-25s |
| **Extensibility** | High — add MovieSearcher, RestaurantSearcher easily |
| **Complexity** | Medium |

**Council verdict**: Good Phase 2 target. Pairs naturally with function calling in Phase 3.

---

#### G. Map-Reduce (Parallel Search → Merge) ⭐⭐
**How it works**: Search multiple sources in parallel, then merge and rank.

**Council verdict**: "Gemini's search grounding already searches multiple sources in one call. Map-Reduce only makes sense when you have dedicated source APIs." — Opus. Defer.

---

#### H. Self-Reflection / Critic Loop ⭐⭐⭐⭐
**How it works**: Generate events, then a critic prompt reviews for accuracy.

**Council verdict**: "Folds naturally into the two-pass verification (Option B) or the Verifier agent in the pipeline (Option F). Not a separate pattern — it's a specific implementation of verification." — Opus. High value, low cost.

---

### Orchestration: Tradeoff Summary

| Option | Quality Gain | API Calls | Cost/Run | Time | Complexity | Verdict |
|--------|:-----------:|:---------:|:--------:|:----:|:----------:|---------|
| Prompt optimization | +20-30% | 0 | $0 | 0s | Very Low | ✅ Phase 1 (do first!) |
| Two-pass verify | +30-40% | +1 | ~$0.001 | +15s | Low | ✅ Phase 1/2 |
| Self-critique | +25% | +1 | ~$0.001 | +15s | Low | ✅ Folds into two-pass |
| Function calling | +40% | 2-4 | ~$0.002 | 20-40s | Medium | ⚠️ Phase 3 |
| Multi-agent pipeline | +50% | 2-3 | ~$0.001 | 15-25s | Medium | ⚠️ Phase 2-3 |
| ReAct | +50% | 3-7 | ~$0.003 | 30-60s | High | ❌ Defer (needs custom tools) |
| Plan-and-Execute | +20% | 3-5 | ~$0.003 | 30-50s | High | ❌ Overkill |
| Map-Reduce | +30% | 3-5 | ~$0.003 | 10-15s | High | ❌ Defer (needs source APIs) |

---

## Part 3: Cost Analysis

**Gemini 2.5 Flash pricing** (per GPT critic's math):

| Scenario | Calls/Day | Monthly Token Cost | Grounding | Total/Month |
|----------|:---------:|:------------------:|:---------:|:-----------:|
| Current (1 call) | 1 | ~$0.22 | Free tier | ~$0.22 |
| + prompt optimization | 1 | ~$0.22 | Free tier | ~$0.22 |
| + verification pass | 2 | ~$0.44 | Free tier | ~$0.44 |
| Heavy orchestration | 3+ | ~$0.66+ | Free tier | ~$0.66+ |

> Google gives 5,000 grounding queries/month free. At 1-3/day, you're at 30-90/month — well within free tier.
>
> **"Cost is not the problem. Complexity and reliability are the problem."** — GPT critic

---

## Part 4: Blind Spots Found in Round 2 Debate

| # | Issue | Severity | Found By | Mitigation |
|---|-------|:--------:|----------|-----------|
| 1 | **How does user ADD preferences?** No UX designed | 🔴 Critical | Opus moderator | YAML via SSH now; WhatsApp commands Phase 2 |
| 2 | **No API retries/timeouts/fallback** in current code | 🔴 Critical | Opus moderator | Add retry (3x backoff), 30s timeout, fallback message |
| 3 | **Self-corrupting personalization** — sparse signals → bad filtering | 🔴 Critical | GPT critic | Memory decay, confidence scores, "never suppress" categories, audit trail |
| 4 | **No tests for new components** | 🟡 Important | Opus moderator | pytest suite with mocked Gemini client |
| 5 | **SQLite crash safety on Pi 5** (power loss) | 🟡 Important | Opus moderator | Enable WAL mode from day 1 |
| 6 | **Schema migration** — no plan for SQLite changes | 🟡 Important | Opus moderator | `schema_version` table + migration scripts |
| 7 | **stdout contract discipline** — any stray print() breaks n8n | 🟢 Minor | Opus moderator | All logging → stderr via Python `logging` module |

---

## Part 5: Recommended Plan

### Design Principles (from Council)

1. **Memory is a dependency, not infrastructure.** MemoryManager is a plain Python object, not a server.
2. **stdout JSON contract is sacred.** Only `N8NOutput.print_for_n8n()` prints. Everything else → stderr.
3. **Every stage degrades gracefully.** If memory fails → run without preferences. If Gemini fails → send fallback message.
4. **Earn abstractions.** No `BaseMemoryStore` until you have a second store. No `BaseOrchestrator` until you have a second pipeline.
5. **Measure before adding complexity.** Don't add a verification pass until you know the error rate.
6. **The Formatter is never an LLM.** WhatsApp formatting is deterministic — it's string templating, not reasoning.

---

### Phase 1: Memory Foundation + Prompt Optimization (This Week)

**Goal**: Better results with minimal architecture risk. Establish a quality baseline.

| Todo | Description | Effort |
|------|------------|:------:|
| **1a. Preferences system** | `config/preferences.yaml` with family prefs. `src/agents/memory.py` with MemoryManager (YAML load + SQLite history). `data/events.db` auto-created with WAL mode. | 3-4 hrs |
| **1b. Prompt v2** | `prompts/events/hyderabad_v2.yaml` — add `{preferences}`, `{excluded_events}` injection points, self-check instructions, quality controls. Keep v1 as fallback. | 1 hr |
| **1c. Harden agent** | Add retry (3x exponential backoff), 30s timeout to `gemini_client.py`. Add `logging` to stderr. Graceful fallback message on failure. | 2 hrs |
| **1d. Wire it together** | Update `simple_agent.py` — load prefs, inject into v2 prompt, record recommendations after run. | 1-2 hrs |
| **1e. Tests** | `tests/test_memory.py` — preference loading, SQLite CRUD, dedup logic. `tests/test_prompt_v2.py` — v2 prompt rendering with preferences. | 2 hrs |
| **1f. Quality measurement** | Add quality logging (event count, source count, exec time) to stderr. Run 1-2 weeks. | 30 min |

**Files**: 4 new, 3 modified, 7 total

```
config/
  preferences.yaml          # NEW: human-editable family preferences

data/
  events.db                 # NEW: SQLite (auto-created, gitignored)

src/agents/
  simple_agent.py           # MODIFY: inject preferences, use v2 prompt
  gemini_client.py          # MODIFY: add retry/timeout/backoff
  memory.py                 # NEW: MemoryManager
  __init__.py               # MODIFY: export MemoryManager

prompts/events/
  hyderabad_v2.yaml         # NEW: optimized prompt

tests/
  test_memory.py            # NEW: unit tests
```

---

### Phase 2: Verification + Feedback Loop (Next Month — IF Measurement Shows Issues)

**Goal**: Improve event accuracy. Enable learning from user feedback.

| Todo | Description | Trigger |
|------|------------|---------|
| **2a. Two-pass verification** | Add 2nd LLM call (no grounding) to verify/filter events. Graceful fallback to Pass 1 if Pass 2 fails. | Quality issues measured |
| **2b. WhatsApp commands** | n8n webhook + command parser (`!exclude`, `!attended`, `!prefs`). Writes to preferences.yaml. | User wants easier pref editing |
| **2c. Feedback ingestion** | WhatsApp reaction handling (❤️/👎). Feedback table in SQLite. | WhatsApp commands working |
| **2d. Python formatter** | Move WhatsApp formatting from LLM to deterministic Python templates. | Formatting inconsistency measured |

---

### Phase 3: Advanced Orchestration (This Quarter)

| Todo | Description |
|------|------------|
| **3a. Function calling** | Gemini tool declarations: `check_preferences()`, `check_history()`. Add `query_with_tools()` to GeminiClient. |
| **3b. LLM preference digest** | Weekly cron generates natural-language summary from feedback data. Inject as `{learned_preferences}`. |
| **3c. Multi-city** | Base prompt template + city overlays. MemoryManager scoped by city. |
| **3d. N8NOutput metadata** | Add `rejected_count`, `verification_status`, `preferences_applied` to JSON. |

---

### Phase 4: Future (Month 6+, If Needed)

- ChromaDB for semantic preference matching (only with 100+ feedback signals)
- Custom source scrapers (BookMyShow API, Eventbrite API) → enables ReAct/Map-Reduce
- Multiple AI providers (Claude, GPT) via BaseLLMClient
- Content type expansion (restaurants, movies)

---

## Part 6: Architecture Diagram (Phase 2 Target)

```
                          ┌─────────────────────┐
                          │     n8n (Docker)     │
                          │   Schedule: 9 AM     │
                          └──────────┬──────────┘
                                     │ SSH
                                     ▼
                          ┌─────────────────────┐
                          │   simple_agent.py    │  ← entry point (thin)
                          └──────────┬──────────┘
                                     │
                    ┌────────────────┼────────────────┐
                    ▼                ▼                 ▼
          ┌──────────────┐ ┌──────────────┐ ┌──────────────┐
          │  Pass 1:     │ │  Pass 2:     │ │ Deterministic│
          │  Search      │ │  Verify +    │ │ Formatter    │
          │  (grounding) │ │  Filter      │ │ (Python)     │
          └──────┬───────┘ └──────┬───────┘ └──────────────┘
                 │                │
                 ▼                ▼
          ┌─────────────────────────────┐
          │     GeminiClient            │
          │  .query_with_search()       │
          │  .query()                   │
          │  .query_with_tools()  [P3]  │
          └─────────────────────────────┘

                     MEMORY
          ┌─────────────────────────────┐
          │      MemoryManager          │
          │  .get_preferences_text()  ──┼──→ config/preferences.yaml
          │  .get_history_context()   ──┼──→ data/events.db (SQLite)
          │  .record_recommendation() ──┼──→ data/events.db
          └─────────────────────────────┘

                     OUTPUT
          ┌─────────────────────────────┐
          │  N8NOutput.print_for_n8n()  │──→ stdout JSON → n8n → WhatsApp
          └─────────────────────────────┘
```

---

## Part 7: Questions for You

These affect the plan — please update or confirm:

1. **Preference editing**: YAML via SSH now, WhatsApp commands in Phase 2? Or do you want a different approach?

2. **What quality problems do you see today?** (irrelevant events? duplicates? dead links? missing events? formatting?) This determines whether we add the verification pass in Phase 1 or wait to measure.

3. **Complexity budget**: Are you comfortable with ~7 file changes in Phase 1 (4 new + 3 modified)?

4. **Pi 5 RAM**: Is your Pi 5 the 4GB or 8GB model? (Affects future ChromaDB feasibility.)

5. **Should the two-pass verification be included in Phase 1?** The council was split — Sonnet says measure first, others say the quality improvement is worth the minimal cost (~$0.001/run extra).
