import { createHash, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';

const accounts = new Map();
const sets = new Map();
const uploads = new Set();
const jobs = new Map();
const googleCodes = new Map();

function send(response, status, body) {
  response.writeHead(status, { 'Content-Type': 'application/json' });
  response.end(JSON.stringify(body));
}

async function body(request) {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return Buffer.concat(chunks);
}

function session(user) {
  const expiresAt = Math.floor(Date.now() / 1000) + 3600;
  const header = Buffer.from(JSON.stringify({ typ: 'JWT', alg: 'HS256' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({ sub: user.id, exp: expiresAt }))
    .toString('base64url');
  return {
    access_token: `${header}.${payload}.test-signature`,
    refresh_token: 'test-refresh-token',
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: expiresAt,
    user,
  };
}

async function handleRequest(request, response) {
  const url = new URL(request.url, 'http://localhost');
  if (url.pathname === '/health') return send(response, 200, {});
  if (url.pathname === '/auth/v1/authorize') {
    const challenge = url.searchParams.get('code_challenge');
    if (url.searchParams.get('provider') !== 'google' || !challenge
      || url.searchParams.get('code_challenge_method')?.toLowerCase() !== 's256') {
      return send(response, 400, { message: 'Expected Google PKCE.' });
    }
    const callback = new URL(url.searchParams.get('redirect_to'));
    const code = randomUUID();
    googleCodes.set(code, challenge);
    callback.searchParams.set('code', code);
    response.writeHead(302, { Location: callback.toString() });
    response.end();
    return;
  }
  if (url.pathname === '/auth/v1/token' && request.method === 'POST') {
    const input = JSON.parse(await body(request));
    const isGoogle = url.searchParams.get('grant_type') === 'pkce';
    if (isGoogle) {
      const challenge = googleCodes.get(input.auth_code);
      const received = createHash('sha256').update(input.code_verifier ?? '').digest('base64url');
      if (!challenge || received !== challenge) {
        return send(response, 400, { message: 'Expected the PKCE verifier.' });
      }
      googleCodes.delete(input.auth_code);
    }
    const email = isGoogle ? `google-${randomUUID()}@example.test` : input.email;
    let account = accounts.get(email);
    if (!account) {
      const user = { id: randomUUID(), email, aud: 'authenticated' };
      account = session(user);
      accounts.set(email, account);
    }
    return send(response, 200, account);
  }
  const account = [...accounts.values()].find(value =>
    request.headers.authorization === `Bearer ${value.access_token}`,
  );
  if (!account) return send(response, 401, { code: 'invalid_token', message: 'Sign in first.' });
  const owner = account.user.id;
  if (url.pathname === '/auth/v1/user') return send(response, 200, account.user);
  if (url.pathname === '/auth/v1/logout') return send(response, 200, {});
  if (url.pathname === '/rest/v1/study_sets') {
    if (request.method === 'POST') {
      const { title } = JSON.parse(await body(request));
      const set = { id: randomUUID(), title, created_at: new Date().toISOString() };
      sets.set(set.id, { owner, set, sources: [] });
      return send(response, 201, set);
    }
    const idFilter = url.searchParams.get('id')?.slice(3);
    const visible = [...sets.values()].filter(entry => entry.owner === owner
      && (!idFilter || entry.set.id === idFilter));
    return send(response, 200, visible.map(entry => ({
      ...entry.set,
      ...(idFilter ? { study_sources: entry.sources.map(source => ({
        ...source,
        study_source_sections: source.study_source_sections.map(({ label, position, status }) =>
          ({ label, position, status }),
        ),
      })) } : {}),
    })));
  }
  if (url.pathname.startsWith(`/storage/v1/object/study-materials/${owner}/`)) {
    const data = await body(request);
    if (!data.length) return send(response, 400, { message: 'File is empty.' });
    const key = url.pathname.split('/').slice(-2).join('/');
    uploads.add(key);
    return send(response, 200, { Key: `study-materials/${key}` });
  }
  if (url.pathname === '/rest/v1/rpc/save_study_source') {
    const input = JSON.parse(await body(request));
    const entry = sets.get(input.set_id);
    if (entry?.owner !== owner || (input.source_path && !uploads.has(input.source_path))) {
      return send(response, 403, { message: 'Could not save source.' });
    }
    if (input.replaces_id) {
      const older = entry.sources.find(source => source.id === input.replaces_id);
      if (!older) return send(response, 404, { code: 'P0002', message: 'Source not found.' });
      older.is_selected = false;
    }
    entry.sources.push({
      id: input.source_id,
      title: input.source_title,
      kind: input.source_kind,
      is_selected: true,
      study_source_sections: input.sections,
    });
    return send(response, 200, null);
  }
  if (url.pathname === '/rest/v1/study_sources' && request.method === 'PATCH') {
    const entry = sets.get(url.searchParams.get('study_set_id')?.slice(3));
    const id = url.searchParams.get('id')?.slice(3);
    const source = entry?.owner === owner ? entry.sources.find(item => item.id === id) : null;
    if (!source) return send(response, 200, []);
    const update = JSON.parse(await body(request));
    source.is_selected = update.is_selected;
    return send(response, 200, [{ id, is_selected: source.is_selected }]);
  }
  if (url.pathname === '/rest/v1/study_sources') {
    const entry = sets.get(url.searchParams.get('study_set_id')?.slice(3));
    const sources = entry?.owner === owner
      ? entry.sources.filter(source => source.is_selected)
      : [];
    return send(response, 200, sources.map(source => ({
      id: source.id, kind: source.kind, object_path: null,
    })));
  }
  if (url.pathname === '/rest/v1/rpc/enqueue_quiz_generation') {
    const input = JSON.parse(await body(request));
    const entry = sets.get(input.set_id);
    if (entry?.owner !== owner) return send(response, 404, { message: 'Study set not found.' });
    jobs.set(input.request_id, {
      owner, setId: input.set_id, reads: 0,
      difficulty: input.quiz_difficulty, id: input.request_id,
    });
    return send(response, 200, input.request_id);
  }
  if (url.pathname === '/rest/v1/quiz_generation_requests') {
    const setId = url.searchParams.get('study_set_id')?.slice(3);
    const id = url.searchParams.get('request_id')?.slice(3);
    const job = jobs.get(id);
    return send(response, 200, job?.owner === owner && job.setId === setId ? [{ job_id: id }] : []);
  }
  if (url.pathname === '/rest/v1/quiz_generation_jobs') {
    const setId = url.searchParams.get('study_set_id')?.slice(3);
    const id = url.searchParams.get('id')?.slice(3);
    const visible = [...jobs.values()].filter(job => job.owner === owner && job.setId === setId
      && (!id || job.id === id));
    return send(response, 200, visible.map(job => {
      job.reads += 1;
      const time = new Date().toISOString();
      return {
        id: job.id, difficulty: job.difficulty, status: job.reads > 1 ? 'completed' : 'queued',
        created_at: time, updated_at: time, error_message: null,
        ...(id ? { quiz: {
          title: 'Clinical cues practice',
          objectives: [{ title: 'Recognize changes', status: 'covered',
            detail: 'Reviews changes from baseline.', questionIds: ['question-1'] }],
          sourceIssues: [],
          supplemental: [],
          questions: [{
            id: 'question-1', prompt: 'What signals a change from baseline?',
            choices: [{ id: 'choice-1', text: 'A new symptom' }], correctChoiceIds: ['choice-1'],
            rubric: [], topic: 'Clinical cues', skill: 'Assessment',
            rationale: 'Compare the finding with the previous assessment.',
            tip: 'Find what changed.',
            citations: [{ sourceId: setId, sourceTitle: 'Lecture objectives',
              position: 1, label: 'Notes', evidence: 'Compare findings with baseline.' }],
          }],
        } } : {}),
      };
    }));
  }
  return send(response, 404, { message: 'Test provider route not found.' });
}

createServer((request, response) => {
  handleRequest(request, response).catch(() => send(response, 500, { message: 'Invalid fixture.' }));
}).listen(3139, '127.0.0.1');
