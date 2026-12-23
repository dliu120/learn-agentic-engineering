import { cssColor, svgEl } from '@/lib/motion';
import { mountStepper } from './stepper';

interface StepSpec {
  label: string;
  caption: string;
  activeNodes: string[];
  activeEdges: string[];
  warnNodes?: string[];
  goodNodes?: string[];
  showStatus?: boolean;
  showReport?: boolean;
}

const STEPS: StepSpec[] = [
  {
    label: 'Ask',
    caption: 'A compound ask arrives at Chief tagged with an explicit ask ID (for example, [a3]) so the owner’s exact words can be forwarded untouched.',
    activeNodes: ['owner', 'chief'],
    activeEdges: ['owner-chief'],
  },
  {
    label: 'Delegate',
    caption: 'Chief holds only routing tools—no shell or file edits. It dispatches independent subtasks in parallel with verbatim ask ID and target scope, then ends its turn.',
    activeNodes: ['chief', 'workerA', 'workerB', 'workerC'],
    activeEdges: ['chief-a', 'chief-b', 'chief-c'],
  },
  {
    label: 'Isolate',
    caption: 'Each worker runs in its own context and workspace. Noisy tool logs stay out of Chief; Worker B pauses on a human approval boundary instead of guessing.',
    activeNodes: ['workerA', 'workerC'],
    warnNodes: ['workerB'],
    activeEdges: [],
    showStatus: true,
  },
  {
    label: 'Wake',
    caption: 'Chief never polls. Workers send asynchronous structured reports (done, blocked, exhausted, or failed) that wake Chief when there is something to report.',
    activeNodes: ['chief'],
    warnNodes: ['workerB'],
    goodNodes: ['workerA', 'workerC'],
    activeEdges: ['report-a', 'report-b', 'report-c'],
    showStatus: true,
    showReport: true,
  },
  {
    label: 'Synthesize',
    caption: 'Chief delivers a brief summary with links to each worker thread, surfaces Worker B’s approval directly to the owner, and never answers a worker’s question itself.',
    activeNodes: ['owner', 'chief'],
    warnNodes: ['workerB'],
    goodNodes: ['workerA', 'workerC'],
    activeEdges: ['chief-owner', 'owner-b'],
    showStatus: true,
    showReport: true,
  },
];

