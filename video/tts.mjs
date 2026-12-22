import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const scenes = JSON.parse(readFileSync('script.json', 'utf8'));
const env = { ...process.env, HYPERFRAMES_PYTHON: new URL('.venv/bin/python', import.meta.url).pathname };
const out = [];
for (const s of scenes) {
  const file = `audio/${s.id}.wav`;
  writeFileSync(`audio/${s.id}.txt`, s.text);
  if (!existsSync(file) || process.env.FORCE) {
    execFileSync('npx', ['hyperframes', 'tts', '--text-file', `audio/${s.id}.txt`.replace(/^/, ''), '-o', file], { env, stdio: 'pipe', input: '' });
  }
  const dur = parseFloat(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).toString());
  out.push({ ...s, audio: file, duration: dur });
  console.log(s.id, dur.toFixed(2));
}
writeFileSync('timing.json', JSON.stringify(out, null, 1));
console.log('TOTAL narration', out.reduce((a, s) => a + s.duration, 0).toFixed(1), 's');
