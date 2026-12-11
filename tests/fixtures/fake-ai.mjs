// 가짜 AI. FAKE_MODE로 동작을 고른다. 진짜 AI는 부르지 않는다.
import { spawn } from 'node:child_process';

const mode = process.env.FAKE_MODE;
const prompt = process.argv.at(-1);

if (mode === 'lines') {
  process.stdout.write('{"a":1}\n{"b":2}\n{"c":');
  setTimeout(() => process.stdout.write('3}\n'), 50);
} else if (mode === 'fail') {
  process.stderr.write('warn\nboom\n');
  process.exitCode = 2;
} else if (mode === 'hang') {
  const child = spawn('sleep', ['60'], { stdio: 'ignore' });
  process.stdout.write(`child ${child.pid}\n`);
  setInterval(() => {}, 1000);
} else if (mode === 'echo') {
  process.stdout.write(JSON.stringify(prompt) + '\n');
}
