/* Golf workout frontend application. */

const APP_CONFIG = window.APP_CONFIG;
const WORKOUT_COLS = [
  { key: 'name', label: 'Exercise' },
  { key: 'sets', label: 'Sets × Reps / Time' },
  { key: 'cue', label: 'Key Cue' },
];
const BASELINE_COLS = [
  { key: 'name', label: 'Test' },
  { key: 'how', label: 'How to Perform' },
  { key: 'record', label: 'Record' },
];

const state = {
  plan: null,
  progress: new Map(),
  notes: new Map(),
  saveTimers: new Map(),
  noteTimers: new Map(),
};

function apiUrl(path) {
  return `${APP_CONFIG.basePath}${path}`;
}

function setSaveStatus(message, tone = 'muted') {
  const status = document.getElementById('save-status');
  status.textContent = message;
  status.dataset.tone = tone;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function buildHero(plan) {
  const hero = document.getElementById('hero');
  const statsHtml = plan.hero.stats
    .map((stat, index) => {
      const divider = index < plan.hero.stats.length - 1 ? '<div class="hero-divider"></div>' : '';
      return `<div class="stat"><span class="stat-num">${stat.value}</span><span class="stat-label">${escapeHtml(stat.label)}</span></div>${divider}`;
    })
    .join('');

  hero.innerHTML = `
    <div class="hero-eyebrow">${escapeHtml(plan.hero.eyebrow)}</div>
    <h1>${plan.hero.title_html}</h1>
    <p class="hero-sub">${escapeHtml(plan.subtitle)}</p>
    <div class="hero-stats">${statsHtml}</div>
  `;
}

function buildOverview(plan) {
  const pillars = document.getElementById('pillars');
  pillars.innerHTML = plan.overview.pillars
    .map(
      (pillar) => `
        <div class="pillar" data-icon="${escapeHtml(pillar.icon)}">
          <div class="pillar-num">${escapeHtml(pillar.roman)}</div>
          <div class="pillar-name">${escapeHtml(pillar.name)}</div>
          <div class="pillar-desc">${escapeHtml(pillar.description)}</div>
          <div class="pillar-stat">${escapeHtml(pillar.stat)}</div>
        </div>
      `,
    )
    .join('');

  const phaseGrid = document.getElementById('phase-grid');
  phaseGrid.innerHTML = plan.phases
    .map((phase) => {
      const tags = phase.card_tags
        .map((tag, index) => `<span class="tag${index === phase.card_tags.length - 1 && tag.startsWith('+') ? ' highlight' : ''}">${escapeHtml(tag)}</span>`)
        .join('');
      return `
        <div class="phase-card">
          <div class="phase-num">${phase.number}</div>
          <div class="phase-label">${escapeHtml(phase.card_label)}</div>
          <div class="phase-name">${escapeHtml(phase.card_name)}</div>
          <div class="phase-weeks">${escapeHtml(phase.card_weeks)}</div>
          <div class="phase-focus">${escapeHtml(phase.card_focus)}</div>
          <div class="phase-tags">${tags}</div>
        </div>
      `;
    })
    .join('');

  document.getElementById('equipment-intro').textContent = plan.overview.equipment_intro;
  document.getElementById('overview-tip').textContent = plan.overview.tip;

  const equipmentList = document.getElementById('equipment-list');
  equipmentList.innerHTML = plan.overview.equipment
    .map(
      (item) => `
        <div class="equip-item"><span class="equip-dot"></span>${escapeHtml(item)}</div>
      `,
    )
    .join('');
}

function buildSchedule(plan) {
  const scheduleBody = document.getElementById('schedule-body');
  scheduleBody.innerHTML = plan.schedule
    .map(
      (row) => `
        <tr>
          <td><span class="week-badge">${row.week_index}</span></td>
          <td><span class="phase-badge ${row.phase_key}">${escapeHtml(row.phase_name)}</span></td>
          <td class="baseline-cell">${escapeHtml(row.monday)}</td>
          <td>${escapeHtml(row.tuesday)}</td>
          <td>${escapeHtml(row.wednesday)}</td>
          <td>${escapeHtml(row.thursday)}</td>
          <td>${escapeHtml(row.friday)}</td>
        </tr>
      `,
    )
    .join('');
}

function buildTable(exercises, cols, instructions) {
  const table = document.createElement('table');
  table.className = 'ex-table';

  const thead = document.createElement('thead');
  const headerRow = document.createElement('tr');
  const iconHeader = document.createElement('th');
  iconHeader.style.width = '24px';
  headerRow.appendChild(iconHeader);

  cols.forEach((column) => {
    const th = document.createElement('th');
    th.textContent = column.label;
    headerRow.appendChild(th);
  });

  thead.appendChild(headerRow);
  table.appendChild(thead);

  const tbody = document.createElement('tbody');

  exercises.forEach((exercise) => {
    const hasInstructions = Boolean(instructions[exercise.name]);
    const row = document.createElement('tr');
    row.className = 'ex-row';
    if (hasInstructions) {
      row.title = 'Click for instructions';
    }

    const iconCell = document.createElement('td');
    iconCell.style.width = '24px';
    iconCell.style.paddingRight = '0';
    if (hasInstructions) {
      const icon = document.createElement('span');
      icon.className = 'ex-expand-icon';
      icon.textContent = '▶';
      iconCell.appendChild(icon);
    }
    row.appendChild(iconCell);

    cols.forEach((column) => {
      const cell = document.createElement('td');
      if (column.key === 'name') {
        cell.className = 'ex-name-cell';
      }
      if (column.key === 'sets') {
        cell.className = 'ex-sets';
      }
      if (column.key === 'cue' || column.key === 'record') {
        cell.className = 'ex-cue';
      }
      if (column.key === 'how') {
        cell.style.fontSize = '14px';
        cell.style.color = 'var(--muted)';
      }
      cell.textContent = exercise[column.key] || '';
      row.appendChild(cell);
    });
    tbody.appendChild(row);

    const detailRow = document.createElement('tr');
    detailRow.className = 'ex-detail-row';
    const detailCell = document.createElement('td');
    detailCell.colSpan = cols.length + 1;
    const detailInner = document.createElement('div');
    detailInner.className = 'ex-detail-inner';

    if (hasInstructions) {
      const label = document.createElement('div');
      label.className = 'ex-detail-label';
      label.textContent = 'How to Perform';
      detailInner.appendChild(label);

      const list = document.createElement('ul');
      list.className = 'ex-steps';
      instructions[exercise.name].forEach((step) => {
        const item = document.createElement('li');
        item.textContent = step;
        list.appendChild(item);
      });
      detailInner.appendChild(list);

      row.addEventListener('click', () => {
        const open = !row.classList.contains('expanded');
        row.classList.toggle('expanded', open);
        detailInner.classList.toggle('open', open);
      });
    }

    detailCell.appendChild(detailInner);
    detailRow.appendChild(detailCell);
    tbody.appendChild(detailRow);
  });

  table.appendChild(tbody);
  return table;
}

function buildPhases(plan) {
  const phasesRoot = document.getElementById('phases-root');
  phasesRoot.innerHTML = '';

  const baselineSections = new Map(plan.baseline_sections.map((section) => [section.id, section]));

  plan.phases.forEach((phase) => {
    const section = document.createElement('section');
    section.id = phase.key;

    section.innerHTML = `
      <div class="phase-header">
        <div class="phase-header-num" style="color:${phase.header_color}">${phase.number}</div>
        <div>
          <div class="phase-header-title">${escapeHtml(phase.header_title)} <span style="color:${phase.accent_color || 'var(--gold)'};font-style:italic">Phase</span></div>
          <div class="phase-header-sub">${escapeHtml(phase.header_subtitle)}</div>
        </div>
      </div>
      <div class="phase-desc"${phase.accent_color ? ` style="border-left-color:${phase.accent_color}"` : ''}>${escapeHtml(phase.description)}</div>
    `;

    const baselineBox = document.createElement('div');
    baselineBox.className = 'baseline-box';
    if (phase.accent_color) {
      baselineBox.style.borderColor = phase.accent_color.replace(')', ',.25)').startsWith('var(')
        ? ''
        : phase.accent_color;
    }
    baselineBox.innerHTML = `
      <div class="baseline-title"${phase.accent_color && !phase.accent_color.startsWith('var(') ? ` style="color:${phase.accent_color}"` : ''}>${escapeHtml(phase.baseline_box.title)}</div>
      <p class="baseline-sub">${escapeHtml(phase.baseline_box.subtitle)}</p>
    `;

    phase.baseline_box.sections.forEach((sectionId) => {
      const sectionData = baselineSections.get(sectionId);
      if (!sectionData) {
        return;
      }
      const label = document.createElement('p');
      label.style.fontFamily = "'Barlow Condensed',sans-serif";
      label.style.fontSize = '13px';
      label.style.letterSpacing = '2px';
      label.style.textTransform = 'uppercase';
      label.style.color = 'var(--gold)';
      label.style.margin = '16px 0 10px';
      label.style.opacity = '.8';
      label.textContent = sectionData.label;
      baselineBox.appendChild(label);
      baselineBox.appendChild(buildTable(sectionData.tests, BASELINE_COLS, plan.instructions));
    });
    section.appendChild(baselineBox);

    phase.days.forEach((day) => {
      section.appendChild(buildDay(day, plan.instructions));
    });

    phasesRoot.appendChild(section);
  });
}

function buildDay(day, instructions) {
  const wrapper = document.createElement('div');
  wrapper.className = 'day-accordion';

  const button = document.createElement('button');
  button.className = 'day-toggle';
  button.innerHTML = `
    <span class="day-indicator">${escapeHtml(day.indicator)}</span>
    <span class="day-title-text">${escapeHtml(day.title)}</span>
    <span class="day-meta">${day.exercises.length} exercises · 30 Min</span>
    <span class="day-chevron">▼</span>
  `;

  const content = document.createElement('div');
  content.className = 'day-content';

  let currentIndex = 0;

  function renderCard() {
    const exercise = day.exercises[currentIndex];
    const total = day.exercises.length;
    const hasInstructions = Boolean(instructions[exercise.name]);

    let html = `
      <div class="ex-card-nav">
        <button class="ex-card-nav-btn" data-dir="prev" ${currentIndex === 0 ? 'disabled' : ''}>← Prev</button>
        <span class="ex-card-counter">${currentIndex + 1} / ${total}</span>
        <button class="ex-card-nav-btn" data-dir="next" ${currentIndex === total - 1 ? 'disabled' : ''}>Next →</button>
      </div>
      <div class="ex-card">
        <div class="ex-card-name">${escapeHtml(exercise.name)}</div>
        <div class="ex-card-sets">${escapeHtml(exercise.sets)}</div>
        <div class="ex-card-cue">${escapeHtml(exercise.cue)}</div>
    `;

    if (hasInstructions) {
      const steps = instructions[exercise.name]
        .map((step) => `<li>${escapeHtml(step)}</li>`)
        .join('');
      html += `
        <div class="ex-card-instructions">
          <div class="ex-card-instructions-label">How to Perform</div>
          <ul class="ex-card-steps">${steps}</ul>
        </div>
      `;
    }

    html += '</div>';
    content.innerHTML = html;

    content.querySelectorAll('.ex-card-nav-btn').forEach((btn) => {
      btn.addEventListener('click', (event) => {
        event.stopPropagation();
        if (btn.dataset.dir === 'prev' && currentIndex > 0) {
          currentIndex -= 1;
          renderCard();
        } else if (btn.dataset.dir === 'next' && currentIndex < total - 1) {
          currentIndex += 1;
          renderCard();
        }
      });
    });
  }

  button.addEventListener('click', () => {
    const open = button.classList.toggle('open');
    content.classList.toggle('open', open);
    if (open && content.innerHTML === '') {
      renderCard();
    }
  });

  wrapper.appendChild(button);
  wrapper.appendChild(content);
  return wrapper;
}

function buildReferences(plan) {
  const list = document.getElementById('references-list');
  list.innerHTML = plan.references
    .map(
      (reference) => `
        <li>${escapeHtml(reference.text)} <a href="${reference.href}" target="_blank" rel="noreferrer">${escapeHtml(reference.link_label)}</a></li>
      `,
    )
    .join('');
}

function trackerValueKey(metricKey, weekIndex) {
  return `${metricKey}:${weekIndex}`;
}

function hydrateProgress(progressPayload) {
  state.progress = new Map(
    progressPayload.entries.map((entry) => [trackerValueKey(entry.metric_key, entry.week_index), entry]),
  );
  state.notes = new Map(progressPayload.notes.map((note) => [String(note.week_index), note]));
}

function buildTracker(plan) {
  const grid = document.getElementById('tracker-grid');
  grid.innerHTML = '';
  grid.style.gridTemplateColumns = `200px repeat(${plan.duration_weeks}, 1fr)`;

  const corner = document.createElement('div');
  corner.className = 'tracker-cell tracker-header';
  corner.textContent = 'Metric';
  grid.appendChild(corner);

  for (let weekIndex = 1; weekIndex <= plan.duration_weeks; weekIndex += 1) {
    const header = document.createElement('div');
    header.className = 'tracker-cell tracker-header';
    header.style.justifyContent = 'center';
    header.textContent = `Wk ${weekIndex}`;
    grid.appendChild(header);
  }

  plan.metrics.forEach((metric, metricIndex) => {
    const label = document.createElement('div');
    label.className = 'tracker-cell tracker-metric';
    label.textContent = metric.label;
    grid.appendChild(label);

    for (let weekIndex = 1; weekIndex <= plan.duration_weeks; weekIndex += 1) {
      const cell = document.createElement('div');
      cell.className = 'tracker-cell';
      cell.style.background = metricIndex % 2 === 0 ? 'var(--surface)' : 'var(--bg2)';
      cell.style.justifyContent = 'center';

      const input = document.createElement('input');
      input.type = 'text';
      input.className = 'tracker-input';
      input.placeholder = '—';
      input.value = state.progress.get(trackerValueKey(metric.key, weekIndex))?.value || '';
      input.addEventListener('input', () => {
        setSaveStatus(`Saving ${metric.label}, week ${weekIndex}…`, 'saving');
        queueProgressSave(metric.key, weekIndex, input.value);
      });

      cell.appendChild(input);
      grid.appendChild(cell);
    }
  });

  buildNotes(plan);
}

function buildNotes(plan) {
  const notesRoot = document.getElementById('notes-root');
  notesRoot.innerHTML = '<h3 class="notes-title">Weekly Notes</h3>';

  const grid = document.createElement('div');
  grid.className = 'notes-grid';

  for (let weekIndex = 1; weekIndex <= plan.duration_weeks; weekIndex += 1) {
    const card = document.createElement('label');
    card.className = 'note-card';
    card.innerHTML = `<span class="note-label">Week ${weekIndex}</span>`;

    const textarea = document.createElement('textarea');
    textarea.className = 'note-input';
    textarea.rows = 4;
    textarea.placeholder = 'Observations, soreness, swing notes, or reminders…';
    textarea.value = state.notes.get(String(weekIndex))?.note || '';
    textarea.addEventListener('input', () => {
      setSaveStatus(`Saving note for week ${weekIndex}…`, 'saving');
      queueNoteSave(weekIndex, textarea.value);
    });

    card.appendChild(textarea);
    grid.appendChild(card);
  }

  notesRoot.appendChild(grid);
}

function queueProgressSave(metricKey, weekIndex, value) {
  const key = trackerValueKey(metricKey, weekIndex);
  window.clearTimeout(state.saveTimers.get(key));
  const timer = window.setTimeout(async () => {
    try {
      const response = await fetch(apiUrl('/api/progress'), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plan_slug: state.plan.plan_slug,
          metric_key: metricKey,
          week_index: weekIndex,
          value,
        }),
      });
      if (!response.ok) {
        throw new Error(await response.text());
      }
      const saved = await response.json();
      state.progress.set(key, saved);
      setSaveStatus(`Saved ${state.plan.metrics.find((metric) => metric.key === metricKey).label} for week ${weekIndex}.`, 'saved');
    } catch (error) {
      console.error(error);
      setSaveStatus(`Failed to save week ${weekIndex}. Your latest edit is still on screen.`, 'error');
    }
  }, 350);
  state.saveTimers.set(key, timer);
}

