import { describe, it, expect } from 'vitest';
import { normalize, dedupe, filterItems, rank, mapModule, quietDay, historicalBackfill, templatedLessons } from '../scripts/daily/pipeline';
import { normalizeDailyLessonModules, preserveSourceProvenance } from '../scripts/daily/curate';
import type { RawItem, SourcesConfig } from '../scripts/daily/types';

const cfg: SourcesConfig = {
  window_hours: 100000,
  candidate_cap: 10,
  per_source_cap: 8,
  min_relevance: 1,
  recency_half_life_hours: 24,
  max_lessons: 6,
  model: 'x',
  voice: 'x',
  allowlist: ['kv cache', 'rag', 'agent', 'quantization', 'prompt injection'],
  feeds: [],
};

const mk = (over: Partial<RawItem>): RawItem => ({ title: 't', url: 'https://e.com/a', source: 'S', ...over });

describe('normalize + dedupe', () => {
  it('drops short/invalid and dedupes by url', () => {
    const items = normalize([
      mk({ title: 'A real KV cache article', url: 'https://e.com/x' }),
      mk({ title: 'A real KV cache article', url: 'https://e.com/x?utm=1' }), // dupe (querystring stripped)
      mk({ title: 'short', url: 'https://e.com/y' }), // too short
      mk({ title: 'no protocol', url: 'ftp://e.com/z' }), // bad url
    ]);
    const out = dedupe(items);
    expect(out).toHaveLength(1);
    expect(out[0].url).toContain('/x');
  });
  it('keeps direct repository provenance over a discussion linking to the same repository', () => {
    const url = 'https://github.com/PrimeIntellect-ai/prime-agent';
    const out = dedupe([
      mk({ title: 'Prime Agent: A Self-Improving RLM Agent', url, source: 'Hacker News', sourceType: 'discussion' }),
      mk({ title: 'PrimeIntellect-ai/prime-agent', url, source: 'GitHub · recently active', sourceType: 'repository' }),
    ]);
    expect(out).toEqual([
      expect.objectContaining({ title: 'PrimeIntellect-ai/prime-agent', sourceType: 'repository' }),
    ]);
  });
});

describe('filter', () => {
  it('keeps only items with allowlist hits', () => {
    const items = [mk({ title: 'New KV cache trick' }), mk({ title: 'Unrelated cooking blog' })];
    const out = filterItems(items, cfg);
    expect(out).toHaveLength(1);
  });

  it('rejects generic agent and LLM mentions without an engineering-specific hit', () => {
    const items = [
      mk({ title: 'An LLM rewrite of a terminal effect', url: 'https://e.com/rewrite' }),
      mk({ title: 'An agent with checkpoint recovery', url: 'https://e.com/checkpoint' }),
    ];
    const out = filterItems(items, { ...cfg, allowlist: ['llm', 'agent', 'checkpoint'] });
    expect(out.map((item) => item.url)).toEqual(['https://e.com/checkpoint']);
  });

  it('uses word boundaries while preserving explicit stems', () => {
    const items = [
      mk({ title: 'AI rages against flaky tests', url: 'https://e.com/rages' }),
      mk({ title: 'Fine-tuning a reranker by distillation', url: 'https://e.com/training' }),
    ];
    const out = filterItems(items, {
      ...cfg,
      allowlist: ['rag', 'fine-tun*', 'rerank*', 'distill*'],
    });
    expect(out.map((item) => item.url)).toEqual(['https://e.com/training']);
  });
});

describe('rank', () => {
  it('returns scored items sorted desc and capped', () => {
    const items = Array.from({ length: 20 }, (_, i) => mk({ title: `agent rag item ${i}`, url: `https://e.com/${i}`, signals: { points: i } }));
    const out = rank(items, cfg, () => 1);
    expect(out.length).toBeLessThanOrEqual(cfg.candidate_cap);
    for (let i = 1; i < out.length; i++) expect(out[i - 1].score).toBeGreaterThanOrEqual(out[i].score);
  });

  it('gives specific engineering terms more relevance weight than generic agent hits', () => {
    const out = rank(
      [
        mk({ title: 'An agent release', url: 'https://e.com/generic' }),
        mk({ title: 'A GraphRAG release', url: 'https://e.com/specific' }),
      ],
      { ...cfg, allowlist: ['agent', 'graphrag'] },
      () => 1,
    );
    expect(out[0].url).toBe('https://e.com/specific');
  });
});