export function init(root: HTMLElement, { reduced }: { reduced: boolean }): void {
  const narrow = root.clientWidth < 640;
  const W = narrow ? 300 : 640;
  const H = narrow ? 556 : 386;

  const accent = cssColor('--accent');
  const accentFill = cssColor('--accent', 0.14);
  const warn = cssColor('--signal-warn');
  const warnFill = cssColor('--signal-warn', 0.14);
  const good = cssColor('--signal-good');
  const goodFill = cssColor('--signal-good', 0.14);
  const surface = cssColor('--surface');
  const surface2 = cssColor('--surface-2');
  const border = cssColor('--border');
  const text = cssColor('--text');
  const muted = cssColor('--text-muted');
  const faint = cssColor('--text-faint');

  const stage = document.createElement('div');
  stage.className = 'w-full';

  const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'w-full', role: 'img' });
  svg.setAttribute(
    'aria-label',
    'Diagram showing an owner sending a tagged ask to a routing-only Chief, which delegates parallel work to isolated worker threads and an orchestrator thread. Workers execute in isolation, wake Chief asynchronously with done or blocked statuses, and Chief summarizes outcomes while escalating approvals to the owner.',
  );

  // Arrow markers
  const defs = svgEl('defs');
  const mkMarker = (id: string, color: string) => {
    const marker = svgEl('marker', {
      id,
      viewBox: '0 0 10 10',
      refX: 8,
      refY: 5,
      markerWidth: 6,
      markerHeight: 6,
      orient: 'auto-start-reverse',
    });
    marker.append(svgEl('path', { d: 'M 0 1.5 L 8.5 5 L 0 8.5 z', fill: color }));
    return marker;
  };
  defs.append(
    mkMarker('cd-arr-faint', faint),
    mkMarker('cd-arr-accent', accent),
    mkMarker('cd-arr-good', good),
    mkMarker('cd-arr-warn', warn),
  );
  svg.append(defs);

  type NodeBox = {
    id: string;
    x: number;
    y: number;
    w: number;
    h: number;
    title: string;
    sub: string;
    status?: string;
    dashed?: boolean;
  };

  const nodeSpecs: NodeBox[] = narrow
    ? [
        { id: 'owner', x: 150, y: 38, w: 224, h: 46, title: 'Owner', sub: 'ask [a3] · approves blockers' },
        { id: 'chief', x: 150, y: 126, w: 248, h: 60, title: 'Chief (routing only)', sub: 'no shell or file tools', dashed: true },
        { id: 'workerA', x: 164, y: 240, w: 220, h: 64, title: 'Worker A · code', sub: 'branch A · full tools', status: 'done' },
        { id: 'workerB', x: 164, y: 332, w: 220, h: 64, title: 'Worker B · deploy', sub: 'branch B · full tools', status: 'blocked: owner' },
        { id: 'workerC', x: 164, y: 424, w: 220, h: 64, title: 'Orchestrator C', sub: 'nested workers + review', status: 'done' },
      ]
    : [
        { id: 'owner', x: 320, y: 42, w: 204, h: 48, title: 'Owner', sub: 'ask [a3] · approves blockers' },
        { id: 'chief', x: 320, y: 134, w: 248, h: 60, title: 'Chief (routing only)', sub: 'route · track · summarize', dashed: true },
        { id: 'workerA', x: 118, y: 274, w: 176, h: 74, title: 'Worker A · code', sub: 'worktree A · full tools', status: 'done' },
        { id: 'workerB', x: 320, y: 274, w: 176, h: 74, title: 'Worker B · deploy', sub: 'worktree B · full tools', status: 'blocked: owner' },
        { id: 'workerC', x: 522, y: 274, w: 176, h: 74, title: 'Orchestrator C', sub: 'nested workers + review', status: 'done' },
      ];

  const edgeSpecs: { id: string; d: string; dashed?: boolean; markerTone?: 'accent' | 'good' | 'warn'; isReport?: boolean; isEscalation?: boolean }[] = narrow
    ? [
        { id: 'owner-chief', d: 'M 140 61 L 140 96', markerTone: 'accent' },
        { id: 'chief-owner', d: 'M 160 96 L 160 61', markerTone: 'accent' },
        { id: 'chief-a', d: 'M 36 156 L 36 240 L 54 240', markerTone: 'accent' },
        { id: 'chief-b', d: 'M 36 156 L 36 332 L 54 332', markerTone: 'accent' },
        { id: 'chief-c', d: 'M 36 156 L 36 424 L 54 424', markerTone: 'accent' },
        { id: 'report-a', d: 'M 274 240 L 286 240 L 286 126 L 274 126', dashed: true, markerTone: 'good', isReport: true },
        { id: 'report-b', d: 'M 274 332 L 286 332 L 286 134 L 274 134', dashed: true, markerTone: 'warn', isReport: true },
        { id: 'report-c', d: 'M 274 424 L 286 424 L 286 142 L 274 142', dashed: true, markerTone: 'good', isReport: true },
        { id: 'owner-b', d: 'M 38 38 L 16 38 L 16 346 L 54 346', dashed: true, markerTone: 'warn', isEscalation: true },
      ]
    : [
        { id: 'owner-chief', d: 'M 306 66 L 306 104', markerTone: 'accent' },
        { id: 'chief-owner', d: 'M 334 104 L 334 66', markerTone: 'accent' },
        { id: 'chief-a', d: 'M 244 164 L 110 237', markerTone: 'accent' },
        { id: 'chief-b', d: 'M 312 164 L 312 237', markerTone: 'accent' },
        { id: 'chief-c', d: 'M 396 164 L 514 237', markerTone: 'accent' },
        { id: 'report-a', d: 'M 128 237 L 262 164', dashed: true, markerTone: 'good', isReport: true },
        { id: 'report-b', d: 'M 328 237 L 328 164', dashed: true, markerTone: 'warn', isReport: true },
        { id: 'report-c', d: 'M 532 237 L 414 164', dashed: true, markerTone: 'good', isReport: true },
        { id: 'owner-b', d: 'M 218 42 L 16 42 L 16 326 L 320 326 L 320 311', dashed: true, markerTone: 'warn', isEscalation: true },
      ];

  const edgeEls: Record<string, { path: SVGPathElement; spec: (typeof edgeSpecs)[number] }> = {};
  edgeSpecs.forEach((spec) => {
    const path = svgEl('path', {
      d: spec.d,
      fill: 'none',
      stroke: faint,
      'stroke-width': 1.5,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      ...(spec.dashed ? { 'stroke-dasharray': '5 4' } : {}),
      'marker-end': 'url(#cd-arr-faint)',
    });
    svg.append(path);
    edgeEls[spec.id] = { path, spec };
  });

  // Annotations
  const addText = (x: number, y: number, content: string, anchor = 'middle', color = faint, size = 10, mono = true) => {
    const t = svgEl('text', {
      x,
      y,
      'text-anchor': anchor,
      fill: color,
      'font-size': size,
      'font-family': mono ? 'Geist Mono, monospace' : 'Geist, sans-serif',
    });
    t.textContent = content;
    svg.append(t);
    return t;
  };

  if (!narrow) {
    addText(296, 89, 'ask [a3]', 'end', faint, 10);
    addText(344, 89, 'summary + links', 'start', faint, 10);
    addText(458, 132, 'no shell / file tools', 'start', muted, 10);
    addText(458, 146, 'async wake · never poll', 'start', faint, 10);
    addText(320, 360, 'isolation boundary: noisy tool output stays inside worker threads', 'middle', faint, 10.5);
  } else {
    addText(150, 502, 'no polling · async wake on report', 'middle', faint, 10);
    addText(150, 520, 'isolated context + worktree per worker', 'middle', faint, 10);
  }

  // Draw nodes
  const nodeEls: Record<string, { rect: SVGRectElement; statusGroup?: SVGGElement; statusRect?: SVGRectElement; statusText?: SVGTextElement }> = {};
  nodeSpecs.forEach((n) => {
    const g = svgEl('g', { transform: `translate(${n.x} ${n.y})` });
    const rect = svgEl('rect', {
      x: -n.w / 2,
      y: -n.h / 2,
      width: n.w,
      height: n.h,
      rx: 6,
      fill: surface,
      stroke: border,
      'stroke-width': 1.5,
      ...(n.dashed ? { 'stroke-dasharray': '5 3' } : {}),
    });
    const title = svgEl('text', {
      'text-anchor': 'middle',
      y: n.status ? -n.h / 2 + 19 : -4,
      fill: text,
      'font-size': 12.5,
      'font-weight': 600,
      'font-family': 'Geist, sans-serif',
    });
    title.textContent = n.title;
    const sub = svgEl('text', {
      'text-anchor': 'middle',
      y: n.status ? -n.h / 2 + 33 : 13,
      fill: muted,
      'font-size': 10.5,
      'font-family': 'Geist Mono, monospace',
    });
    sub.textContent = n.sub;
    g.append(rect, title, sub);

    if (n.status) {
      const sg = svgEl('g', { transform: `translate(0 ${n.h / 2 - 13})`, opacity: 0 });
      const pillW = n.id === 'workerB' ? 114 : 56;
      const sr = svgEl('rect', {
        x: -pillW / 2,
        y: -9,
        width: pillW,
        height: 18,
        rx: 9,
        fill: surface2,
        stroke: border,
        'stroke-width': 1,
      });
      const st = svgEl('text', {
        'text-anchor': 'middle',
        dy: '0.34em',
        fill: muted,
        'font-size': 9.5,
        'font-weight': 600,
        'font-family': 'Geist Mono, monospace',
      });
      st.textContent = n.status;
      sg.append(sr, st);
      g.append(sg);
      nodeEls[n.id] = { rect, statusGroup: sg, statusRect: sr, statusText: st };
    } else {
      nodeEls[n.id] = { rect };
    }
    svg.append(g);
  });

  stage.append(svg);
  root.append(stage);

  mountStepper(root, stage, {
    reduced,
    loop: false,
    steps: STEPS.map((s) => ({ label: s.label, caption: s.caption })),
    onStep: (idx) => {
      const step = STEPS[idx];
      const active = new Set(step.activeNodes);
      const warns = new Set(step.warnNodes ?? []);
      const goods = new Set(step.goodNodes ?? []);
      const edgesOn = new Set(step.activeEdges);

      Object.entries(nodeEls).forEach(([id, el]) => {
        if (warns.has(id)) {
          el.rect.setAttribute('fill', warnFill);
          el.rect.setAttribute('stroke', warn);
          el.rect.setAttribute('stroke-width', '2.25');
        } else if (goods.has(id)) {
          el.rect.setAttribute('fill', goodFill);
          el.rect.setAttribute('stroke', good);
          el.rect.setAttribute('stroke-width', '2.25');
        } else if (active.has(id)) {
          el.rect.setAttribute('fill', accentFill);
          el.rect.setAttribute('stroke', accent);
          el.rect.setAttribute('stroke-width', '2.25');
        } else {
          el.rect.setAttribute('fill', surface);
          el.rect.setAttribute('stroke', border);
          el.rect.setAttribute('stroke-width', '1.5');
        }

        if (el.statusGroup && el.statusRect && el.statusText) {
          el.statusGroup.setAttribute('opacity', step.showStatus ? '1' : '0');
          if (id === 'workerB') {
            el.statusRect.setAttribute('fill', warnFill);
            el.statusRect.setAttribute('stroke', warn);
            el.statusText.setAttribute('fill', warn);
          } else {
            el.statusRect.setAttribute('fill', goods.has(id) ? goodFill : surface2);
            el.statusRect.setAttribute('stroke', goods.has(id) ? good : border);
            el.statusText.setAttribute('fill', goods.has(id) ? good : muted);
          }
        }
      });

      Object.entries(edgeEls).forEach(([id, { path, spec }]) => {
        const on = edgesOn.has(id);
        const visible = spec.isEscalation ? on : !spec.isReport || step.showReport || on;
        path.setAttribute('opacity', visible ? (on ? '1' : '0.4') : '0');
        if (on) {
          const color =
            spec.markerTone === 'good' ? good : spec.markerTone === 'warn' ? warn : accent;
          const marker =
            spec.markerTone === 'good'
              ? 'url(#cd-arr-good)'
              : spec.markerTone === 'warn'
                ? 'url(#cd-arr-warn)'
                : 'url(#cd-arr-accent)';
          path.setAttribute('stroke', color);
          path.setAttribute('stroke-width', '2.4');
          path.setAttribute('marker-end', marker);
        } else {
          path.setAttribute('stroke', faint);
          path.setAttribute('stroke-width', '1.4');
          path.setAttribute('marker-end', 'url(#cd-arr-faint)');
        }
      });
    },
  });
}
