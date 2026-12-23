/**
 * Drives the Chrome that is installed on this computer over its debugging
 * port, with an empty profile of its own that is thrown away afterwards. Needs no
 * packages. Touches and keys go through the browser's own input handling, so
 * they behave as from a real finger or keyboard; the device around them is simulated.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';

const PLACES = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
];

export const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** Longest wait for one answer from Chrome, in milliseconds. */
const PATIENCE = 45_000;

type Json = Record<string, unknown>;
interface Reply {
  id?: number;
  sessionId?: string;
  method?: string;
  params?: Json;
  result?: Json;
  error?: { message: string };
}

export interface Device {
  name: string;
  width: number;
  height: number;
  dpr: number;
  touch: boolean;
  /** How many times slower than this computer the processor is made. */
  slower?: number;
  reducedMotion?: boolean;
  userAgent?: string;
}

const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Mobile Safari/537.36';

export const DEVICES = {
  desktop: { name: 'desktop', width: 1440, height: 900, dpr: 2, touch: false },
  laptop: { name: 'small laptop', width: 1280, height: 720, dpr: 1, touch: false },
  tablet: { name: 'tablet upright', width: 820, height: 1180, dpr: 2, touch: true },
  tabletWide: { name: 'tablet sideways', width: 1180, height: 820, dpr: 2, touch: true },
  phone: { name: 'phone upright', width: 390, height: 844, dpr: 3, touch: true, userAgent: ANDROID },
  phoneWide: { name: 'phone sideways', width: 844, height: 390, dpr: 3, touch: true, userAgent: ANDROID },
  smallPhone: { name: 'small phone upright', width: 360, height: 640, dpr: 2, touch: true, userAgent: ANDROID },
  smallPhoneWide: { name: 'small phone sideways', width: 640, height: 360, dpr: 2, touch: true, userAgent: ANDROID },
} satisfies Record<string, Device>;

export class Browser {
  private next = 1;
  private readonly waiting = new Map<number, { done: (value: Json) => void; fail: (error: Error) => void }>();
  private readonly pages = new Map<string, Page>();
  private readonly child: ChildProcess;
  private readonly profile: string;
  private readonly socket: WebSocket;

  private constructor(child: ChildProcess, profile: string, socket: WebSocket) {
    this.child = child;
    this.profile = profile;
    this.socket = socket;
    socket.onmessage = ({ data }) => this.receive(JSON.parse(String(data)) as Reply);
  }

  static async start(options: { headless?: boolean } = {}): Promise<Browser> {
    const path = PLACES.find((p) => p && existsSync(p));
    if (!path) throw new Error('Chrome was not found. Set CHROME_PATH to where it is.');
    const profile = await mkdtemp(`${tmpdir()}/oriel-chrome-`);
    // On a low battery Chrome halves the frame rate, which would be measured as the site's.
    await writeFile(`${profile}/Local State`, JSON.stringify({ performance_tuning: { battery_saver_mode: { state: 0 } } }));
    const child = spawn(
      path,
      [
        ...(options.headless === false ? [] : ['--headless=new']),
        '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check',
        '--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio', '--hide-scrollbars', '--window-size=1600,1400',
        '--disable-background-timer-throttling', '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows',
        '--js-flags=--expose-gc', '--enable-precise-memory-info', 'about:blank',
      ],
      { stdio: 'ignore' },
    );
    let address = '';
    for (let i = 0; i < 100 && !address; i++) {
      await wait(100);
      const [port, route] = (await readFile(`${profile}/DevToolsActivePort`, 'utf8').catch(() => '')).split('\n');
      if (route) address = `ws://127.0.0.1:${port}${route}`;
    }
    if (!address) {
      child.kill();
      throw new Error('Chrome did not start');
    }
    const socket = new WebSocket(address);
    await new Promise((done, fail) => {
      socket.onopen = done;
      socket.onerror = () => fail(new Error('Chrome refused the connection'));
    });
    return new Browser(child, profile, socket);
  }

  private receive(message: Reply): void {
    if (message.id !== undefined) {
      const entry = this.waiting.get(message.id);
      this.waiting.delete(message.id);
      if (message.error) entry?.fail(new Error(message.error.message));
      else entry?.done(message.result ?? {});
    } else if (message.sessionId) this.pages.get(message.sessionId)?.hear(message.method!, message.params ?? {});
  }