describe('mapModule', () => {
  it('maps a KV-cache item to the inference module', () => {
    expect(mapModule(mk({ title: 'vLLM KV cache + PagedAttention update' })).module).toBe('inference-internals-performance');
  });
  it('maps a prompt-injection item to the production-ops module', () => {
    expect(mapModule(mk({ title: 'A new prompt injection attack' })).module).toBe('production-ops-cost-safety-multitenancy');
  });
  it('maps MCP items to the capabilities module', () => {
    expect(mapModule(mk({ title: 'MCP agent interoperability' })).module).toBe('tools-skills-plugins-mcp');
  });
  it('maps checkpoint items to state and durability', () => {
    expect(mapModule(mk({ title: 'Agent checkpoint recovery' })).module).toBe('state-memory-durable-workflows');
  });
  it('maps LangGraph items to graph engineering', () => {
    expect(mapModule(mk({ title: 'LangGraph parallel workers and state graph' })).module).toBe('graph-workflow-engineering');
  });
  it('maps chief and delegation items to graph engineering', () => {
    expect(mapModule(mk({ title: 'Chief coordinator and worker thread delegation' })).module).toBe('graph-workflow-engineering');
  });
  it('maps spec-driven agent items to the specification module', () => {
    expect(mapModule(mk({ title: 'Spec-driven agent engineering' })).module).toBe('spec-driven-agent-engineering');
  });
  it('maps agent memory items to state and durability', () => {
    expect(mapModule(mk({ title: 'Agent memory patterns' })).module).toBe('state-memory-durable-workflows');
  });
  it('maps named memory methods to state and durability', () => {
    expect(mapModule(mk({ title: 'Mem0 adds episodic memory consolidation' })).module).toBe('state-memory-durable-workflows');
  });
  it('maps GraphRAG items to retrieval', () => {
    expect(mapModule(mk({ title: 'Microsoft GraphRAG global search update' })).module).toBe('rag-retrieval');
  });
  it('maps Prime-Agent and agent harnesses to loop engineering', () => {
    expect(mapModule(mk({ title: 'Prime-Agent updates its agent harness' })).module).toBe('agent-control-routing-degradation');
  });
  it('keeps drift and regression items in evaluation and observability', () => {
    expect(mapModule(mk({ title: 'Context drift and regressions' })).module).toBe('eval-observability');
  });
  it('does not match agent spec inside speculative', () => {
    expect(mapModule(mk({ title: 'Agent speculative decoding' })).module).toBe('model-efficiency-compression');
  });
  it('matches common plural keyword forms', () => {
    expect(mapModule(mk({ title: 'Agent checkpoints improve recovery' })).module).toBe('state-memory-durable-workflows');
    expect(mapModule(mk({ title: 'Agent memories improve continuity' })).module).toBe('state-memory-durable-workflows');
  });
  it('does not interpret unrelated words as plural RAG', () => {
    expect(mapModule(mk({ title: 'AI rages against flaky tests' })).module).not.toBe('rag-retrieval');
  });
  it('matches y-to-ies keyword inflections', () => {
    expect(mapModule(mk({ title: 'Retries with exponential backoff' })).module).toBe('agent-control-routing-degradation');
    expect(mapModule(mk({ title: 'Tail latencies in production inference' })).module).toBe('inference-internals-performance');
    expect(mapModule(mk({ title: 'Long-term memories for assistants' })).module).toBe('state-memory-durable-workflows');
  });
  it('keeps the unnumbered fundamentals primer out of daily routing', () => {
    expect(mapModule(mk({ title: 'A general introduction with no curriculum keywords' })).module).toBe('foundations-prompts-to-harnesses');
  });
});

