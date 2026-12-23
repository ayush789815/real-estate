/** What the meter found over a stretch of frames. Per frame unless it says otherwise. */
export interface Reading {
  fps: number;
  /** Of the slowest 5% of frames, the fastest: 95% were quicker than this. */
  slowMs: number;
  cpuMs: number;
  gpuMs: number | null;
  calls: number;
  mostCalls: number;
  triangles: number;
  passes: number;
}

/** Drawn as fast as the computer can, without waiting for the screen. */
export interface Capacity {
  msPerFrame: number;
  fps: number;
}

export interface Memory {
  texturesMB: number;
  buffersMB: number;
  /** Shadow maps, mirrors, post-processing and other pictures drawn on the graphics card. Part of neither of the above. */
  targetsMB: number;
  textures: number;
  buffers: number;
  programs: number;
  /** Drawing contexts that are still alive. More than one means a scene was left behind. */
  contexts: number;
  heapMB: number;
}

export interface Meter {
  read(ms: number): Promise<Reading>;
  capacity(frames: number): Promise<Capacity>;
  memory(): Memory;
  largest(count: number): string[];
}

/**
 * Runs in the page before anything else and listens in on WebGL. It counts what
 * is really asked of the graphics card, whichever library asks. Self-contained,
 * because it is sent to the page as text.
 */
