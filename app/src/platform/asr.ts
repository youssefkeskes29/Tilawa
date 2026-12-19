/**
 * The app's single ASR service, created lazily (nothing loads until load() or
 * transcribe() is called). Platform-specific parts come from ./assets and
 * ./asrRunner (.native.ts / .web.ts).
 */
import { QuranASRService } from '@/src/core/asr';

import { loadAsrAssets } from './assets';
import { createRunner } from './asrRunner';

let service: QuranASRService | null = null;

export function getAsrService(): QuranASRService {
  if (!service) {
    service = new QuranASRService({ loadAssets: loadAsrAssets, createRunner });
  }
  return service;
}