describe('schema-valid outputs', () => {
  it('quietDay validates', () => {
    const e = quietDay('2026-06-25');
    expect(e.curationFlag).toBe('quiet-day');
    expect(e.lessons.length).toBeGreaterThanOrEqual(1);
  });
  it('historicalBackfill is explicit and deterministic', () => {
    const generatedAt = '2026-08-13T00:00:00.000Z';
    const entry = historicalBackfill('2026-06-26', generatedAt);
    expect(entry.date).toBe('2026-06-26');
    expect(entry.generatedAt).toBe(generatedAt);
    expect(entry.curationFlag).toBe('historical-backfill');
    expect(entry.sourcesUsed).toEqual([]);
    expect(entry.lessons[0].summaryBullets.join(' ')).toContain('not relabeled');
  });
  it('templatedLessons produce >=2 bullets and a valid module', () => {
    const ranked = rank([mk({ title: 'agent rag retrieval reranking', text: 'A. B sentence here that is long enough. C is another long sentence.' })], cfg, () => 1);
    const lessons = templatedLessons(ranked, cfg);
    expect(lessons[0].summaryBullets.length).toBeGreaterThanOrEqual(2);
    expect(lessons[0].sourceLinks[0].url).toMatch(/^https?:\/\//);
  });
  it('removes the unnumbered primer from curated secondary routing', () => {
    const lesson = templatedLessons(
      rank([mk({ title: 'agent rag retrieval reranking' })], cfg, () => 1),
      cfg,
    )[0];
    lesson.secondaryModules = ['agent-engineering-fundamentals', 'rag-retrieval'];
    expect(normalizeDailyLessonModules(lesson)?.secondaryModules).toEqual(['rag-retrieval']);
  });
  it('rejects invented links and restores candidate-owned provenance fields', () => {
    const ranked = rank([
      mk({
        title: 'PrimeIntellect-ai/prime-agent',
        url: 'https://github.com/PrimeIntellect-ai/prime-agent',
        source: 'GitHub · recently active',
        sourceType: 'repository',
      }),
    ], { ...cfg, allowlist: ['prime-agent'] }, () => 1);
    const lesson = templatedLessons(ranked, cfg)[0];
    lesson.sourceLinks[0] = {
      title: 'Model-written title',
      url: ranked[0].url,
      source: 'Model-written source',
      type: 'article',
    };
    expect(preserveSourceProvenance(lesson, ranked)?.sourceLinks[0]).toEqual({
      title: 'PrimeIntellect-ai/prime-agent',
      url: 'https://github.com/PrimeIntellect-ai/prime-agent',
      source: 'GitHub · recently active',
      type: 'repository',
      publishedAt: undefined,
    });
    lesson.sourceLinks[0].url = 'https://example.com/invented';
    expect(preserveSourceProvenance(lesson, ranked)).toBeNull();
  });
  it('attributes deterministic repository-description bullets', () => {
    const lessons = templatedLessons(rank([
      mk({
        title: 'A repository about agent memory',
        text: 'This repository claims a new memory method. It provides a reference implementation for agents.',
        sourceType: 'repository',
      }),
    ], { ...cfg, allowlist: ['agent'] }, () => 1), cfg);
    expect(lessons[0].summaryBullets.every((bullet) => bullet.startsWith('Repository description:'))).toBe(true);
  });
  it('keeps a single attributed repository-description sentence', () => {
    const lessons = templatedLessons(rank([
      mk({
        title: 'A repository about GraphRAG',
        text: 'This repository describes a GraphRAG implementation.',
        sourceType: 'repository',
      }),
    ], { ...cfg, allowlist: ['rag'] }, () => 1), cfg);
    expect(lessons[0].summaryBullets[0]).toBe('Repository description: This repository describes a GraphRAG implementation.');
  });
});
