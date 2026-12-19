/** ONNX runtime for the ASR model: asrRunner.native.ts (onnxruntime-react-native) / asrRunner.web.ts (onnxruntime-web WASM). */
import type { AsrRunnerHandle } from '@/src/core/asr';

export function createRunner(): Promise<AsrRunnerHandle>;
