import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const sampleRate = 22050;
const directory = fileURLToPath(new URL('../public/audio/', import.meta.url));
mkdirSync(directory, { recursive: true });

function tone(samples, start, duration, frequency, gain) {
  for (let frame = 0; frame < duration * sampleRate; frame++) {
    const time = frame / sampleRate;
    const envelope = Math.min(1, time / 0.015) * Math.max(0, 1 - time / duration) ** 2;
    const index = Math.round(start * sampleRate) + frame;
    if (index < samples.length) {
      samples[index] += Math.sin(2 * Math.PI * frequency * time) * envelope * gain;
    }
  }
}

function save(name, samples) {
  const wav = Buffer.alloc(44 + samples.length * 2);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(samples.length * 2, 40);
  samples.forEach((sample, index) => {
    wav.writeInt16LE(Math.round(Math.max(-1, Math.min(1, sample)) * 32767), 44 + index * 2);
  });
  writeFileSync(directory + '/' + name + '.wav', wav);
}

const music = new Float64Array(sampleRate * 8);
const melody = [62, 69, 66, 64, 59, 66, 62, 57, 55, 62, 59, 57, 57, 64, 61, 64];
melody.forEach((note, index) => {
  tone(music, index * 0.5, 0.48, 440 * 2 ** ((note - 69) / 12), 0.35);
  if (index % 4 === 0) tone(music, index * 0.5, 1.9, 440 * 2 ** ((note - 81) / 12), 0.2);
});
save('first-shift', music);

const effects = new Float64Array(Math.round(sampleRate * 2.2));
tone(effects, 0, 0.1, 1100, 0.4);
[550, 660, 880].forEach((frequency, index) =>
  tone(effects, 0.3 + index * 0.12, 0.18, frequency, 0.45),
);
[440, 330].forEach((frequency, index) => tone(effects, 1 + index * 0.12, 0.16, frequency, 0.4));
[440, 550, 440].forEach((frequency, index) =>
  tone(effects, 1.6 + index * 0.12, 0.16, frequency, 0.4),
);
save('feedback', effects);

const ticking = new Float64Array(sampleRate);
tone(ticking, 0, 0.035, 600, 0.3);
save('tick', ticking);