function queueNoteSave(weekIndex, note) {
  const key = String(weekIndex);
  window.clearTimeout(state.noteTimers.get(key));
  const timer = window.setTimeout(async () => {
    try {
      const response = await fetch(apiUrl('/api/weekly-note'), {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plan_slug: state.plan.plan_slug,
          week_index: weekIndex,
          note,
        }),
      });
      if (!response.ok) {
        throw new Error(await response.text());
      }
      const saved = await response.json();
      state.notes.set(key, saved);
      setSaveStatus(`Saved note for week ${weekIndex}.`, 'saved');
    } catch (error) {
      console.error(error);
      setSaveStatus(`Failed to save note for week ${weekIndex}.`, 'error');
    }
  }, 450);
  state.noteTimers.set(key, timer);
}

function setupSubnavObserver() {
  const navLinks = document.querySelectorAll('.subnav a');
  const observer = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          navLinks.forEach((link) => {
            link.classList.toggle('active', link.getAttribute('href') === `#${entry.target.id}`);
          });
        }
      });
    },
    { rootMargin: '-30% 0px -60% 0px' },
  );

  document.querySelectorAll('section[id]').forEach((section) => observer.observe(section));
}

async function loadJson(path) {
  const response = await fetch(apiUrl(path));
  if (!response.ok) {
    throw new Error(`Request failed for ${path}: ${response.status}`);
  }
  return response.json();
}

