import { createHash, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';

const accounts = new Map();
const gates = new Map();

async function waitForGate(key) {
  const gate = gates.get(key);
  if (!gate) return false;
  gate.hits += 1;
  await gate.promise;
  return gate.fail;
}
const moderators = new Set();
const sets = new Map();
const uploads = new Set();
const uploadTickets = new Map();
const signatures = new Map();
const resumableUploads = new Map();
const storedFiles = new Map();
const jobs = new Map();
const publications = new Map();
const quizLikes = new Map();
const comments = new Map();
const closedComments = new Set();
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
    refresh_token: 'test-refresh-token-' + user.id,
    token_type: 'bearer',
    expires_in: 3600,
    expires_at: expiresAt,
    user,
  };
}

async function handleResumable(request, response, url) {
  response.setHeader('Access-Control-Allow-Origin', '*');
  response.setHeader('Access-Control-Allow-Methods', 'OPTIONS, POST, PATCH, HEAD');
  response.setHeader('Access-Control-Allow-Headers', request.headers[
    'access-control-request-headers'
  ] || '*');
  response.setHeader('Access-Control-Expose-Headers', 'Location, Upload-Offset, Upload-Length');
  response.setHeader('Tus-Resumable', '1.0.0');
  if (request.method === 'OPTIONS') {
    response.writeHead(204).end();
    return;
  }
  const object = signatures.get(request.headers['x-signature']);
  if (!object) return send(response, 401, { message: 'Unknown upload signature.' });
  if (request.method === 'POST') {
    const metadata = Object.fromEntries(String(request.headers['upload-metadata']).split(',')
      .map(item => {
        const [name, encoded] = item.trim().split(' ');
        return [name, Buffer.from(encoded ?? '', 'base64').toString('utf8')];
      }));
    const data = await body(request);
    const length = Number(request.headers['upload-length']);
    if (metadata.objectName !== object || metadata.bucketName !== 'study-materials'
      || length <= 0 || length > 50000000 || data.length !== Math.min(length, 6 * 1024 * 1024)) {
      return send(response, 400, { message: 'Invalid first upload chunk.' });
    }
    const id = randomUUID();
    resumableUploads.set(id, { object, length, type: metadata.contentType, data });
    if (data.length === length) {
      storedFiles.set(object, { type: metadata.contentType, data });
      uploads.add(object);
    }
    response.writeHead(201, {
      Location: `${url.pathname}/${id}`,
      'Upload-Offset': data.length,
    }).end();
    return;
  }
  const upload = resumableUploads.get(url.pathname.split('/').at(-1));
  if (!upload || upload.object !== object) return send(response, 404, { message: 'No upload.' });
  if (request.method === 'HEAD') {
    response.writeHead(200, {
      'Upload-Offset': upload.data.length, 'Upload-Length': upload.length,
    }).end();
    return;
  }
  const data = await body(request);
  if (request.method !== 'PATCH' || Number(request.headers['upload-offset']) !== upload.data.length
    || data.length !== Math.min(upload.length - upload.data.length, 6 * 1024 * 1024)) {
    return send(response, 400, { message: 'Invalid subsequent upload chunk.' });
  }
  if (!upload.didRetry) {
    upload.didRetry = true;
    return send(response, 503, { message: 'Temporary upload interruption.' });
  }
  upload.data = Buffer.concat([upload.data, data]);
  if (upload.data.length === upload.length) {
    storedFiles.set(object, upload);
    uploads.add(object);
  }
  response.writeHead(204, { 'Upload-Offset': upload.data.length }).end();
}

