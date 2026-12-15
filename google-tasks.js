const api = 'https://tasks.googleapis.com/tasks/v1';
const linkKey = 'googleTasksListId';

class GoogleTasksError extends Error {
  constructor(message, { status, needsAuth = false } = {}) {
    super(message);
    this.status = status;
    this.needsAuth = needsAuth;
  }
}

async function authToken(interactive) {
  if (!chrome.identity?.getAuthToken) {
    throw new GoogleTasksError('Tính năng liên kết Google Tasks cần Google Chrome.');
  }
  const { client_id: clientId } = chrome.runtime.getManifest().oauth2;
  if (clientId.startsWith('YOUR_CLIENT_ID.')) {
    throw new GoogleTasksError('Cần cấu hình OAuth Client ID trong manifest.json (xem README).');
  }
  try {
    const { token, grantedScopes } = await chrome.identity.getAuthToken({ interactive });
    if (token && (!grantedScopes || grantedScopes.includes('https://www.googleapis.com/auth/tasks'))) {
      return token;
    }
  } catch {
    // Chrome also rejects when the user closes the authorization prompt.
  }
  throw new GoogleTasksError(
    interactive ? 'Chưa cấp quyền Google Tasks. Hãy kiểm tra tài khoản Chrome rồi thử lại.'
      : 'Phiên Google Tasks đã hết hạn. Hãy liên kết lại.',
    { needsAuth: true },
  );
}

async function requestGoogle(path, token, { method = 'GET', body } = {}) {
  const send = accessToken => fetch(api + path, {
    method,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  let response = await send(token);
  if (response.status === 401) {
    await chrome.identity.removeCachedAuthToken({ token });
    response = await send(await authToken(false));
  }
  if (response.ok) return response.status === 204 ? undefined : response.json();
  if (response.status === 401) {
    throw new GoogleTasksError('Phiên Google Tasks đã hết hạn. Hãy liên kết lại.', { needsAuth: true });
  }
  if (response.status === 403) {
    throw new GoogleTasksError('Google từ chối truy cập. Hãy kiểm tra quyền và cấu hình Google Tasks API.');
  }
  throw new GoogleTasksError('Google Tasks không xử lý được yêu cầu. Hãy làm mới danh sách rồi thử lại.', {
    status: response.status,
  });
}

function taskPath(listId, taskId) {
  const path = `/lists/${encodeURIComponent(listId)}/tasks`;
  if (taskId === undefined) return path;
  if (typeof taskId !== 'string' || !taskId || taskId === '.' || taskId === '..') {
    throw new GoogleTasksError('Mã việc Google Tasks không hợp lệ.');
  }
  return `${path}/${encodeURIComponent(taskId)}`;
}

function taskData(task) {
  return {
    id: task.id,
    name: task.title,
    done: task.status === 'completed',
    completed: task.completed,
    due: task.due?.slice(0, 10),
  };
}

async function loadTasks(listId, token) {
  const query = new URLSearchParams({
    maxResults: '100',
    showCompleted: 'true',
    showHidden: 'true',
    fields: 'nextPageToken,items(id,title,status,completed,due)',
  });
  const tasks = [];
  do {
    const page = await requestGoogle(`${taskPath(listId)}?${query}`, token);
    tasks.push(...(page.items || []).map(taskData));
    if (!page.nextPageToken) break;
    query.set('pageToken', page.nextPageToken);
  } while (true);
  return { listId, tasks };
}

async function handleGoogleTasks(message) {
  if (message.action === 'disconnect') {
    await chrome.identity?.clearAllCachedAuthTokens?.();
    await chrome.storage.local.remove(linkKey);
    return {};
  }
  if (message.action === 'connect') {
    const token = await authToken(true);
    const list = await requestGoogle('/users/@me/lists/@default', token);
    const data = await loadTasks(list.id, token);
    await chrome.storage.local.set({ [linkKey]: list.id });
    return data;
  }

  const { [linkKey]: listId } = await chrome.storage.local.get(linkKey);
  if (!listId && message.action === 'load') return {};
  if (!listId || (message.action !== 'load' && listId !== message.listId)) {
    throw new GoogleTasksError('Liên kết đã thay đổi. Hãy mở lại Google Tasks.', { needsAuth: true });
  }
  const token = await authToken(false);
  switch (message.action) {
    case 'load':
      try {
        return await loadTasks(listId, token);
      } catch (error) {
        if (error.status !== 404) throw error;
        throw new GoogleTasksError('Không tìm thấy danh sách Google Tasks. Hãy liên kết lại.', { needsAuth: true });
      }
    case 'create': {
      const title = typeof message.name === 'string' ? message.name.trim() : '';
      if (!title || title.length > 120 || !/^\d{4}-\d{2}-\d{2}$/.test(message.date)) {
        throw new GoogleTasksError('Tên hoặc ngày của việc không hợp lệ.');
      }
      const task = await requestGoogle(taskPath(listId), token, {
        method: 'POST',
        body: { title, due: `${message.date}T00:00:00.000Z` },
      });
      return taskData(task);
    }
    case 'setDone': {
      if (typeof message.done !== 'boolean' || typeof message.id !== 'string') {
        throw new GoogleTasksError('Trạng thái việc không hợp lệ.');
      }
      const task = await requestGoogle(taskPath(listId, message.id), token, {
        method: 'PATCH',
        body: { status: message.done ? 'completed' : 'needsAction' },
      });
      return taskData(task);
    }
    case 'delete':
      if (typeof message.id !== 'string') throw new GoogleTasksError('Mã việc Google Tasks không hợp lệ.');
      try {
        await requestGoogle(taskPath(listId, message.id), token, { method: 'DELETE' });
      } catch (error) {
        if (error.status !== 404 && error.status !== 410) throw error;
      }
      return {};
    default:
      throw new GoogleTasksError('Thao tác Google Tasks không hợp lệ.');
  }
}

// Serialize requests so one tab cannot change the linked list during another tab's write.
let pending = Promise.resolve();
chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (message?.type !== 'googleTasks' || sender.id !== chrome.runtime.id || sender.frameId !== 0 || !sender.url) return;
  const page = new URL(sender.url);
  if (page.origin !== 'https://studyfoc.us' || !/^\/pomodoro\/?$/.test(page.pathname)) return;
  const operation = pending.then(() => handleGoogleTasks(message));
  pending = operation.then(() => {}, () => {});
  operation.then(data => respond({ ok: true, data }), error => respond({
    ok: false,
    error: error instanceof GoogleTasksError ? error.message : 'Không thể kết nối Google Tasks. Hãy thử lại.',
    needsAuth: error.needsAuth === true,
  }));
  return true;
});
