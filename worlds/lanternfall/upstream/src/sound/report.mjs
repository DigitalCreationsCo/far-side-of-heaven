// One command regenerates the source print, encoded proof and audit from
// the current cue list. Paths stay in Sound. Producer meters the final mux.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = join(here, 'master', 'report');
const tool = fileURLToPath(new URL('../../tools/master/audio.mjs', import.meta.url));
const track = ext => join(out, 'lanternfall.' + ext);
const run = (exe, ...args) => execFileSync(exe, args, {cwd:here, windowsHide:true, stdio:'inherit'});

run(process.execPath, 'render.mjs', '--verify');
run(process.execPath, tool, 'master', track('wav'), track('m4a'));
run(process.execPath, tool, 'report', track('m4a'), out);
run('python', join(here, 'master', 'diagnostics.py'));
const check = JSON.parse(readFileSync(join(out, 'session.json')));
const { cues } = await import('../film/cues.js');
if (createHash('sha256').update(JSON.stringify(cues)).digest('hex') !== check.cueHash)
  throw Error('Film changed during the print. Run node src/sound/report.mjs again.');