async function handleRequest(request, response) {
  const url = new URL(request.url, 'http://localhost');
  if (url.pathname === '/health') return send(response, 200, {});
  if (url.pathname === '/test/gate') {
    const key = url.searchParams.get('key');
    if (request.method === 'PUT') {
      const input = JSON.parse(await body(request));
      const pending = Promise.withResolvers();
      gates.get(key)?.release();
      const timeout = setTimeout(() => pending.resolve(), 20000);
      gates.set(key, { promise: pending.promise, fail: Boolean(input.fail), hits: 0,
        release: () => { clearTimeout(timeout); pending.resolve(); } });
    } else if (request.method === 'DELETE') {
      gates.get(key)?.release();
      gates.delete(key);
    }
    return send(response, 200, { hits: gates.get(key)?.hits ?? 0 });
  }
  if (url.pathname.startsWith('/storage/v1/upload/resumable/sign')) {
    return handleResumable(request, response, url);
  }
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
    if (url.searchParams.get('grant_type') === 'refresh_token') {
      const account = [...accounts.values()].find(item => item.refresh_token === input.refresh_token);
      if (!account) return send(response, 400, {
        code: 'refresh_token_not_found', message: 'Refresh token is invalid.',
      });
      const refreshed = session(account.user);
      accounts.set(account.user.email, refreshed);
      return send(response, 200, refreshed);
    }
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
  if (url.pathname === '/test/account-metadata' && request.method === 'PUT') {
    const input = JSON.parse(await body(request));
    const account = accounts.get(input.email);
    if (!account) return send(response, 404, { message: 'Account not found.' });
    account.user.user_metadata = input.metadata;
    return send(response, 200, null);
  }
  if (url.pathname === '/test/moderator' && request.method === 'PUT') {
    const input = JSON.parse(await body(request));
    if (input.enabled) moderators.add(input.email);
    else moderators.delete(input.email);
    return send(response, 200, null);
  }
  if (url.pathname === '/test/publication' && request.method === 'PUT') {
    const input = JSON.parse(await body(request));
    if (input.publication) publications.set(input.quizId, input.publication);
    else publications.delete(input.quizId);
    return send(response, 200, null);
  }
  if (url.pathname === '/rest/v1/rpc/read_featured_quizzes') {
    const input = JSON.parse(await body(request));
    const items = [...publications].filter(([, publication]) =>
      input.window_days === 30 ? publication.monthPlayers > 0 : publication.weekPlayers > 0)
      .map(([id, publication]) => ({ id, ...publication.listing,
        players: input.window_days === 30 ? publication.monthPlayers : publication.weekPlayers,
        likes: publication.totalLikes ?? quizLikes.get(id)?.size ?? 0,
        windowLikes: publication.recentLikes ?? 0,
      })).sort((left, right) => right.players - left.players || right.windowLikes - left.windowLikes
        || left.id.localeCompare(right.id)).slice(0, 6);
    return send(response, 200, items);
  }
  if (url.pathname === '/rest/v1/rpc/search_public_quizzes') {
    const input = JSON.parse(await body(request));
    if (await waitForGate('discovery:' + input.search_text)) {
      return send(response, 500, { message: 'Search unavailable.' });
    }
    const items = [...publications].map(([id, publication]) => ({ id, ...publication.listing,
      likes: publication.totalLikes ?? quizLikes.get(id)?.size ?? 0 }))
      .filter(quiz => (!input.search_text || quiz.title.toLowerCase()
        .includes(input.search_text.toLowerCase()))
        && (!input.difficulty_filter || quiz.difficulty === input.difficulty_filter)
        && (!input.topic_filter || quiz.topic.toLowerCase() === input.topic_filter.toLowerCase()));
    const start = (input.page_number - 1) * 12;
    return send(response, 200, { total: items.length, items: items.slice(start, start + 12) });
  }
  if (url.pathname === '/rest/v1/rpc/read_public_quiz') {
    const input = JSON.parse(await body(request));
    await waitForGate('public:' + input.target_quiz);
    return send(response, 200, publications.get(input.target_quiz)?.listing ?? null);
  }
  if (url.pathname === '/rest/v1/rpc/read_quiz_comments') {
    const input = JSON.parse(await body(request));
    if (!publications.has(input.target_quiz)) return send(response, 404, { code: 'P0002' });
    const account = [...accounts.values()].find(value =>
      request.headers.authorization === `Bearer ${value.access_token}`);
    const enabled = !closedComments.has(input.target_quiz);
    const rows = [...comments.values()].filter(comment => comment.quizId === input.target_quiz)
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt)
        || right.id.localeCompare(left.id))
      .filter(comment => !input.before_time || comment.createdAt < input.before_time
        || comment.createdAt === input.before_time && comment.id < input.before_id);
    const items = rows.slice(0, 12).map(comment => ({
      id: comment.id, body: comment.body, displayName: comment.displayName, version: comment.version,
      createdAt: comment.createdAt, isEdited: comment.version > 0,
      canEdit: comment.owner === account?.user.id, publicationRevision: 1,
    }));
    return send(response, 200, {
      enabled, canPost: Boolean(account) && enabled, isSignedIn: Boolean(account),
      canManage: Boolean(account && jobs.get(input.target_quiz)?.owner === account.user.id),
      items, nextCursor: rows.length > 12
        ? { id: items.at(-1).id, createdAt: items.at(-1).createdAt } : null,
    });
  }
  if (url.pathname === '/rest/v1/rpc/read_public_leaderboard') {
    const input = JSON.parse(await body(request));
    if (!publications.has(input.target_quiz)) return send(response, 404, { code: 'P0002' });
    const account = [...accounts.values()].find(value =>
      request.headers.authorization === `Bearer ${value.access_token}`);
    return send(response, 200, {
      entries: [], hasMore: false, sharedName: null, isSignedIn: Boolean(account),
    });
  }
  if (url.pathname === '/rest/v1/rpc/read_quiz_likes') {
    const input = JSON.parse(await body(request));
    if (!publications.has(input.target_quiz)) return send(response, 404, { code: 'P0002' });
    const account = [...accounts.values()].find(value =>
      request.headers.authorization === `Bearer ${value.access_token}`);
    const likes = quizLikes.get(input.target_quiz) ?? new Set();
    return send(response, 200, { count: likes.size, canLike: Boolean(account),
      hasLiked: Boolean(account && likes.has(account.user.id)) });
  }
  const account = [...accounts.values()].find(value =>
    request.headers.authorization === `Bearer ${value.access_token}`,
  );
  if (!account) return send(response, 401, { code: 'invalid_token', message: 'Sign in first.' });
  if (url.pathname === '/rest/v1/rpc/is_quiz_moderator') {
    await waitForGate('layout:' + account.user.email);
    return send(response, 200, moderators.has(account.user.email));
  }
  if (url.pathname.startsWith('/rest/v1/rpc/read_moderation_')
    || url.pathname === '/rest/v1/rpc/resolve_quiz_report') {
    return send(response, 403, { code: '42501', message: 'Moderator access required.' });
  }
  const owner = account.user.id;
  if (url.pathname === '/rest/v1/rpc/change_quiz_comment') {
    const input = JSON.parse(await body(request));
    if (!publications.has(input.target_quiz)) return send(response, 404, { code: 'P0002' });
    if (['open', 'close'].includes(input.change_action)) {
      if (jobs.get(input.target_quiz)?.owner !== owner) {
        return send(response, 403, { code: '42501' });
      }
      if (input.change_action === 'close') closedComments.add(input.target_quiz);
      else closedComments.delete(input.target_quiz);
      return send(response, 200, null);
    }
    const saved = comments.get(input.comment_id);
    if (saved && saved.owner !== owner) return send(response, 404, { code: 'P0002' });
    if (input.change_action === 'delete') comments.delete(input.comment_id);
    else if (closedComments.has(input.target_quiz)) {
      return send(response, 409, { code: 'PT409', message: 'Comments are closed.' });
    } else if (input.change_action === 'create') {
      if (!saved) comments.set(input.comment_id, {
        id: input.comment_id, quizId: input.target_quiz, owner, body: input.new_body,
        displayName: input.new_display_name, version: 0, createdAt: new Date().toISOString(),
      });
    } else {
      if (!saved) return send(response, 404, { code: 'P0002' });
      if (saved.version !== input.expected_version) {
        return send(response, 409, { code: 'PT409', message: 'Comment changed.' });
      }
      saved.body = input.new_body;
      saved.displayName = input.new_display_name;
      saved.version += 1;
    }
    return send(response, 200, null);
  }
  if (url.pathname === '/rest/v1/rpc/set_quiz_like') {
    const input = JSON.parse(await body(request));
    if (!publications.has(input.target_quiz)) return send(response, 404, { code: 'P0002' });
    const likes = quizLikes.get(input.target_quiz) ?? new Set();
    if (input.should_like) likes.add(owner);
    else likes.delete(owner);
    quizLikes.set(input.target_quiz, likes);
    return send(response, 200, { count: likes.size, canLike: true, hasLiked: likes.has(owner) });
  }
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
        study_source_sections: source.study_source_sections.map(({ label, position, status, body }) =>
          ({ label, position, status, has_text: Boolean(body?.trim()) }),
        ),
      })) } : {}),
    })));
  }
  if (url.pathname === '/rest/v1/study_source_uploads') {
    if (request.method === 'POST') {
      const ticket = JSON.parse(await body(request));
      if (sets.get(ticket.study_set_id)?.owner !== owner) {
        return send(response, 403, { message: 'Not the study set owner.' });
      }
      uploadTickets.set(ticket.id, { ...ticket, owner });
      return send(response, 201, null);
    }
    const id = url.searchParams.get('id')?.slice(3);
    const setId = url.searchParams.get('study_set_id')?.slice(3);
    const ticket = uploadTickets.get(id);
    return send(response, 200, ticket?.owner === owner && ticket.study_set_id === setId
      ? [ticket] : []);
  }
  if (url.pathname.startsWith(`/storage/v1/object/upload/sign/study-materials/${owner}/`)) {
    const object = url.pathname.split('/').slice(-2).join('/');
    const token = randomUUID();
    signatures.set(token, object);
    return send(response, 200, { url: `/object/upload/sign/study-materials/${object}?token=${token}` });
  }
  if (url.pathname.startsWith(`/storage/v1/object/info/study-materials/${owner}/`)) {
    const object = url.pathname.split('/').slice(-2).join('/');
    const file = storedFiles.get(object);
    return file ? send(response, 200, { size: file.data.length })
      : send(response, 404, { message: 'No such object.' });
  }
  if (url.pathname.startsWith(`/storage/v1/object/study-materials/${owner}/`)) {
    const key = url.pathname.split('/').slice(-2).join('/');
    if (request.method === 'GET') {
      const file = storedFiles.get(key);
      if (!file) return send(response, 404, { message: 'No such object.' });
      response.writeHead(200, { 'Content-Type': file.type });
      response.end(file.data);
      return;
    }
    const data = await body(request);
    if (!data.length) return send(response, 400, { message: 'File is empty.' });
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
      object_path: input.source_path,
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
    if (typeof update.title === 'string') {
      source.title = update.title;
      return send(response, 200, [{ id, title: source.title }]);
    }
    source.is_selected = update.is_selected;
    return send(response, 200, [{ id, is_selected: source.is_selected }]);
  }
  if (url.pathname === '/rest/v1/study_sources') {
    if (await waitForGate('source:' + url.searchParams.get('id')?.slice(3))) {
      return send(response, 400, { message: 'Test source unavailable.' });
    }
    const entry = sets.get(url.searchParams.get('study_set_id')?.slice(3));
    const id = url.searchParams.get('id')?.slice(3);
    const candidates = entry ? [entry] : [...sets.values()];
    const sources = candidates.filter(set => set.owner === owner)
      .flatMap(set => set.sources.filter(source => id ? source.id === id : source.is_selected));
    return send(response, 200, sources.map(source => ({
      id: source.id, study_set_id: candidates.find(set => set.sources.some(item => item.id === source.id))?.set.id,
      title: source.title, kind: source.kind, object_path: source.object_path,
      study_source_sections: source.study_source_sections,
    })));
  }
  if (url.pathname === '/rest/v1/rpc/enqueue_quiz_generation') {
    const input = JSON.parse(await body(request));
    const entry = sets.get(input.set_id);
    if (entry?.owner !== owner) return send(response, 404, { message: 'Study set not found.' });
    jobs.set(input.request_id, {
      owner, setId: input.set_id, reads: 0,
      difficulty: input.quiz_difficulty, id: input.request_id,
      status: entry.set.title === 'Manage generation exam' ? 'queued'
        : entry.set.title === 'Retry generation exam' ? 'failed' : null,
    });
    return send(response, 200, input.request_id);
  }
  if (url.pathname === '/rest/v1/rpc/retry_quiz_generation') {
    const input = JSON.parse(await body(request));
    const job = jobs.get(input.quiz_id);
    if (job?.owner !== owner || job?.setId !== input.set_id) {
      return send(response, 404, { code: 'P0002' });
    }
    if (job.status !== 'failed') return send(response, 409, { code: '55000' });
    job.status = null;
    job.reads = 0;
    return send(response, 200, job.id);
  }
  if (url.pathname === '/rest/v1/rpc/manage_quiz_generation') {
    const input = JSON.parse(await body(request));
    const job = jobs.get(input.quiz_id);
    if (job?.owner !== owner || job?.setId !== input.set_id) {
      return send(response, 404, { code: 'P0002' });
    }
    if (input.action === 'cancel') job.status = 'cancelled';
    if (input.action === 'delete') jobs.delete(job.id);
    return send(response, 200, null);
  }
  if (url.pathname === '/rest/v1/quiz_generation_requests') {
    const setId = url.searchParams.get('study_set_id')?.slice(3);
    const id = url.searchParams.get('request_id')?.slice(3);
    const job = jobs.get(id);
    return send(response, 200, job?.owner === owner && job.setId === setId ? [{ job_id: id }] : []);
  }
  if (url.pathname === '/rest/v1/rpc/read_own_quiz_publication') {
    const input = JSON.parse(await body(request));
    if (await waitForGate('publication-preview:' + input.target_quiz)) {
      return send(response, 500, { message: 'Publication visibility unavailable.' });
    }
    const job = jobs.get(input.target_quiz);
    const isOwner = job?.owner === owner && job.setId === input.target_set;
    return send(response, 200, isOwner ? publications.get(job.id)?.status ?? null : null);
  }
  if (['/rest/v1/rpc/save_quiz_details', '/rest/v1/rpc/save_quiz_creator_details']
    .includes(url.pathname)) {
    const input = JSON.parse(await body(request));
    const job = jobs.get(input.target_quiz);
    if (job?.owner !== owner || job.setId !== input.target_set) {
      return send(response, 404, { code: 'P0002' });
    }
    if ((job.revision ?? 0) !== input.expected_revision
      || (input.expected_metadata_version != null
        && (job.metadataVersion ?? 0) !== input.expected_metadata_version)) {
      return send(response, 409, { code: 'PT409' });
    }
    const old = job.details ?? { title: 'Clinical cues practice', topic: '', tags: [] };
    if (old.title !== input.new_title || old.topic !== input.new_topic
      || JSON.stringify(old.tags) !== JSON.stringify(input.new_tags)) {
      job.revision = (job.revision ?? 0) + 1;
    }
    job.metadataVersion = (job.metadataVersion ?? 0) + 1;
    job.details = { ...job.details, title: input.new_title, description: input.new_description,
      topic: input.new_topic, tags: input.new_tags,
      ...(input.new_author != null ? { author: input.new_author } : {}) };
    const publication = publications.get(job.id);
    if (publication) {
      publication.listing.description = input.new_description;
      if (input.new_author) {
        publication.listing.displayName = input.new_author;
        publication.status.displayName = input.new_author;
      }
    }
    return send(response, 200, { revision: job.revision ?? 0,
      metadataVersion: job.metadataVersion });
  }
  if (url.pathname === '/rest/v1/quiz_generation_jobs') {
    const setId = url.searchParams.get('study_set_id')?.slice(3);
    const id = url.searchParams.get('id')?.slice(3);
    const visible = [...jobs.values()].filter(job => job.owner === owner && job.setId === setId
      && (!id || job.id === id)
      && (!url.searchParams.has('status') || (job.status ?? 'completed') === 'completed'));
    return send(response, 200, visible.map(job => {
      job.reads += 1;
      const time = new Date(Date.now() - (job.status === 'queued' ? 60_000 : 0)).toISOString();
      return {
        id: job.id, difficulty: job.difficulty,
        status: job.status ?? (job.reads > 1 ? 'completed' : 'queued'),
        created_at: time, updated_at: time, error_message: null,
        ...(id ? { current_revision: job.revision ?? 0, metadata_version: job.metadataVersion ?? 0, quiz: {
          title: 'Clinical cues practice', model: 'browser-test-fixture', ...job.details,
          objectives: [{ title: 'Recognize changes', status: 'covered',
            detail: 'Reviews changes from baseline.', questionIds: ['question-1'] }],
          sourceIssues: [],
          supplemental: [],
          questions: [{
            id: 'question-1', prompt: 'What signals a change from baseline?',
            originalPrompt: null, format: 'multiple_choice',
            choices: [{ id: 'choice-1', text: 'A new symptom' }], correctChoiceIds: ['choice-1'],
            rubric: [], topic: 'Clinical cues', skill: 'Assessment',
            rationale: 'Compare the finding with the previous assessment.',
            tip: 'Find what changed.',
            citations: [{ sourceId: sets.get(setId)?.sources[0]?.id ?? setId,
              sourceTitle: 'Lecture objectives',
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
