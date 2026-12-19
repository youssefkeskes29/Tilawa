/**
 * Web microphone capture: getUserMedia (browser processing OFF: no echo
 * cancellation, noise suppression or automatic gain, so the signal is what the
 * microphone gives) -> AudioContext -> AudioWorklet (inline, loaded from a Blob
 * URL; ScriptProcessorNode fallback for old browsers).
 *
 * The AudioContext runs at the device's native rate (often 44.1 or 48 kHz) and
 * the samples are kept at that rate: converting to 16 kHz is a DSP step done
 * (and shown) later in preprocessing. Samples stay in memory only.
 */
import type { AudioSignal, Recorder } from '@/src/core/contracts';

import { chunkDbfs, concatFloat32 } from './levels';

const WORKLET_NAME = 'qa-capture';
const WORKLET_SRC = `
class Capture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.buf = [];
    this.len = 0;
    this.target = Math.round(sampleRate / 10); // ~100 ms per message
    this.port.onmessage = (e) => { if (e.data === 'flush') { this.flush(); this.port.postMessage({ type: 'flushed' }); } };
  }
  flush() {
    if (this.len === 0) return;
    const nCh = this.buf[0].length;
    const out = [];
    for (let c = 0; c < nCh; c++) {
      const a = new Float32Array(this.len);
      let o = 0;
      for (const b of this.buf) { a.set(b[c], o); o += b[c].length; }
      out.push(a);
    }
    this.buf = [];
    this.len = 0;
    this.port.postMessage({ type: 'chunk', channels: out }, out.map((a) => a.buffer));
  }
  process(inputs) {
    const input = inputs[0];
    if (input && input.length > 0 && input[0].length > 0) {
      this.buf.push(input.map((ch) => ch.slice()));
      this.len += input[0].length;
      if (this.len >= this.target) this.flush();
    }
    return true;
  }
}
registerProcessor('${WORKLET_NAME}', Capture);
`;

type Ctx = AudioContext;

function hasMic(): boolean {
  return typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia && typeof window !== 'undefined' && !!(window.AudioContext ?? (window as unknown as { webkitAudioContext?: unknown }).webkitAudioContext);
}

const CONSTRAINTS: MediaStreamConstraints = {
  audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: { ideal: 1 } },
  video: false,
};

// A stream obtained by ensureMicPermission() is reused by the next start() (avoids a second prompt).
let pendingStream: MediaStream | null = null;

export async function ensureMicPermission(): Promise<boolean> {
  if (!hasMic()) return false;
  try {
    const s = await navigator.mediaDevices.getUserMedia(CONSTRAINTS);
    pendingStream?.getTracks().forEach((t) => t.stop());
    pendingStream = s;
    // Release it if start() does not follow soon.
    setTimeout(() => {
      if (pendingStream === s) {
        s.getTracks().forEach((t) => t.stop());
        pendingStream = null;
      }
    }, 10000);
    return true;
  } catch (e) {
    const name = (e as { name?: string })?.name;
    if (name === 'NotAllowedError' || name === 'SecurityError') return false;
    throw e;
  }
}

async function takeStream(): Promise<MediaStream> {
  const s = pendingStream;
  pendingStream = null;
  if (s && s.getAudioTracks().some((t) => t.readyState === 'live')) return s;
  return navigator.mediaDevices.getUserMedia(CONSTRAINTS);
}

export function createRecorder(): Recorder {
  let ctx: Ctx | null = null;
  let stream: MediaStream | null = null;
  let source: MediaStreamAudioSourceNode | null = null;
  let node: AudioWorkletNode | ScriptProcessorNode | null = null;
  let sink: GainNode | null = null;
  let chunks: Float32Array[][] = []; // per message: one array per channel
  let sampleRate = 0;
  let workletUrl: string | null = null;

  const teardown = async () => {
    try {
      source?.disconnect();
      node?.disconnect();
      sink?.disconnect();
    } catch {
      /* already disconnected */
    }
    if (node && 'port' in node) node.port.onmessage = null;
    if (node && 'onaudioprocess' in node) node.onaudioprocess = null;
    stream?.getTracks().forEach((t) => t.stop());
    if (ctx && ctx.state !== 'closed') await ctx.close().catch(() => {});
    if (workletUrl) URL.revokeObjectURL(workletUrl);
    ctx = null;
    stream = null;
    source = null;
    node = null;
    sink = null;
    workletUrl = null;
  };

  const flushWorklet = (n: AudioWorkletNode) =>
    new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, 500);
      const prev = n.port.onmessage;
      n.port.onmessage = (e: MessageEvent) => {
        prev?.call(n.port, e);
        if (e.data?.type === 'flushed') {
          clearTimeout(timer);
          resolve();
        }
      };
      n.port.postMessage('flush');
    });

  return {
    get available() {
      return hasMic();
    },

    async start(onLevel) {
      if (!hasMic()) throw new Error('asr_recorder_unavailable');
      if (ctx) return;
      chunks = [];
      try {
        stream = await takeStream();
        const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        ctx = new AC({ latencyHint: 'interactive' }); // no sampleRate: keep the device rate
        if (ctx.state === 'suspended') await ctx.resume();
        sampleRate = ctx.sampleRate;
        source = ctx.createMediaStreamSource(stream);
        sink = ctx.createGain();
        sink.gain.value = 0; // keeps the graph pulled without playing the mic back
        sink.connect(ctx.destination);

        const onChunk = (channels: Float32Array[]) => {
          if (!channels.length || channels[0].length === 0) return;
          chunks.push(channels);
          onLevel?.(chunkDbfs(channels[0]), channels[0]);
        };

        if (ctx.audioWorklet && typeof AudioWorkletNode !== 'undefined') {
          workletUrl = URL.createObjectURL(new Blob([WORKLET_SRC], { type: 'application/javascript' }));
          await ctx.audioWorklet.addModule(workletUrl);
          const n = new AudioWorkletNode(ctx, WORKLET_NAME, { numberOfInputs: 1, numberOfOutputs: 1, channelCountMode: 'max' });
          n.port.onmessage = (e: MessageEvent) => {
            if (e.data?.type === 'chunk') onChunk(e.data.channels as Float32Array[]);
          };
          node = n;
        } else {
          const sp = ctx.createScriptProcessor(4096, Math.max(1, source.channelCount), 1);
          sp.onaudioprocess = (ev) => {
            const b = ev.inputBuffer;
            const chs: Float32Array[] = [];
            for (let c = 0; c < b.numberOfChannels; c++) chs.push(b.getChannelData(c).slice());
            onChunk(chs);
          };
          node = sp;
        }
        source.connect(node);
        node.connect(sink);
      } catch (e) {
        await teardown();
        throw e;
      }
    },

    async stop(): Promise<AudioSignal> {
      if (!sampleRate) throw new Error('recorder_not_started');
      if (node && 'port' in node) await flushWorklet(node);
      await teardown();
      const nCh = chunks.reduce((m, c) => Math.max(m, c.length), 0) || 1;
      const channels: Float32Array[] = [];
      for (let c = 0; c < nCh; c++) channels.push(concatFloat32(chunks.map((ch) => ch[c] ?? ch[0])));
      chunks = [];
      return { channels, sampleRate, encoding: 'float32 (Web Audio)', bitDepth: null, source: 'microphone' };
    },

    async cancel() {
      await teardown();
      chunks = [];
    },
  };
}