export function installMeter(): void {
  const gl = WebGL2RenderingContext.prototype as unknown as Record<string, (...args: never[]) => unknown>;
  type Any = (this: WebGL2RenderingContext, ...args: number[]) => unknown;
  const frame = { calls: 0, triangles: 0, passes: 0 };
  const all = new Map<object, { kind: 'texture' | 'target' | 'buffer'; bytes: number; label: string; home: WebGL2RenderingContext }>();
  const programs = new Map<WebGL2RenderingContext, number>();
  let context: WebGL2RenderingContext | null = null;
  const bound = { texture: new Map<number, object | null>(), buffer: new Map<number, object | null>(), renderbuffer: null as object | null };
  const targets = new Set<object>();

  const around = (name: string, before: Any) => {
    const original = gl[name] as unknown as Any;
    if (!original) return;
    (gl as Record<string, unknown>)[name] = function (this: WebGL2RenderingContext, ...args: number[]) {
      context = this;
      before.apply(this, args);
      return original.apply(this, args);
    };
  };

  const count = (mode: number, n: number, instances = 1) => {
    frame.calls += 1;
    frame.triangles += (mode === 4 ? n / 3 : mode === 5 || mode === 6 ? n - 2 : 0) * instances;
  };
  around('drawElements', (mode, n) => count(mode, n));
  around('drawArrays', (mode, _first, n) => count(mode, n));
  around('drawElementsInstanced', (mode, n, _type, _offset, instances) => count(mode, n, instances));
  around('drawArraysInstanced', (mode, _first, n, instances) => count(mode, n, instances));
  around('clear', () => void (frame.passes += 1));
  around('linkProgram', function () {
    programs.set(this, (programs.get(this) ?? 0) + 1);
  });
  around('deleteProgram', function (p) {
    if (p) programs.set(this, (programs.get(this) ?? 0) - 1);
  });
  /** A context that is gone took everything in it along. */
  const live = () => [...all.values()].filter((s) => !s.home.isContextLost());

  /** Bytes per pixel of the formats three.js uses. */
  const BYTES: Record<number, number> = {
    0x8058: 4, 0x8c43: 4, 0x8229: 1, 0x822b: 2, 0x881a: 8, 0x822f: 4, 0x822d: 2, 0x8814: 16, 0x8c3a: 4, 0x8c3d: 4,
    0x81a5: 2, 0x81a6: 4, 0x8cac: 4, 0x88f0: 4, 0x8cad: 8, 0x8051: 3, 0x1908: 4, 0x1907: 3, 0x9278: 1, 0x93b0: 1, 0x8e8c: 1, 0x8e8d: 1,
  };
  const face = (target: number) => (target >= 0x8515 && target <= 0x851a ? 0x8513 : target);
  const note = (object: object | null | undefined, kind: 'texture' | 'buffer' | 'target', bytes: number, label: string) => {
    if (object) all.set(object, { kind: targets.has(object) ? 'target' : kind, bytes, label, home: context! });
  };
  around('bindTexture', (target, texture) => void bound.texture.set(target, texture as unknown as object | null));
  around('bindBuffer', (target, buffer) => void bound.buffer.set(target, buffer as unknown as object | null));
  around('bindRenderbuffer', (_target, buffer) => void (bound.renderbuffer = buffer as unknown as object | null));
  const store = (target: number, levels: number, format: number, width: number, height: number, depth: number) => {
    let bytes = 0;
    for (let l = 0; l < levels; l++) bytes += Math.max(1, width >> l) * Math.max(1, height >> l) * (BYTES[format] ?? 4);
    if (target === 0x8513) bytes *= 6;
    note(bound.texture.get(target), 'texture', bytes * depth, `${width}×${height}${depth > 1 ? `×${depth}` : ''}${target === 0x8513 ? ' cube' : ''} 0x${format.toString(16)}`);
  };
  around('texStorage2D', (target, levels, format, width, height) => store(target, levels, format, width, height, 1));
  around('texStorage3D', (target, levels, format, width, height, depth) => store(target, levels, format, width, height, depth));
  /** Pictures handed over one side and one level at a time. */
  const parts = new WeakMap<object, Map<string, number>>();
  around('texImage2D', (target, level, format, ...rest) => {
    // Either width and height, or something with a picture in it.
    const source = rest.at(-1) as unknown as { width?: number; height?: number } | null;
    const [width, height] = rest.length >= 5 ? rest : [source?.width ?? 0, source?.height ?? 0];
    const texture = bound.texture.get(face(target));
    if (width <= 1 || !texture) return;
    const known = parts.get(texture) ?? new Map<string, number>();
    parts.set(texture, known.set(`${target} ${level}`, width * height * (BYTES[format] ?? 4)));
    const first = level === 0 ? `${width}×${height}${face(target) === 0x8513 ? ' cube' : ''} 0x${format.toString(16)}` : all.get(texture)?.label;
    note(texture, 'texture', [...known.values()].reduce((sum, bytes) => sum + bytes, 0), first ?? '');
  });
  around('generateMipmap', (target) => {
    // The smaller levels add a third.
    const texture = bound.texture.get(target);
    const entry = texture && all.get(texture);
    if (entry && parts.has(texture)) entry.bytes = ([...parts.get(texture)!].filter(([k]) => k.endsWith(' 0')).reduce((sum, [, bytes]) => sum + bytes, 0) * 4) / 3;
  });
  around('renderbufferStorage', (_t, format, width, height) => {
    if (bound.renderbuffer) targets.add(bound.renderbuffer);
    note(bound.renderbuffer, 'target', width * height * (BYTES[format] ?? 4), `${width}×${height} buffer`);
  });
  around('renderbufferStorageMultisample', (_t, samples, format, width, height) => {
    if (bound.renderbuffer) targets.add(bound.renderbuffer);
    note(bound.renderbuffer, 'target', width * height * Math.max(1, samples) * (BYTES[format] ?? 4), `${width}×${height} ×${samples} buffer`);
  });
  around('framebufferTexture2D', (_t, _a, _tt, texture) => {
    const object = texture as unknown as object | null;
    if (!object) return;
    targets.add(object);
    const entry = all.get(object);
    if (entry) entry.kind = 'target';
  });
  around('bufferData', (target, data) => {
    const bytes = typeof data === 'number' ? data : ((data as unknown as ArrayBufferView | null)?.byteLength ?? 0);
    note(bound.buffer.get(target), 'buffer', bytes, `${bytes} buffer`);
  });
  for (const name of ['deleteTexture', 'deleteBuffer', 'deleteRenderbuffer']) around(name, (o) => void (o && all.delete(o as unknown as object)));

  // Every frame of work is one callback of the page's; time each one.
  const times = { cpu: 0, reading: false, queries: [] as WebGLQuery[] };
  const ask = window.requestAnimationFrame.bind(window);
  /** While set, the page's callbacks wait here to be called straight after each other. */
  let queue: FrameRequestCallback[] | null = null;
  window.requestAnimationFrame = (callback) => {
    if (queue) return queue.push(callback);
    return ask((now) => {
      const ext = times.reading ? (context?.getExtension('EXT_disjoint_timer_query_webgl2') as { TIME_ELAPSED_EXT: number } | null) : null;
      const query = ext && context!.createQuery();
      const drawn = frame.calls;
      const start = performance.now();
      if (query) context!.beginQuery(ext.TIME_ELAPSED_EXT, query);
      try {
        callback(now);
      } finally {
        if (query) {
          context!.endQuery(ext.TIME_ELAPSED_EXT);
          if (frame.calls > drawn) times.queries.push(query);
          else context!.deleteQuery(query);
        }
        if (frame.calls > drawn) times.cpu += performance.now() - start;
      }
    });
  };

  const next = () => new Promise<number>((done) => ask(done));
  const meter: Meter = {
    async read(ms) {
      await next();
      Object.assign(times, { cpu: 0, reading: true, queries: [] });
      Object.assign(frame, { calls: 0, triangles: 0, passes: 0 });
      const gaps: number[] = [];
      let most = 0;
      let calls = 0;
      let before = await next();
      const start = before;
      while (before - start < ms) {
        calls = frame.calls;
        const now = await next();
        gaps.push(now - before);
        before = now;
        most = Math.max(most, frame.calls - calls);
      }
      times.reading = false;
      const n = gaps.length;
      const total = { ...frame };
      const cpu = times.cpu;
      gaps.sort((a, b) => a - b);
      let gpu = 0;
      const { queries } = times;
      const c = context!;
      await new Promise((done) => setTimeout(done, 200));
      let read = 0;
      for (const query of queries) {
        if (!c.getQueryParameter(query, c.QUERY_RESULT_AVAILABLE)) continue;
        gpu += (c.getQueryParameter(query, c.QUERY_RESULT) as number) / 1e6;
        read += 1;
        c.deleteQuery(query);
      }
      const round = (v: number, d = 1) => Math.round(v * 10 ** d) / 10 ** d;
      return {
        fps: round((n * 1000) / gaps.reduce((a, b) => a + b, 0)),
        slowMs: round(gaps[Math.floor(n * 0.95)]),
        cpuMs: round(cpu / n, 2),
        gpuMs: read ? round(gpu / read, 2) : null,
        calls: Math.round(total.calls / n),
        mostCalls: most,
        triangles: Math.round(total.triangles / n),
        passes: Math.round(total.passes / n),
      };
    },
    async capacity(frames) {
      queue = [];
      // One frame of waiting puts every callback of the page in the queue.
      await next();
      await next();
      const pixel = new Uint8Array(4);
      const finish = () => context!.readPixels(0, 0, 1, 1, 0x1908, 0x1401, pixel);
      let now = performance.now();
      const run = (n: number) => {
        for (let i = 0; i < n; i++) {
          const batch = queue!;
          queue = [];
          now += 1000 / 60;
          for (const callback of batch) callback(now);
        }
        finish();
      };
      // The graphics card needs a moment to come up to speed.
      run(Math.ceil(frames / 3));
      const start = performance.now();
      run(frames);
      const ms = (performance.now() - start) / frames;
      const left = queue;
      queue = null;
      for (const callback of left) window.requestAnimationFrame(callback);
      return { msPerFrame: Math.round(ms * 100) / 100, fps: Math.round(1000 / ms) };
    },
    memory() {
      const sum = (kind: string) => live().filter((s) => s.kind === kind).reduce((a, s) => a + s.bytes, 0);
      const number = (kind: string) => live().filter((s) => s.kind === kind).length;
      const mb = (bytes: number) => Math.round(bytes / 1e5) / 10;
      (globalThis as { gc?: () => void }).gc?.();
      const { usedJSHeapSize } = (performance as unknown as { memory: { usedJSHeapSize: number } }).memory;
      return { texturesMB: mb(sum('texture')), buffersMB: mb(sum('buffer')), targetsMB: mb(sum('target')), textures: number('texture') + number('target'), buffers: number('buffer'), programs: [...programs].reduce((n, [home, own]) => n + (home.isContextLost() ? 0 : own), 0), contexts: [...programs.keys()].filter((c) => !c.isContextLost()).length, heapMB: mb(usedJSHeapSize) };
    },
    largest(n) {
      const groups = new Map<string, { bytes: number; n: number }>();
      for (const { bytes, label, kind } of live()) {
        if (kind === 'buffer') continue;
        const g = groups.get(`${kind} ${label}`) ?? { bytes: 0, n: 0 };
        groups.set(`${kind} ${label}`, { bytes: g.bytes + bytes, n: g.n + 1 });
      }
      return [...groups].sort((a, b) => b[1].bytes - a[1].bytes).slice(0, n).map(([label, g]) => `${(g.bytes / 1e6).toFixed(1)} MB  ${g.n} × ${label}`);
    },
  };
  (window as unknown as { meter: Meter }).meter = meter;
}
