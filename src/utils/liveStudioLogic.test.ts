import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendLiveTranscriptTurn,
  computeAudioRms,
  concatFloat32Chunks,
  downsampleFloat32,
  encodePcm16ToWavBase64,
  evaluateVoiceActivityGate,
  float32ToPcm16Base64,
  formatLiveElapsed,
  getLiveStatusPillText,
  pcm16Base64ToFloat32,
} from './liveStudioLogic.ts';

test('getLiveStatusPillText returns crisp Spanish labels per connection and mute state', () => {
  assert.equal(getLiveStatusPillText('connecting', false), 'Conectando');
  assert.equal(getLiveStatusPillText('listening', false), 'Escuchando');
  assert.equal(getLiveStatusPillText('listening', true), 'En pausa');
  assert.equal(getLiveStatusPillText('paused', false), 'En pausa');
  assert.equal(getLiveStatusPillText('speaking', false), 'Hablando');
  assert.equal(getLiveStatusPillText('thinking', false), 'Pensando');
  assert.equal(getLiveStatusPillText('error', false), 'Sin conexión');
});

test('formatLiveElapsed formats MM:SS cleanly', () => {
  assert.equal(formatLiveElapsed(0), '00:00');
  assert.equal(formatLiveElapsed(9), '00:09');
  assert.equal(formatLiveElapsed(65), '01:05');
  assert.equal(formatLiveElapsed(-5), '00:00');
});

test('PCM16 base64 encode/decode round-trips normalized Float32 audio accurately', () => {
  const input = new Float32Array([0, 0.5, -0.5, 1, -1]);
  const encoded = float32ToPcm16Base64(input);
  const decoded = pcm16Base64ToFloat32(encoded);

  assert.equal(decoded.length, input.length);
  for (let i = 0; i < input.length; i++) {
    assert.ok(Math.abs(decoded[i] - input[i]) < 0.001, `sample ${i} mismatch`);
  }
});

test('computeAudioRms clamps normalized levels between 0 and 1', () => {
  assert.equal(computeAudioRms(new Float32Array([])), 0);
  assert.equal(computeAudioRms(new Float32Array([0, 0, 0])), 0);
  const loud = computeAudioRms(new Float32Array([0.8, -0.8, 0.8]));
  assert.equal(loud, 1);
  const mid = computeAudioRms(new Float32Array([0.1, -0.1, 0.1]));
  assert.ok(mid > 0.25 && mid < 0.4);
});

test('appendLiveTranscriptTurn merges consecutive streaming chunks for the same speaker', () => {
  const t1 = appendLiveTranscriptTurn([], 'user', 'Hola', 1000);
  const t2 = appendLiveTranscriptTurn(t1, 'user', 'DECRAFT', 2000);
  assert.equal(t2.length, 1);
  assert.equal(t2[0].text, 'Hola DECRAFT');

  const t3 = appendLiveTranscriptTurn(t2, 'assistant', 'Hola, ¿en qué video trabajamos hoy?', 2500);
  assert.equal(t3.length, 2);
  assert.equal(t3[1].role, 'assistant');
});

test('encodePcm16ToWavBase64 produces valid RIFF/WAVE PCM16 header and payload', () => {
  const merged = concatFloat32Chunks([
    new Float32Array([0, 0.25]),
    new Float32Array([-0.25, 0.5]),
  ]);
  assert.equal(merged.length, 4);

  const wavBase64 = encodePcm16ToWavBase64(merged, 16000);
  const buf = Buffer.from(wavBase64, 'base64');
  assert.equal(buf.toString('ascii', 0, 4), 'RIFF');
  assert.equal(buf.toString('ascii', 8, 12), 'WAVE');
  assert.equal(buf.toString('ascii', 12, 16), 'fmt ');
  assert.equal(buf.readUInt16LE(20), 1); // PCM
  assert.equal(buf.readUInt16LE(22), 1); // Mono
  assert.equal(buf.readUInt32LE(24), 16000); // Sample rate
  assert.equal(buf.toString('ascii', 36, 40), 'data');
  assert.equal(buf.readUInt32LE(40), merged.length * 2);
  assert.equal(buf.length, 44 + merged.length * 2);
});

test('downsampleFloat32 converts 48kHz audio cleanly to 16kHz', () => {
  const input = new Float32Array(480);
  for (let i = 0; i < input.length; i++) {
    input[i] = Math.sin((i / input.length) * Math.PI * 4);
  }
  const down = downsampleFloat32(input, 48000, 16000);
  assert.equal(down.length, 160);
  assert.ok(Math.abs(down[0] - input[0]) < 0.001);
});

test('evaluateVoiceActivityGate rejects quiet background noise and activates on voice', () => {
  const quietNoise = new Float32Array(512).fill(0.01);
  const gateQuiet = evaluateVoiceActivityGate(quietNoise, 0.01);
  assert.equal(gateQuiet.isSpeech, false);
  assert.equal(gateQuiet.voiceEnergy, 0);

  const clearVoice = new Float32Array(512);
  for (let i = 0; i < clearVoice.length; i++) {
    clearVoice[i] = Math.sin(i * 0.15) * 0.18;
  }
  const gateVoice = evaluateVoiceActivityGate(clearVoice, gateQuiet.nextNoiseFloor);
  assert.equal(gateVoice.isSpeech, true);
  assert.ok(gateVoice.voiceEnergy > 0.25);

  const conversationalVoice = new Float32Array(512);
  for (let i = 0; i < conversationalVoice.length; i++) {
    conversationalVoice[i] = Math.sin(i * 0.12) * 0.024;
  }
  const gateSoft = evaluateVoiceActivityGate(conversationalVoice, 0.004);
  assert.equal(gateSoft.isSpeech, true);
  assert.ok(gateSoft.voiceEnergy >= 0.14);
});