  send(method: string, params: Json = {}, sessionId?: string): Promise<Json> {
    const id = this.next++;
    this.socket.send(JSON.stringify({ id, method, params, sessionId }));
    return new Promise((done, fail) => {
      const late = setTimeout(() => fail(new Error(`${method}: no answer`)), PATIENCE);
      const settle = <V>(then: (value: V) => void) => (value: V) => {
        clearTimeout(late);
        then(value);
      };
      this.waiting.set(id, { done: settle(done), fail: settle((e: Error) => fail(new Error(`${method}: ${e.message}`))) });
    });
  }

  async page(device: Device): Promise<Page> {
    // Only the front page of a browser draws, so tests that run side by side each start their own.
    const { targetId } = await this.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await this.send('Target.attachToTarget', { targetId, flatten: true });
    const page = new Page(this, sessionId as string, targetId as string);
    this.pages.set(sessionId as string, page);
    await Promise.all(['Page', 'Runtime', 'Log', 'Network'].map((d) => page.send(`${d}.enable`)));
    await page.send('Emulation.setFocusEmulationEnabled', { enabled: true });
    await page.become(device);
    return page;
  }

  async stop(): Promise<void> {
    const gone = new Promise((done) => this.child.once('exit', done));
    this.socket.close();
    this.child.kill();
    await gone;
    await rm(this.profile, { recursive: true, force: true, maxRetries: 5 });
  }
}

export class Page {
  device!: Device;
  /** Errors and warnings from the page, and anything that failed to load. */
  readonly problems: string[] = [];
  bytes = 0;
  private readonly browser: Browser;
  private readonly session: string;
  private readonly target: string;

  constructor(browser: Browser, session: string, target: string) {
    this.browser = browser;
    this.session = session;
    this.target = target;
  }

  hear(method: string, params: Json): void {
    if (method === 'Runtime.exceptionThrown') {
      const { exceptionDetails: e } = params as { exceptionDetails: { text: string; exception?: { description?: string } } };
      this.problems.push(`error: ${e.exception?.description ?? e.text}`);
    } else if (method === 'Runtime.consoleAPICalled') {
      const { type, args } = params as { type: string; args: { value?: unknown; description?: string }[] };
      if (type === 'error' || type === 'warning') this.problems.push(`${type}: ${args.map((a) => a.value ?? a.description).join(' ')}`);
    } else if (method === 'Log.entryAdded') {
      const { entry } = params as { entry: { level: string; text: string; url?: string } };
      if (entry.level === 'error') this.problems.push(`${entry.level}: ${entry.text} ${entry.url ?? ''}`);
    } else if (method === 'Network.loadingFinished') this.bytes += (params as { encodedDataLength: number }).encodedDataLength;
  }

  send(method: string, params: Json = {}): Promise<Json> {
    return this.browser.send(method, params, this.session);
  }

