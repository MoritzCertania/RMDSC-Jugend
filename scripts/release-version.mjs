// Öffentliche Releasekennung ohne Vereinsdaten oder Zugangsdaten.
import {execFileSync} from 'node:child_process';
import {writeFile} from 'node:fs/promises';
let commit = process.env.WORKERS_CI_COMMIT_SHA || process.env.CF_PAGES_COMMIT_SHA || '';
if (!/^[a-f0-9]{40}$/i.test(commit)) {
  try {commit = execFileSync('git', ['rev-parse', 'HEAD'], {encoding:'utf8', stdio:['ignore','pipe','ignore']}).trim()}
  catch {commit = 'unknown'}
}
await writeFile('dist/version.json', JSON.stringify({commit, builtAt:new Date().toISOString()}) + '\n');
console.log('Release:', commit);
