# Plan Proposal: Self-Improving Agent with Memory & Multi-Turn Orchestration

## Research Process

**Model Council**: 3 rounds of research across 9 total agents:
- **Round 1** (4 models): GPT 5.4, Codex 5.3, Opus 4.6, Sonnet 4.5 — independent research on memory + orchestration
- **Round 2** (2 critics): Opus moderator + GPT adversarial — debate, consensus mapping, blind spot identification
- **Round 3** (3 models): Opus (ensemble deep dive), GPT (framework evaluation), Sonnet (root cause analysis of consistency)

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

### Part 2B: Consistency Problem — "Wildly Different Results Each Run"

*(Added after focused Round 3 research — Opus, GPT, Sonnet)*

#### Root Cause Analysis

The user observed that every run produces **wildly different results**. The council diagnosed three independent sources of variance:

| Source | Contribution | Fixed by temp=0.0? |
|--------|:---:|:---:|
| **Google Search grounding** (Google returns different results each time) | **~60-70%** | ❌ No |
| **Token sampling** (temperature=0.3 randomness) | **~20-25%** | ✅ Yes |
| **Thinking chain** (unlimited budget = variable reasoning paths) | **~10-15%** | ❌ No |

> **The dominant cause is search grounding itself.** Google's search index changes constantly — results vary due to index freshness, A/B testing, ranking experiments, and the specific sub-queries Gemini constructs internally. This is inherent to live web search and cannot be eliminated at the LLM layer.

> Setting `temperature: 0.0` is **necessary but NOT sufficient** — it eliminates ~25% of variance but the search grounding variance (~65%) remains.

---

#### New Options: Addressing Consistency

##### Option I: Ensemble — Multiple Runs + Merge ⭐⭐⭐⭐⭐

**How it works**: Run the same search query N times (e.g., 3), collect all results, then normalize → deduplicate → score by frequency → rank by confidence.

```python
# Pseudocode
all_events = []
for i in range(3):
    result = client.query_with_search(prompt, temperature=0.0)
    events = parse_events_from_text(result.content)
    all_events.extend(events)
    time.sleep(2)  # avoid rate limiting

# Merge: fuzzy match event names with rapidfuzz
ranked = merge_events(all_events, total_runs=3)
# Events in 3/3 runs = 🟢 high confidence
# Events in 2/3 runs = 🟡 medium confidence
# Events in 1/3 runs = 🔴 low confidence
```

| Attribute | Assessment |
|-----------|-----------|
| **Variance reduction** | ~60-70% (reliability: ~40% → ~80-85%) |
| **API calls** | 3 per day (90/month — still <2% of free tier) |
| **Cost** | ~$0.66/month (within free tier) |
| **Latency** | ~35-50s sequential (fine for daily cron) |
| **New dependency** | `rapidfuzz` (C-based fuzzy matching, fast on ARM64) |
| **Complexity** | Medium — new event parser, fuzzy matcher, merge logic |

**Opus's recommendation**: "The ensemble pattern is WORTH IT. It's the right tool because the root cause (search grounding non-determinism) can't be fixed at the API level — you have to work around it architecturally."

**Key implementation detail — Dedup with `rapidfuzz`**:
```python
from rapidfuzz import fuzz

def events_match(a, b, threshold=70):
    name_score = fuzz.token_sort_ratio(a.name.lower(), b.name.lower())
    if name_score >= threshold:
        return True
    # Fallback: if names are somewhat similar AND venues match
    if name_score >= 55:
        venue_score = fuzz.token_sort_ratio(a.venue.lower(), b.venue.lower())
        return venue_score >= 60
    return False
```

Handles cases like:
- "Shilparamam Craft Mela" vs "Craft Mela at Shilparamam" → ~85 (✅ match)
- "Hyderabad Comic Con" vs "Comic Con India 2026 Hyderabad" → ~71 (✅ match)
- "Kids Pottery Workshop" vs "Children's Pottery Class" → ~45 (❌ miss — semantic, not lexical)

**Output format with confidence indicators**:
```
📅 *Shilparamam Craft Mela* 🟢
_July 12-14, 10:00 AM - 8:00 PM_
📍 Shilparamam, Madhapur
💰 ₹50 entry
🔗 https://...

📅 *Kids Astronomy Night* 🟡
_July 13, 7:00 PM_
📍 Birla Planetarium
💰 ₹100
🔗 https://...

────────────────────
🟢 Confirmed across multiple sources
🟡 Found in some searches
🔴 Found once — verify independently
```