  /** Changes size, screen, input and speed. Takes full effect on the next page load. */
  async become(device: Device): Promise<void> {
    this.device = device;
    const { width, height, dpr, touch, slower = 1, reducedMotion = false, userAgent } = device;
    await this.send('Emulation.setDeviceMetricsOverride', {
      width, height, deviceScaleFactor: dpr, mobile: touch,
      screenOrientation: width > height ? { type: 'landscapePrimary', angle: 90 } : { type: 'portraitPrimary', angle: 0 },
    });
    await this.send('Emulation.setTouchEmulationEnabled', { enabled: touch, maxTouchPoints: touch ? 5 : 1 });
    await this.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: reducedMotion ? 'reduce' : 'no-preference' }] });
    await this.send('Emulation.setCPUThrottlingRate', { rate: slower });
    if (userAgent) await this.send('Emulation.setUserAgentOverride', { userAgent });
  }

  async onLoad(script: string): Promise<void> {
    await this.send('Page.addScriptToEvaluateOnNewDocument', { source: script });
  }

  async goto(url: string): Promise<void> {
    await this.send('Page.navigate', { url });
    await this.until('document.readyState !== "loading" && document.querySelector("#root")?.childElementCount > 0');
  }

  /** Runs an expression, or a function with arguments, in the page and returns its value. */
  async run<T = unknown>(code: string | ((...args: never[]) => T | Promise<T>), ...args: unknown[]): Promise<T> {
    const expression = typeof code === 'string' ? code : `(${code.toString()})(${args.map((a) => JSON.stringify(a) ?? 'undefined').join(',')})`;
    const { result, exceptionDetails } = (await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true })) as {
      result: { value: T };
      exceptionDetails?: { text: string; exception?: { description?: string } };
    };
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  }

  async until(condition: string, ms = 20000): Promise<void> {
    const end = Date.now() + ms;
    for (;;) {
      // Mid-navigation there is nothing to ask.
      if (await this.run(`!!(${condition})`).catch(() => false)) return;
      if (Date.now() > end) {
        const seen = await this.run('location.pathname + ": " + document.body.innerText.replace(/\\s+/g, " ").slice(0, 300) + " [" + [...document.querySelectorAll("button[aria-label]")].map((b) => b.getAttribute("aria-label")).join(", ") + "]"').catch(() => 'nothing');
        throw new Error(`Still waiting after ${ms / 1000} s for ${condition}\nOn screen: ${seen}`);
      }
      await wait(50);
    }
  }

  /** The middle of the first element that matches and can really be hit there. */
  async find(selector: string, text?: string): Promise<{ x: number; y: number }> {
    const at = await this.run(
      (s: string, t: string | null) => {
        const found = [...document.querySelectorAll<HTMLElement>(s)].filter((e) => t === null || e.textContent?.trim() === t || e.getAttribute('aria-label') === t);
        for (const element of found) {
          element.scrollIntoView({ block: 'nearest' });
          const r = element.getBoundingClientRect();
          const [x, y] = [r.x + r.width / 2, r.y + r.height / 2];
          const top = document.elementFromPoint(x, y);
          if (r.width && top && (element.contains(top) || top.contains(element))) return { x, y };
        }
        return found.length ? 'covered' : 'missing';
      },
      selector,
      text ?? null,
    );
    if (typeof at === 'string') throw new Error(`${selector} ${text ?? ''} is ${at}`);
    return at;
  }

  /** A tap on touch screens, a click elsewhere. */
  async press(selector: string, text?: string): Promise<void> {
    const { x, y } = await this.find(selector, text);
    await this.pressAt(x, y);
  }

  async pressAt(x: number, y: number): Promise<void> {
    if (this.device.touch) {
      await this.touch('touchStart', [{ x, y }]);
      await wait(40);
      await this.touch('touchEnd', []);
      return;
    }
    await this.mouse('mouseMoved', x, y);
    await this.mouse('mousePressed', x, y);
    await wait(40);
    await this.mouse('mouseReleased', x, y);
  }

  touch(type: 'touchStart' | 'touchMove' | 'touchEnd', points: { x: number; y: number; id?: number }[]): Promise<Json> {
    return this.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((p, id) => ({ id, ...p })) });
  }

  mouse(type: 'mouseMoved' | 'mousePressed' | 'mouseReleased', x: number, y: number, more: Json = {}): Promise<Json> {
    const pressed = type !== 'mouseMoved';
    return this.send('Input.dispatchMouseEvent', { type, x, y, button: pressed ? 'left' : 'none', clickCount: pressed ? 1 : 0, ...more });
  }

  /** Presses, moves in steps and lets go. */
  async drag(from: [number, number], to: [number, number], ms = 300): Promise<void> {
    const steps = 12;
    const at = (i: number) => ({ x: from[0] + ((to[0] - from[0]) * i) / steps, y: from[1] + ((to[1] - from[1]) * i) / steps });
    const { touch } = this.device;
    if (touch) await this.touch('touchStart', [at(0)]);
    else await this.mouse('mousePressed', ...from);
    for (let i = 1; i <= steps; i++) {
      await wait(ms / steps);
      const { x, y } = at(i);
      if (touch) await this.touch('touchMove', [{ x, y }]);
      else await this.mouse('mouseMoved', x, y, { button: 'left', buttons: 1 });
    }
    if (touch) await this.touch('touchEnd', []);
    else await this.mouse('mouseReleased', ...to);
  }

  /** Holds a key for a while. `key` is as in KeyboardEvent.key. */
  async key(key: string, ms = 30, shift = false): Promise<void> {
    const code = /^[a-z]$/i.test(key) ? `Key${key.toUpperCase()}` : key === ' ' ? 'Space' : key;
    const windowsVirtualKeyCode = { Tab: 9, Enter: 13, Escape: 27, ' ': 32, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Home: 36, End: 35 }[key] ?? key.toUpperCase().charCodeAt(0);
    const text = key === 'Enter' ? '\r' : key.length === 1 ? key : undefined;
    const base = { key, code, windowsVirtualKeyCode, modifiers: shift ? 8 : 0 };
    await this.send('Input.dispatchKeyEvent', { ...base, type: text ? 'keyDown' : 'rawKeyDown', text });
    await wait(ms);
    await this.send('Input.dispatchKeyEvent', { ...base, type: 'keyUp' });
  }

  async picture(path: string): Promise<void> {
    const { data } = await this.send('Page.captureScreenshot', { format: 'jpeg', quality: 75 });
    await writeFile(path, Buffer.from(data as string, 'base64'));
  }

  async close(): Promise<void> {
    await this.browser.send('Target.closeTarget', { targetId: this.target });
  }
}
