/**
 * onnxruntime-react-native runner, as in @tilawi/react-native-quran-asr's
 * createOnnxRunner: the native module is checked first and the JS package is
 * imported dynamically, so a build without the engine reports
 * 'asr_engine_unavailable' instead of crashing at startup.
 */
import { NativeModules } from 'react-native';

import type { AsrRunnerHandle } from '@/src/core/asr';
import type { AsrRunner } from '@/src/core/contracts';

import { MODEL_FILE_NAME, getModelSource } from './assets';

export async function createRunner(): Promise<AsrRunnerHandle> {
  // onnxruntime-react-native calls NativeModules.Onnxruntime.install() while its
  // module is evaluated; if the native package is not linked that is a fatal
  // module-factory error. Check first (see react-native.config.js for the linking fix).
  if (NativeModules.Onnxruntime == null) throw new Error('asr_engine_unavailable');
  const source = await getModelSource();
  if (source.kind !== 'path') throw new Error('asr_model_source_unsupported');

  const { InferenceSession, Tensor } = await import('onnxruntime-react-native');
  const session = await InferenceSession.create(source.path, { graphOptimizationLevel: 'all' });

  const audioName = session.inputNames.find((n) => /audio|signal|input/i.test(n)) ?? session.inputNames[0];
  const lengthName = session.inputNames.find((n) => /len/i.test(n)) ?? session.inputNames[1];
  const outputName = session.outputNames[0];

  const runner: AsrRunner = {
    async run(audio: Float32Array) {
      const audioTensor = new Tensor('float32', audio, [1, audio.length]);
      const lengthTensor = new Tensor('int64', BigInt64Array.from([BigInt(audio.length)]), [1]);
      const results = await session.run({ [audioName]: audioTensor, [lengthName]: lengthTensor });
      const out = results[outputName];
      const dims = out.dims; // [1, T, vocab]
      return {
        logprobs: out.data as Float32Array,
        timeSteps: Number(dims[dims.length - 2]),
        vocabSize: Number(dims[dims.length - 1]),
      };
    },
  };
  return { runner, provider: 'onnxruntime-react-native (CPU)', fileName: MODEL_FILE_NAME };
}