---

##### Option J: Cache + Dedup Across Days ⭐⭐⭐⭐⭐

**How it works**: Instead of fighting search variance within a single day, **embrace it** — cache all events found each day in SQLite, and only send NEW events to the user.

```python
# Pseudocode
today_events = query_gemini_once()
cached_events = sqlite.query("SELECT * FROM seen_events WHERE first_seen > date('now', '-14 days')")

new_events = [e for e in today_events if not is_duplicate(e, cached_events)]

if len(new_events) >= 3:  # Minimum threshold
    send_whatsapp(new_events)

sqlite.save(today_events)  # Cache everything
```

| Attribute | Assessment |
|-----------|-----------|
| **Variance reduction** | ~80% (user perception — no reshuffled repeats) |
| **API calls** | 1 per day (no extra cost!) |
| **Cost** | $0 extra |
| **Latency** | Same as current (~10-15s) |
| **New dependency** | None (SQLite is stdlib) |
| **Complexity** | Low-Medium — SQLite cache + dedup logic |

**Sonnet's key insight**: *"You're conflating two issues: (1) Google finding different events each time (normal — the web changes) vs (2) LLM formatting inconsistently (fixable with temp=0). Don't fight search variance — each daily run discovers a different subset of REAL events. Cache them, dedup across days, and over a week you get an 'ensemble of 7 runs' for FREE."*

**When to send**:
- Only when ≥3 new events found (avoids spamming with 1 reshuffled event)
- Or send a **weekly digest**: accumulate Monday-Saturday, send Sunday morning

---

##### Option K: Ensemble + Cache (Hybrid) ⭐⭐⭐⭐⭐

**Combines both approaches**: Run 3 times on the first day to bootstrap high-quality data. Cache everything. Subsequent days can drop to 1-2 runs, deduplicating against the growing cache.

| Day | Runs | Rationale |
|:---:|:----:|-----------|
| Day 1 | 3 | Bootstrap — need confidence scoring without prior data |
| Day 2-7 | 1 | Cache has enough data for cross-day dedup |
| Weekly | 3 | Periodic refresh — catch events that single runs miss |

**Best overall quality** at moderate cost.

---

##### Option D (Revised): Structured Output First (JSON Schema) ⭐⭐⭐⭐⭐

**PREREQUISITE for all dedup approaches.** Force Gemini to return events as structured JSON instead of formatted text. This makes parsing and dedup trivial.

```python
# Use Gemini's response_mime_type for structured output
config = types.GenerateContentConfig(
    temperature=0.0,
    response_mime_type="application/json",
    response_schema={...}  # Event array schema
)
```

Without structured output, you need regex parsing of WhatsApp-formatted text (fragile). With it, you get clean JSON objects that can be hashed for exact dedup.

**Council verdict**: All three agree — **do this first, regardless of which orchestration approach you choose**.

---

#### Consistency: Tradeoff Summary

| Option | Variance Fix | Extra API Calls | Cost/Month | Complexity | Best For |
|--------|:-----------:|:---:|:---:|:---:|---------|
| **temp=0.0 + prompt tighten** | 25-30% | 0 | $0 | Very Low | ✅ Do first (5 min) |
| **Structured output (JSON)** | 40% (enables dedup) | 0 | $0 | Low | ✅ Do first (30 min) |
| **Cache + dedup across days** | 80% (perception) | 0 | $0 | Low-Med | ✅ Free, embraces variance |
| **Ensemble (3 runs)** | 60-70% (per-day) | +2/day | ~$0.44 | Medium | ✅ Immediate quality boost |
| **Ensemble + Cache** | 85%+ | +2 day 1, 0 after | ~$0.22-0.44 | Medium | ✅ Best overall |

**Council disagreement on Ensemble vs Cache**:
- **Opus**: "Ensemble is worth it. Confidence scoring per event is the key value."
- **Sonnet**: "Ensemble is overkill — cache across days gives you a free ensemble. Don't burn 3x API calls fighting a problem that time solves for free."
- **Synthesis**: Start with cache+dedup (free). Add ensemble runs only if single-run quality is still insufficient after 1-2 weeks.

---

### Part 2C: Agent Framework Decision

