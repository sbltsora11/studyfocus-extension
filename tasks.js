(() => {
  const key = 'studyfocus-today-tasks-v1';
  let tasks = [];
  let selected = null;
  let lastTimer = null;
  let lastSample = Date.now();
  let lastDay = day();
  const googleTimeKey = `${key}-google-time`;
  const googleLinkKey = 'googleTasksListId';
  let source = 'local';
  let googleTasks = [];
  let googleListId = null;
  let googleLinked = false;
  let googleSelected = null;
  let googleBusy = false;
  let googleError = '';
  let googleNeedsAuth = false;
  let googleTimes = {};
  let panelHost;
  let panel;
  const drafts = { local: '', google: '' };
  try {
    const saved = JSON.parse(localStorage.getItem(key) || '{}');
    tasks = Array.isArray(saved.tasks) ? saved.tasks : [];
    selected = saved.selected || null;
  } catch (_) {}

  function day() { return dayForDate(new Date()); }
  function dayForDate(d) {
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  function save() { localStorage.setItem(key, JSON.stringify({ tasks, selected })); }
  function visibleTasks() {
    const today = day();
    if (source === 'local') return tasks.filter(t => t.date === today);
    return googleTasks.filter(t => t.done
      ? t.completed && dayForDate(new Date(t.completed)) === today
      : !t.due || t.due <= today);
  }
  function timerKey(task) { return `${googleListId}/${task.id}`; }
  function secondsFor(task) {
    return source === 'google' ? googleTimes[timerKey(task)] || 0 : task.seconds;
  }
  function selectedId() { return source === 'google' ? googleSelected : selected; }
  function resetSelection() {
    if (source === 'google') googleSelected = null;
    else selected = null;
  }
  async function googleRequest(action, fields = {}, apply = () => {}) {
    if (googleBusy) return;
    googleBusy = true;
    googleError = '';
    render();
    try {
      const result = await chrome.runtime.sendMessage({
        type: 'googleTasks', action, listId: googleListId, ...fields,
      });
      if (!result?.ok) {
        if (result?.needsAuth) {
          googleNeedsAuth = true;
          googleTasks = [];
          googleListId = null;
          googleSelected = null;
        }
        throw new Error(result?.error);
      }
      if (action === 'load' || action === 'connect') {
        const { [googleTimeKey]: saved } = await chrome.storage.local.get(googleTimeKey);
        googleTimes = saved?.date === lastDay ? saved.times : {};
      }
      googleNeedsAuth = false;
      apply(result.data);
    } catch (error) {
      googleError = error.message || 'Không thể kết nối Google Tasks. Hãy thử lại.';
    } finally {
      googleBusy = false;
      render();
    }
  }
  function setGoogleList(data) {
    if (googleListId !== data.listId) googleSelected = null;
    googleListId = data.listId || null;
    googleLinked = !!googleListId;
    googleTasks = data.tasks || [];
    if (!visibleTasks().some(t => t.id === googleSelected && !t.done)) googleSelected = null;
  }
  function switchSource(next, action) {
    if (googleBusy) return;
    if (next !== source) {
      sample();
      const input = panel.querySelector('#sf-task-input');
      drafts[source] = input.value;
      source = next;
      lastTimer = null;
      input.value = drafts[source];
    }
    if (action) googleRequest(action, {}, setGoogleList);
    else render();
  }
  function timerValue() {
    const text = document.querySelector('.timer')?.textContent.trim();
    if (!text || !/^\d{1,3}:\d{2}(?::\d{2})?$/.test(text)) return null;
    return text.split(':').reduce((n, part) => n * 60 + Number(part), 0);
  }
  function sample() {
    if (lastDay !== day()) {
      lastDay = day();
      selected = null;
      googleSelected = null;
      googleTimes = {};
      lastTimer = null;
      save();
      render();
    }
    const now = Date.now();
    const current = timerValue();
    const id = selectedId();
    const task = id && visibleTasks().find(t => t.id === id && !t.done);
    if (task && current !== null && lastTimer !== null) {
      const delta = Math.abs(current - lastTimer);
      const elapsed = (now - lastSample) / 1000;
      if (delta > 0 && delta <= elapsed + 2 && elapsed < 120) {
        if (source === 'google') {
          googleTimes[timerKey(task)] = secondsFor(task) + delta;
          chrome.storage.local.set({ [googleTimeKey]: { date: lastDay, times: googleTimes } }).catch(() => {});
        } else {
          task.seconds = (task.seconds || 0) + delta;
          save();
        }
        updateTimes();
      }
    }
    lastTimer = current;
    lastSample = now;
  }
  function duration(seconds) {
    seconds = Math.floor(seconds || 0);
    return `${Math.floor(seconds / 3600)}g ${String(Math.floor(seconds / 60) % 60).padStart(2, '0')}p ${String(seconds % 60).padStart(2, '0')}s`;
  }
  function updateTimes() {
    panel?.querySelectorAll('[data-sf-time]').forEach(el => {
      const task = (source === 'google' ? googleTasks : tasks).find(t => t.id === el.dataset.sfTime);
      if (task) el.textContent = duration(secondsFor(task));
    });
  }
  function render() {
    const list = panel?.querySelector('#sf-task-list');
    if (!list) return;
    list.replaceChildren();
    const isGoogle = source === 'google';
    const today = visibleTasks();
    const id = selectedId();
    renderGoogleControls(isGoogle);
    if (!today.length) {
      const empty = document.createElement('p');
      empty.className = 'sf-empty';
      empty.textContent = isGoogle ? 'Không có việc Google Tasks cho hôm nay.' : 'Thêm một việc để bắt đầu tập trung nhé.';
      if (!isGoogle || (googleListId && !googleBusy)) list.append(empty);
    }
    for (const task of today) {
      const row = document.createElement('div');
      row.className = `sf-task${task.id === id ? ' sf-selected' : ''}${task.done ? ' sf-done' : ''}`;
      const check = document.createElement('input');
      check.type = 'checkbox'; check.checked = task.done;
      check.disabled = isGoogle && googleBusy;
      check.setAttribute('aria-label', `Hoàn thành ${task.name}`);
      check.addEventListener('change', () => {
        sample();
        if (isGoogle) {
          googleRequest('setDone', { id: task.id, done: check.checked }, updated => {
            Object.assign(task, updated);
            if (task.done && googleSelected === task.id) googleSelected = null;
          });
        } else {
          task.done = check.checked;
          if (task.done && selected === task.id) resetSelection();
          save();
          render();
        }
      });
      const choose = document.createElement('button');
      choose.type = 'button'; choose.className = 'sf-choose';
      choose.disabled = task.done;
      choose.setAttribute('aria-pressed', String(task.id === id));
      const name = document.createElement('span'); name.className = 'sf-name'; name.textContent = task.name;
      const time = document.createElement('small'); time.dataset.sfTime = task.id; time.textContent = duration(secondsFor(task));
      choose.append(name, time);
      choose.addEventListener('click', () => {
        sample();
        const next = task.id === selectedId() ? null : task.id;
        if (isGoogle) googleSelected = next;
        else { selected = next; save(); }
        render();
      });
      const remove = document.createElement('button');
      remove.type = 'button'; remove.className = 'sf-delete'; remove.textContent = '×'; remove.setAttribute('aria-label', `Xóa ${task.name}`);
      remove.disabled = isGoogle && googleBusy;
      if (isGoogle) remove.setAttribute('aria-label', `Xóa ${task.name} khỏi Google Tasks`);
      remove.addEventListener('click', () => {
        sample();
        if (isGoogle) {
          googleRequest('delete', { id: task.id }, () => {
            googleTasks = googleTasks.filter(t => t.id !== task.id);
            if (googleSelected === task.id) googleSelected = null;
          });
        } else {
          tasks = tasks.filter(t => t.id !== task.id);
          if (selected === task.id) resetSelection();
          save();
          render();
        }
      });
      row.append(check, choose, remove); list.append(row);
    }
    const status = panel.querySelector('#sf-task-status');
    status.hidden = !today.length;
    status.textContent = id && today.some(t => t.id === id && !t.done)
      ? 'Đã chọn · Bấm Start trên đồng hồ để tính giờ' : 'Chọn một việc trước khi bấm Start';
  }
  function renderGoogleControls(isGoogle) {
    const local = panel.querySelector('#sf-local-mode');
    const google = panel.querySelector('#sf-google-mode');
    const signIn = panel.querySelector('#sf-google-sign-in');
    local.setAttribute('aria-pressed', String(!isGoogle));
    google.setAttribute('aria-pressed', String(isGoogle));
    google.hidden = !googleLinked || googleNeedsAuth;
    signIn.hidden = !google.hidden;
    local.disabled = google.disabled = signIn.disabled = googleBusy;
    panel.querySelector('#sf-google-controls').hidden = !isGoogle;
    panel.querySelector('#sf-google-refresh').hidden = !googleListId;
    panel.querySelector('#sf-google-disconnect').hidden = !googleListId && !googleNeedsAuth;
    panel.querySelectorAll('#sf-google-controls button').forEach(button => { button.disabled = googleBusy; });
    const feedback = panel.querySelector('#sf-google-feedback');
    feedback.textContent = googleBusy ? 'Đang kết nối với Google Tasks…' : googleError;
    feedback.hidden = !isGoogle || !feedback.textContent;
    const form = panel.querySelector('form');
    form.hidden = isGoogle && !googleListId;
    form.querySelectorAll('input, button').forEach(el => { el.disabled = isGoogle && googleBusy; });
  }
  function mount() {
    const onPage = /^\/pomodoro\/?$/.test(location.pathname);
    if (!onPage) {
      panelHost?.remove();
      panelHost = panel = null;
      lastTimer = null;
      return;
    }
    if (panelHost?.isConnected || !document.body) return;
    panelHost = document.createElement('div');
    // Keep Google task titles and controls out of the host page's DOM access.
    const root = panelHost.attachShadow({ mode: 'closed' });
    panel = document.createElement('aside'); panel.id = 'sf-tasks-panel';
    panel.innerHTML = `<style>
      #sf-tasks-panel{position:fixed;z-index:40;right:2.2%;top:23%;width:min(280px,25vw);max-height:55vh;display:flex;flex-direction:column;box-sizing:border-box;padding:18px;border:1px solid rgba(255,255,255,.3);border-radius:18px;color:#fff;background:rgba(20,30,35,.42);backdrop-filter:blur(14px);box-shadow:0 12px 36px rgba(0,0,0,.15);font:14px system-ui,sans-serif}
      #sf-tasks-panel *{box-sizing:border-box} #sf-tasks-panel h2{font-size:17px;font-weight:700;margin:0 0 4px} #sf-tasks-panel .sf-sub{font-size:12px;opacity:.75;margin:0 0 14px} #sf-task-list{overflow:auto;min-height:0} .sf-empty{font-size:13px;opacity:.75;line-height:1.5} .sf-task{display:flex;align-items:center;gap:8px;border-radius:10px;padding:6px;margin:4px 0;background:rgba(255,255,255,.07)} .sf-task.sf-selected{background:rgba(255,255,255,.24);outline:1px solid rgba(255,255,255,.55)} .sf-task input{accent-color:#fff;flex:none} .sf-choose{display:flex;flex-direction:column;gap:3px;min-width:0;flex:1;text-align:left;background:none;border:0;color:white;cursor:pointer;padding:2px} .sf-name{overflow-wrap:anywhere} .sf-choose small{opacity:.7;font-size:11px} .sf-done .sf-name{text-decoration:line-through;opacity:.6} .sf-delete{color:white;background:none;border:0;font-size:20px;cursor:pointer;padding:0 4px} #sf-task-form{display:flex;gap:6px;margin-top:12px} #sf-task-input{min-width:0;flex:1;border:1px solid rgba(255,255,255,.3);border-radius:8px;background:rgba(0,0,0,.2);color:#fff;padding:8px;font:inherit} #sf-task-input::placeholder{color:rgba(255,255,255,.7)} #sf-task-form button{border:0;border-radius:8px;padding:0 11px;background:white;color:#263238;font-size:20px;cursor:pointer} #sf-task-status{font-size:11px;line-height:1.4;opacity:.75;margin:10px 0 0}
      @media(max-width:900px){#sf-tasks-panel{top:auto;bottom:75px;right:12px;width:230px;max-height:34vh;padding:12px}} @media(max-width:550px){#sf-tasks-panel{position:relative;top:auto;bottom:auto;right:auto;margin:20px auto 80px;width:calc(100% - 32px);max-height:300px}}
      #sf-tasks-panel [hidden]{display:none} #sf-task-sources,#sf-google-controls{display:flex;flex-wrap:wrap;gap:5px;margin:5px 0} #sf-task-sources button,#sf-google-controls button{border:1px solid rgba(255,255,255,.45);border-radius:8px;background:transparent;color:white;padding:4px 7px;font:12px system-ui,sans-serif;cursor:pointer} #sf-task-sources button[aria-pressed="true"]{background:white;color:#263238} #sf-google-feedback{margin:3px 0;font-size:12px;line-height:1.4}
      #sf-task-sources #sf-google-sign-in{padding:0;border:0;border-radius:4px} #sf-google-sign-in img{display:block;width:180px;max-width:100%;height:auto;pointer-events:none} #sf-google-sign-in:disabled{opacity:.65}
      @media (max-height:670px) and (min-width:551px){#sf-tasks-panel{max-height:50vh}}
    </style><h2>Việc hôm nay</h2>
      <div id="sf-task-sources" role="group" aria-label="Nguồn công việc">
        <button type="button" id="sf-local-mode">Trên trình duyệt</button>
        <button type="button" id="sf-google-mode" hidden>Google Tasks</button>
        <button type="button" id="sf-google-sign-in"><img width="180" height="40" alt="Sign in with Google"></button>
      </div>
      <div id="sf-google-controls" hidden>
        <button type="button" id="sf-google-refresh">Làm mới</button>
        <button type="button" id="sf-google-disconnect">Hủy liên kết</button>
      </div>
      <p id="sf-google-feedback" role="status"></p>
      <div id="sf-task-list"></div>
      <form id="sf-task-form"><input id="sf-task-input" maxlength="120" placeholder="Thêm việc cần làm…" aria-label="Tên việc cần làm" required><button type="submit" aria-label="Thêm việc">+</button></form>
      <p id="sf-task-status"></p>`;
    root.append(panel);
    document.body.append(panelHost);
    panel.querySelector('#sf-google-sign-in img').src = chrome.runtime.getURL('icons/google-sign-in.png');
    panel.querySelector('#sf-local-mode').addEventListener('click', () => switchSource('local'));
    panel.querySelector('#sf-google-mode').addEventListener('click', () => switchSource('google', 'load'));
    panel.querySelector('#sf-google-sign-in').addEventListener('click', () => switchSource('google', 'connect'));
    panel.querySelector('#sf-google-refresh').addEventListener('click', () => googleRequest('load', {}, setGoogleList));
    panel.querySelector('#sf-google-disconnect').addEventListener('click', () => {
      sample();
      googleRequest('disconnect', {}, setGoogleList);
    });
    panel.querySelector('form').addEventListener('submit', event => {
      event.preventDefault();
      const input = panel.querySelector('input#sf-task-input');
      const name = input.value.trim();
      if (!name) return;
      if (source === 'google') {
        if (!googleListId || googleBusy) return;
        googleRequest('create', { name, date: day() }, task => {
          googleTasks.unshift(task);
          input.value = '';
          drafts.google = '';
        });
        return;
      }
      tasks.push({ id: crypto.randomUUID(), name, date: day(), done: false, seconds: 0 });
      input.value = ''; drafts.local = ''; save(); render(); input.focus();
    });
    render();
    chrome.storage.local.get(googleLinkKey).then(stored => {
      if (source === 'local' && !googleBusy) {
        googleLinked = !!stored[googleLinkKey];
        render();
      }
    }).catch(() => {});
  }
  new MutationObserver(mount).observe(document, { childList: true, subtree: true });
  mount();
  setInterval(() => { mount(); sample(); }, 1000);
})();