async function bootstrap() {
  try {
    setSaveStatus('Loading saved progress…', 'muted');
    const [plan, progress] = await Promise.all([
      loadJson('/api/plan'),
      loadJson(`/api/progress?plan=${encodeURIComponent(APP_CONFIG.planSlug)}`),
    ]);
    state.plan = plan;
    hydrateProgress(progress);
    buildHero(plan);
    buildOverview(plan);
    buildSchedule(plan);
    buildPhases(plan);
    buildTracker(plan);
    buildReferences(plan);
    setupSubnavObserver();
    setSaveStatus('Progress loaded. Changes save automatically.', 'saved');
  } catch (error) {
    console.error(error);
    setSaveStatus('Failed to load the workout app. Refresh to retry.', 'error');
  }
}

/* Floating workout timer — start / pause / reset. */
function initTimer() {
  const display = document.getElementById('timer-display');
  const startBtn = document.getElementById('timer-start');
  const pauseBtn = document.getElementById('timer-pause');
  const resetBtn = document.getElementById('timer-reset');

  let elapsedSeconds = 0;
  let intervalId = null;

  function formatTime(totalSeconds) {
    const minutes = String(Math.floor(totalSeconds / 60)).padStart(2, '0');
    const seconds = String(totalSeconds % 60).padStart(2, '0');
    return `${minutes}:${seconds}`;
  }

  function tick() {
    elapsedSeconds += 1;
    display.textContent = formatTime(elapsedSeconds);
  }

  function start() {
    if (intervalId) return;
    intervalId = window.setInterval(tick, 1000);
    display.className = 'timer-display running';
    startBtn.style.display = 'none';
    pauseBtn.style.display = 'flex';
  }

  function pause() {
    window.clearInterval(intervalId);
    intervalId = null;
    display.className = 'timer-display paused';
    startBtn.style.display = 'flex';
    pauseBtn.style.display = 'none';
  }

  function reset() {
    window.clearInterval(intervalId);
    intervalId = null;
    elapsedSeconds = 0;
    display.textContent = formatTime(0);
    display.className = 'timer-display';
    startBtn.style.display = 'flex';
    pauseBtn.style.display = 'none';
  }

  startBtn.addEventListener('click', start);
  pauseBtn.addEventListener('click', pause);
  resetBtn.addEventListener('click', reset);
}

document.addEventListener('DOMContentLoaded', () => {
  bootstrap();
  initTimer();
});