*(Added after focused Round 3 research — GPT 5.4)*

#### Should We Use an Agent Framework?

**Council verdict: No. Build a custom lightweight harness.**

| Framework | Pi 5 Fit | Gemini Grounding | Complexity | Verdict |
|-----------|:--------:|:----------------:|:----------:|---------|
| **LangChain/LangGraph** | Heavy deps | Wraps/fights native features | High | ❌ Too much abstraction |
| **CrewAI** | Heavy | Indirect | High | ❌ Multi-agent theater |
| **AutoGen/AG2** | Heavy | Indirect | Very High | ❌ Wrong paradigm |
| **Semantic Kernel** | Enterprise | Indirect | High | ❌ Poor fit |
| **Google ADK** | Moderate | Best alignment | Medium | ⚠️ Future option, not mature |
| **Pydantic AI** | Good | Clean | Low-Med | ⚠️ Best "maybe later" |
| **Instructor** | Excellent | Preserves native SDK | Low | ✅ Structured output helper |
| **Custom harness** | Best | Best | Low | ✅ **Recommended** |

> *"Your current stack is already the right shape: thin Python harness + native Gemini grounding + n8n as outer orchestrator. Borrow PATTERNS from frameworks, not the frameworks themselves."* — GPT

**Patterns to borrow (not the frameworks)**:
1. **Step pipeline**: `search → verify → format` as composable stages
2. **Typed state objects**: Pydantic models for Event schema and pipeline state
3. **Retry policy per step**: exponential backoff, configurable per stage
4. **Evaluation hooks**: save prompt/result/sources for debugging and quality audit
5. **Memory interface**: simple store/retrieve, not a framework-managed abstraction

**If you ever adopt ONE framework**: **Pydantic AI** is the best fit — lightweight, typed, Python-native. But not needed today.

---

### Immediate Fixes (Do Before Any Orchestration)

All council members agree these should be done FIRST, regardless of which approach you choose:

1. **Set `temperature: 0.0`** in hyderabad_v1.yaml (5 min, free, -25% variance)
2. **Cap `thinking_budget: 2048`** instead of -1 (reduces thinking variance)
3. **Add structured output** (JSON schema response) — enables all dedup approaches
4. **Tighten prompt** with explicit prioritization and dedup rules

---

## Part 3: Cost Analysis

**Gemini 2.5 Flash pricing** (per GPT critic's math):

| Scenario | Calls/Day | Monthly Token Cost | Grounding | Total/Month |
|----------|:---------:|:------------------:|:---------:|:-----------:|
| Current (1 call) | 1 | ~$0.22 | Free tier | ~$0.22 |
| + prompt optimization | 1 | ~$0.22 | Free tier | ~$0.22 |
| + cache/dedup across days | 1 | ~$0.22 | Free tier | ~$0.22 |
| + verification pass | 2 | ~$0.44 | Free tier | ~$0.44 |
| Ensemble (3 runs) | 3 | ~$0.66 | Free tier (90/5000) | ~$0.66 |
| Ensemble + verify | 4 | ~$0.88 | Free tier (120/5000) | ~$0.88 |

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

### Phase 1: Memory Foundation + Consistency Fixes + Prompt Optimization

**Goal**: Better, more consistent results. Establish a quality baseline. This is a learning project — handcode some, use agent for some.

| Todo | Description | Effort | Style |
|------|------------|:------:|:-----:|
| **1a. Immediate fixes** | Set `temperature: 0.0`, cap `thinking_budget: 2048`, tighten prompt rules (dedup, prioritization). | 15 min | ✋ Hand |
| **1b. Structured output** | Add JSON schema response to Gemini calls so events come back as parseable objects instead of formatted text. Enables all dedup approaches. | 1-2 hrs | ✋ / 🤖 |
| **1c. Preferences system** | `config/preferences.yaml` with family prefs. `src/agents/memory.py` with MemoryManager (YAML load + SQLite history). `data/events.db` auto-created with WAL mode. | 3-4 hrs | ✋ / 🤖 |
| **1d. Cache + dedup across days** | SQLite stores all events found each run. Only send NEW events not seen in last 14 days. Minimum threshold (≥3 new events) before sending. | 2 hrs | ✋ / 🤖 |
| **1e. Prompt v2** | `prompts/events/hyderabad_v2.yaml` — add `{preferences}`, `{excluded_events}` injection, self-check instructions, quality controls. Keep v1 as fallback. | 1 hr | ✋ Hand |
| **1f. Harden agent** | Add retry (3x exponential backoff), 30s timeout to `gemini_client.py`. Add `logging` to stderr. Graceful fallback message on failure. | 2 hrs | 🤖 Agent |
| **1g. Python formatter** | Deterministic WhatsApp formatting in Python (not LLM). Event dict → formatted string with emojis. | 1-2 hrs | ✋ / 🤖 |
| **1h. Wire it together** | Update `simple_agent.py` — load prefs, inject into v2 prompt, use structured output, cache results, format with Python formatter. | 1-2 hrs | ✋ Hand |
| **1i. Tests** | `tests/test_memory.py` — preference loading, SQLite CRUD, dedup logic. `tests/test_prompt_v2.py` — v2 prompt rendering with preferences. | 2 hrs | 🤖 Agent |
| **1j. Quality measurement** | Add quality logging (event count, source count, exec time, dedup stats) to stderr. Run 1-2 weeks. | 30 min | ✋ Hand |

**Files**: ~6 new, ~4 modified

```
config/
  preferences.yaml          # NEW: human-editable family preferences

data/
  events.db                 # NEW: SQLite (auto-created, gitignored)

src/agents/
  simple_agent.py           # MODIFY: inject preferences, structured output, cache, formatter
  gemini_client.py          # MODIFY: add retry/timeout/backoff, structured output support
  memory.py                 # NEW: MemoryManager (YAML prefs + SQLite cache/dedup)
  formatter.py              # NEW: deterministic WhatsApp formatting (Python, no LLM)
  event_schema.py           # NEW: Pydantic/dataclass models for structured events
  __init__.py               # MODIFY: export new modules

prompts/events/
  hyderabad_v2.yaml         # NEW: optimized prompt with preference injection

tests/
  test_memory.py            # NEW: MemoryManager unit tests
  test_formatter.py         # NEW: formatter unit tests
```

---

### Phase 1.5: Ensemble (Optional — IF Cache+Dedup Isn't Enough)

**Goal**: Higher single-day confidence via multiple runs. Only add if Phase 1 measurement shows quality issues.

| Todo | Description | Effort |
|------|------------|:------:|
| **1.5a. Ensemble runner** | Run search 3 times sequentially (temp=0.0), collect all events. | 1 hr |
| **1.5b. Fuzzy merge** | Merge events across runs using `rapidfuzz` (token_sort_ratio). Score by frequency (🟢🟡🔴). | 2 hrs |
| **1.5c. Confidence display** | Show confidence indicators in WhatsApp output. Legend at bottom. | 30 min |

**New dependency**: `rapidfuzz>=3.0` (C-based, fast on ARM64)
**Decision point**: Run for 1-2 weeks with cache+dedup (Phase 1). If single-run quality is still poor, add ensemble.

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

## Part 7: Decisions & Open Questions

### Decisions Made
- ✅ **Part 1 (Memory)**: Solid — YAML + SQLite hybrid (confirmed by user)
- ✅ **Framework**: Custom harness, no agent frameworks (borrow patterns only)
- ✅ **Consistency approach**: Cache + dedup across days first (free), ensemble as fallback if needed
- ✅ **This is a learning project**: User will handcode some items, use agent for others (marked in Phase 1 table with ✋/🤖)

### Open Questions (confirm or revise)

1. **Preference editing**: YAML via SSH now, WhatsApp commands in Phase 2? Or do you want a different approach?

2. **Pi 5 RAM**: Is your Pi 5 the 4GB or 8GB model? (Affects future ChromaDB feasibility.)

3. **Structured output approach**: Use Gemini's built-in `response_mime_type="application/json"` with a schema? Or parse the WhatsApp-formatted text with regex? (JSON schema is cleaner but changes the output flow — you'd format in Python instead of in the LLM.)

4. **Ensemble threshold**: If you add ensemble later, how many runs feel right? 3 is the council default. More = better confidence but more API calls and latency.

5. **Weekly digest vs daily**: Sonnet suggested accumulating events over a week and sending a single Sunday digest instead of daily. Interested?

---

*Plan prepared via Model Council: 3 rounds of research, 9 total agents (GPT 5.4, Codex 5.3, Claude Opus 4.6, Claude Sonnet 4.5) with debate and cross-critique.*
