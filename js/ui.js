import {
  ABILITIES,
  DIFFICULTIES,
  DEFAULT_PIXEL_AVATAR,
  LEGACY_THEME_MAP,
  evaluatePhysiqueTitle,
  getAbilityIconUrl,
  getLevelInfo,
  getSkillMastery,
} from './constants.js';
import {
  getAbilityRankSnapshot,
  getAverageRank,
  getTaskStatus,
  daysSince,
  getEffectiveStreak,
  isSafeRoomActive,
  safeRoomDaysLeft,
  isWellRestedToday,
  isFatiguedToday,
  getTodayTrainedAbilities,
  todayKey,
} from './state.js';
import { renderRadarChart } from './radar.js';
import { ACHIEVEMENTS, getBadgeUrl, getUnlockedTitles } from './achievements.js';
import { daysLeftLabel } from './bosses.js';
import { ensureShopState } from './shop.js';
import { generateDailyBounties } from './bounties.js';
import {
  renderActivityHeatmap,
  renderXpBarChart,
  renderBodyTrendChart,
  buildWeeklyReport,
} from './analytics.js';
import {
  buildSmartBriefing,
  computeCorrelationInsights,
  getAdaptiveSuggestions,
  getTaskTimeBadge,
  sortTasksSmart,
} from './smart.js';
import { icon } from './icons.js';
import {
  setLanguage,
  applyStaticTranslations,
  t,
  getAbilityLabel,
  getAbilityShort,
  getDifficultyLabel,
  getDayShortName,
} from './i18n.js';

export function applyVisualSettings(settings) {
  const root = document.documentElement;
  const rawTheme = settings.theme || 'obsidian-amber';
  const resolvedTheme = LEGACY_THEME_MAP[rawTheme] || rawTheme;
  root.setAttribute('data-theme', resolvedTheme);
  root.setAttribute('data-surface', settings.surfaceStyle || 'glass');
  root.setAttribute('data-density', settings.density || 'comfortable');
  root.setAttribute('data-reduced-motion', settings.reducedMotion ? 'true' : 'false');
  setLanguage(settings.language || 'en');
  applyStaticTranslations();
  hydrateStaticIcons();

  const { primary, gold, radar } = settings.customColors || {};
  if (primary) {
    root.style.setProperty('--accent-primary', primary);
    root.style.setProperty('--accent-primary-dim', hexToRgba(primary, 0.18));
  } else {
    root.style.removeProperty('--accent-primary');
    root.style.removeProperty('--accent-primary-dim');
  }

  if (gold) {
    root.style.setProperty('--accent-gold', gold);
    root.style.setProperty('--accent-gold-dim', hexToRgba(gold, 0.16));
  } else {
    root.style.removeProperty('--accent-gold');
    root.style.removeProperty('--accent-gold-dim');
  }

  if (radar) {
    root.style.setProperty('--radar-stroke', radar);
    root.style.setProperty('--radar-fill', hexToRgba(radar, 0.28));
  } else {
    root.style.removeProperty('--radar-stroke');
    root.style.removeProperty('--radar-fill');
  }
}

function hexToRgba(hex, alpha) {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(124, 109, 247, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function showToast(message, type = 'normal', options = {}) {
  const container = document.getElementById('toast-container');
  const el = document.createElement('div');
  el.className = `toast ${type === 'danger' ? 'danger' : ''}`;

  const msgSpan = document.createElement('span');
  msgSpan.textContent = message;
  el.appendChild(msgSpan);

  let dismissed = false;
  const dismiss = () => {
    if (dismissed) return;
    dismissed = true;
    el.style.opacity = '0';
    el.style.transform = 'translateX(20px)';
    el.style.transition = 'all 0.22s ease';
    setTimeout(() => el.remove(), 240);
  };

  if (typeof options.onUndo === 'function') {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'toast-undo-btn';
    btn.innerHTML = `${icon('undo', 12)} ${options.undoLabel || 'Undo'}`;
    btn.addEventListener('click', () => {
      options.onUndo();
      dismiss();
    });
    el.appendChild(btn);
  }

  container.appendChild(el);
  const dur = options.duration || (options.onUndo ? 5500 : 4000);
  setTimeout(dismiss, dur);
}

export function spawnFloatingXp(text, clientX, clientY, isSecondary = false) {
  if (document.documentElement.getAttribute('data-reduced-motion') === 'true') return;
  const el = document.createElement('div');
  el.className = `floating-xp ${isSecondary ? 'gold-sub' : ''}`;
  el.textContent = text;
  const x = typeof clientX === 'number' && clientX > 0 ? clientX : window.innerWidth * 0.5;
  const y = typeof clientY === 'number' && clientY > 0 ? clientY : window.innerHeight * 0.45;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 980);
}

export function triggerXpShimmer() {
  const bar = document.getElementById('hud-xp-fill');
  if (!bar) return;
  bar.classList.remove('shimmer');
  void bar.offsetWidth;
  bar.classList.add('shimmer');
  setTimeout(() => bar.classList.remove('shimmer'), 750);
}

export function hydrateStaticIcons() {
  const setBtn = (id, ic, label) => {
    const el = document.getElementById(id);
    if (el) el.innerHTML = `${icon(ic, 14)}${label ? `<span>${label}</span>` : ''}`;
  };
  setBtn('btn-open-timer', 'timer', t('btn.focus'));
  setBtn('btn-open-saferoom', 'shield', t('btn.rest'));
  setBtn('btn-export-card', 'camera', t('btn.card'));
  setBtn('btn-open-profile', 'edit', t('btn.edit'));
  setBtn('btn-open-auto-plan', 'brain', t('btn.plan'));
  setBtn('btn-open-review', 'chart', t('btn.weeklyReport'));
  setBtn('btn-reroll-bounties', 'refresh', t('btn.reroll'));
  setBtn('btn-backup-email', 'mail', t('btn.emailBackup'));
  setBtn('btn-drive-quick', 'cloud', t('btn.driveQuick'));
  setBtn('btn-drive-upload', 'upload', t('btn.driveUpload'));
  setBtn('btn-drive-restore', 'download', t('btn.driveRestore'));
  setBtn('btn-export-json', 'download', t('btn.exportJson'));
  setBtn('btn-copy-code', 'copy', t('btn.copyCode'));

  const qlIc = document.getElementById('quick-log-icon');
  if (qlIc) qlIc.innerHTML = icon('bolt', 14);

  const fabMain = document.getElementById('btn-mobile-fab');
  if (fabMain) fabMain.innerHTML = icon('plus', 22);
  document.querySelectorAll('[data-fab-icon]').forEach(el => {
    el.innerHTML = icon(el.dataset.fabIcon, 17);
  });
  document.querySelectorAll('[data-bnav-icon]').forEach(el => {
    el.innerHTML = icon(el.dataset.bnavIcon, 19);
  });
  document.querySelectorAll('[data-open-camera]').forEach(btn => {
    btn.innerHTML = `${icon('camera', 13)}<span>${t('btn.camera') !== 'btn.camera' ? t('btn.camera') : 'Camera'}</span>`;
  });
}

function renderMoonGlyphs(stars) {
  const full = Math.floor(stars);
  const hasHalf = stars - full >= 0.5;
  let html = '';
  for (let i = 0; i < 5; i++) {
    if (i < full) {
      const isLead = i === full - 1 && !hasHalf;
      const fill = isLead ? 'var(--accent-gold)' : 'var(--accent-silver)';
      html += `<svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="7.5" fill="${fill}"/></svg>`;
    } else if (i === full && hasHalf) {
      html += `<svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true">
        <circle cx="10" cy="10" r="7.5" fill="var(--bg-card)" stroke="var(--accent-silver)" stroke-width="1.2"/>
        <path d="M10 2.5 A7.5 7.5 0 0 0 10 17.5 Z" fill="var(--accent-gold)"/>
      </svg>`;
    } else {
      html += `<svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true">
        <circle cx="10" cy="10" r="7.5" fill="none" stroke="#475569" stroke-width="1.3"/>
      </svg>`;
    }
  }
  return html;
}

function renderStarGlyphs(stars) {
  const full = Math.floor(stars);
  const hasHalf = stars - full >= 0.5;
  let html = '';
  for (let i = 0; i < 5; i++) {
    if (i < full) html += `<span class="star-glyph full">★</span>`;
    else if (i === full && hasHalf) html += `<span class="star-glyph half">★</span>`;
    else html += `<span class="star-glyph empty">★</span>`;
  }
  return html;
}

function escapeHtml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function formatRelDate(iso) {
  const d = daysSince(iso);
  if (d === 0) return t('rel.today');
  if (d === 1) return t('rel.yesterday');
  return t('rel.daysAgo', { d });
}

function renderTaskCard(task, state) {
  const st = getTaskStatus(task);
  const diff = DIFFICULTIES.find(d => d.id === task.difficulty) || DIFFICULTIES[2];
  const isDone = task.recurrence === 'one_time' ? st.completedOneTime : st.doneToday;
  const xpPreview =
    task.recurrence === 'goalpost'
      ? st.weeklyCount + 1 === st.weeklyTarget
        ? `+${Math.round(diff.xp * 1.6)} XP ★`
        : `+${Math.round(diff.xp * 0.6)} XP`
      : `+${diff.xp} XP`;

  const abTags = (task.abilities || [])
    .map(id => `<span class="tag tag-stat">+${getAbilityShort(id)}</span>`)
    .join('');

  const skTags = (task.skillIds || [])
    .map(id => {
      const sk = state.skills.find(s => s.id === id);
      return sk ? `<span class="tag tag-skill">+${escapeHtml(sk.name)}</span>` : '';
    })
    .join('');

  let goalpostHtml = '';
  if (task.recurrence === 'goalpost') {
    const pips = [];
    for (let i = 0; i < st.weeklyTarget; i++) {
      const cls = i < st.weeklyCount ? (st.goalpostReached ? 'pip bonus' : 'pip filled') : 'pip';
      pips.push(`<span class="${cls}"></span>`);
    }
    goalpostHtml = `
      <div class="goalpost-row">
        <div class="pips">${pips.join('')}</div>
        <span class="goalpost-label" style="${st.goalpostReached ? 'color:var(--accent-gold);' : ''}">
          ${st.weeklyCount}/${st.weeklyTarget} this week ${st.goalpostReached ? '★ BONUS EARNED' : `(Quota bonus +${diff.xp} XP)`}
        </span>
      </div>
    `;
  }

  const statusTagClass = st.overdueDays > 0 ? 'tag-overdue' : 'tag-due';
  const cardExtraClass = `${isDone ? 'done' : ''} ${st.goalpostReached ? 'goalpost-hit' : ''} ${task.pinned ? 'pinned' : ''}`;
  const todBadge = getTaskTimeBadge(task);
  const todTag = todBadge
    ? `<span class="tag tag-tod" title="Learned typical time (~${todBadge.hour}:00)">${icon(todBadge.icon, 11)} ${todBadge.label}</span>`
    : '';

  return `
    <div class="task-swipe-wrap" data-task-wrap="${task.id}">
      <div class="task-swipe-bg" data-swipe-bg="${task.id}">
        <span>${icon('check', 14)} ${t('swipe.complete')}</span>
        <span>${icon('edit', 14)} ${t('swipe.edit')}</span>
      </div>
      <div class="task-card ${cardExtraClass}" data-task-id="${task.id}" draggable="true">
        <span class="task-drag-handle" data-drag-handle="${task.id}" title="Drag to reorder">${icon('drag', 14)}</span>
        <button class="task-check-btn ${isDone ? 'checked' : ''}" data-complete-task="${task.id}" ${isDone ? 'disabled' : ''} title="${isDone ? 'Completed' : 'Check off & earn XP'}">
          ${isDone ? icon('check', 13) : ''}
        </button>
        <div class="task-body">
          <div class="task-top">
            <div class="task-title">${task.pinned ? `<span style="color:var(--accent-gold);margin-right:5px;">${icon('pin', 12)}</span>` : ''}${escapeHtml(task.title)}</div>
            <div class="task-mini-actions">
              <span class="task-xp">${xpPreview}</span>
              <button type="button" class="task-more-btn" data-task-menu="${task.id}" title="Task actions" aria-label="Task actions">${icon('more', 15)}</button>
            </div>
          </div>
          <div class="task-meta">
            <span class="tag ${diff.tagClass}">${getDifficultyLabel(diff.id)}</span>
            <span class="tag tag-rec">${st.scheduleBadge}</span>
            <span class="tag ${statusTagClass}">${st.statusBadge}</span>
            ${todTag}${abTags}${skTags}
          </div>
          ${goalpostHtml}
        </div>
      </div>
    </div>
  `;
}

export function renderApp(state, activeTrackerTab = 'today', uiOpts = {}) {
  applyVisualSettings(state.settings);
  const { briefingExpanded = false, selectedRadarAbility = null, abilityFilter = null } = uiOpts;

  // Collapsible Smart Briefing Pill (Readiness + "What Breaks Tomorrow?" Radar + Adaptive Suggestions)
  const briefingEl = document.getElementById('smart-briefing-bar');
  if (briefingEl && state.setupCompleted) {
    const { readiness, alerts } = buildSmartBriefing(state);
    const adaptive = getAdaptiveSuggestions(state);
    const rIconName =
      readiness.status === 'peak'
        ? 'bolt'
        : readiness.status === 'good'
        ? 'sparkles'
        : readiness.status === 'caution'
        ? 'alert'
        : 'shield';
    const totalItems = alerts.length + adaptive.length;
    const hasDanger = alerts.some(a => a.severity === 'danger') || readiness.status === 'recovery';
    const hasContent = totalItems > 0 || readiness.status !== 'good' || readiness.factors.length > 0;

    if (hasContent) {
      const rLabelKey = readiness.label === 'Safe Room' ? 'readiness.safe' : `readiness.${readiness.status}`;
      const alertText = totalItems === 1 ? t('briefing.alertOne') : t('briefing.alertMany', { n: totalItems });
      briefingEl.style.display = 'flex';
      briefingEl.classList.toggle('expanded', Boolean(briefingExpanded));
      briefingEl.innerHTML = `
        <button type="button" class="briefing-summary-btn" id="btn-toggle-briefing" aria-expanded="${Boolean(briefingExpanded)}">
          <div class="briefing-summary-left">
            <span class="readiness-pill ${readiness.status}">${icon(rIconName, 13)} ${t('briefing.readiness', { score: readiness.score, label: t(rLabelKey) })}</span>
            ${
              totalItems > 0
                ? `<span class="briefing-count-badge ${hasDanger ? 'danger' : ''}">${alertText}</span>`
                : `<span style="font-size:11.5px;color:var(--text-muted);">${escapeHtml(readiness.advice)}</span>`
            }
          </div>
          <span class="briefing-chevron">${icon('chevronDown', 16)}</span>
        </button>
        <div class="briefing-details">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;">
            <span style="font-size:12px;color:var(--text-muted);">${escapeHtml(readiness.advice)}</span>
            ${readiness.suggestSafeRoom ? `<button class="btn btn-sm btn-gold" id="btn-briefing-saferoom">${icon('shield', 13)} ${t('briefing.activateSafeRoom')}</button>` : ''}
          </div>
          ${
            alerts.length > 0
              ? `<div class="briefing-alerts">${alerts
                  .slice(0, 4)
                  .map(a => `<span class="briefing-chip ${a.severity}">${icon(a.icon, 12)} ${escapeHtml(a.text)}</span>`)
                  .join('')}</div>`
              : ''
          }
          ${
            adaptive.length > 0
              ? adaptive
                  .map(
                    s => `
                    <div class="adaptive-row">
                      <span><strong>${icon(s.icon, 13)} ${escapeHtml(s.title)}:</strong> <span style="color:var(--text-muted);">${escapeHtml(s.desc)}</span></span>
                      <div style="display:flex;gap:6px;">
                        <button class="btn btn-sm btn-gold" data-apply-adaptive="${escapeHtml(s.id)}">${escapeHtml(s.cta)}</button>
                        <button class="btn btn-sm" data-dismiss-adaptive="${escapeHtml(s.id)}">${icon('x', 12)}</button>
                      </div>
                    </div>`
                  )
                  .join('')
              : ''
          }
        </div>
      `;
    } else {
      briefingEl.style.display = 'none';
    }
  } else if (briefingEl) {
    briefingEl.style.display = 'none';
  }

  // Ability Filter Banner (from Interactive Radar Chart)
  const filterEl = document.getElementById('ability-filter-banner');
  if (filterEl) {
    if (abilityFilter) {
      filterEl.style.display = 'inline-flex';
      filterEl.innerHTML = `${icon('filter', 12)} ${t('radar.filtering')} <strong>${escapeHtml(getAbilityLabel(abilityFilter))}</strong> <button type="button" id="btn-clear-ability-filter" title="${t('radar.clearFilter')}">${icon('x', 13)}</button>`;
    } else {
      filterEl.style.display = 'none';
    }
  }

  // Smart Sort toggle visual state
  const smartSortBtn = document.getElementById('btn-toggle-smart-sort');
  if (smartSortBtn) {
    const on = state.settings?.smartSortEnabled !== false;
    smartSortBtn.classList.toggle('active', on);
    smartSortBtn.innerHTML = on ? `${icon('clock', 13)}<span>${t('btn.smart')}</span>` : `${icon('sort', 13)}<span>${t('btn.manual')}</span>`;
  }

  // Calendar Corner
  const now = new Date();
  document.getElementById('cal-date').textContent = `${now.getMonth() + 1}/${now.getDate()}`;
  document.getElementById('cal-day').textContent = getDayShortName(now.getDay());

  const lvl = getLevelInfo(state.totalXp, state.settings.titleTrack || 'arcana');
  const { ranks, fitCap } = getAbilityRankSnapshot(state);
  const avgRank = getAverageRank(state);
  const streak = getEffectiveStreak(state);

  // Level HUD & Gold + Sticky Compact HUD
  document.getElementById('hud-level').textContent = `LV.${lvl.level}`;
  document.getElementById('hud-title').textContent = state.profile.customClass || lvl.title;
  document.getElementById('hud-xp-text').textContent = `${lvl.currentXp.toLocaleString()} / ${lvl.neededXp.toLocaleString()} XP`;
  document.getElementById('hud-xp-fill').style.width = `${lvl.pct.toFixed(1)}%`;
  const goldStr = `${Math.round(state.gold || 0).toLocaleString()} G`;
  const goldEl = document.getElementById('hud-gold');
  if (goldEl) goldEl.innerHTML = `${icon('coin', 14)}<span>${goldStr}</span>`;

  const sLvl = document.getElementById('sticky-lvl');
  if (sLvl) {
    sLvl.textContent = `LV.${lvl.level}`;
    document.getElementById('sticky-xp-fill').style.width = `${lvl.pct.toFixed(1)}%`;
    document.getElementById('sticky-xp-txt').textContent = `${lvl.currentXp}/${lvl.neededXp}`;
    document.getElementById('sticky-streak').innerHTML = `${icon('flame', 13)}${streak}d`;
    document.getElementById('sticky-gold').innerHTML = `${icon('coin', 12)}${goldStr}`;
  }

  // Safe Room Banner
  const srBanner = document.getElementById('saferoom-banner');
  if (srBanner) {
    if (isSafeRoomActive(state)) {
      srBanner.style.display = 'flex';
      srBanner.innerHTML = `<span>${icon('shield', 14)} ${t('status.safeRoom', { days: safeRoomDaysLeft(state) })}</span><span>${t('status.decayPaused')}</span>`;
    } else {
      srBanner.style.display = 'none';
    }
  }

  // Profile Card
  const avatarBox = document.getElementById('avatar-container');
  avatarBox.classList.toggle('pixelated', Boolean(state.profile.pixelateAvatar));
  const avatarContent = document.getElementById('avatar-content');
  if (state.profile.avatarDataUrl) {
    avatarContent.innerHTML = `<img src="${state.profile.avatarDataUrl}" alt="Portrait"/>`;
  } else {
    avatarContent.innerHTML = DEFAULT_PIXEL_AVATAR;
  }

  document.getElementById('char-name').textContent = state.profile.name || t('profile.newPlayer');
  document.getElementById('char-class').textContent = state.profile.customClass || lvl.title;
  document.getElementById('overall-rank').innerHTML = `<span>${t('profile.avgRank', { val: avgRank })}</span>`;

  document.getElementById('vital-age').textContent = state.profile.age ? `${state.profile.age}` : '—';
  document.getElementById('vital-height').textContent = state.profile.heightCm ? `${state.profile.heightCm}cm` : '—';
  document.getElementById('vital-weight').textContent = state.profile.weightKg ? `${state.profile.weightKg}kg` : '—';
  document.getElementById('char-goal').textContent = state.profile.goal || t('profile.defaultGoal');

  // Scientific BMI Fitness Gate (+ Physique Title ONLY when Health Connect has actual body fat data)
  const bmiCard = document.getElementById('bmi-card');
  bmiCard.className = `bmi-card ${fitCap.status}`;
  const hcOn = Boolean(state.healthConnect?.connected);
  const hcHasBody = Boolean(
    hcOn &&
    (state.healthConnect?.hasRealBodyData || state.healthConnect?.isSimulated) &&
    Number(state.healthConnect?.bodyFatPct) >= 4
  );
  const bfText = hcHasBody ? ` · BF ${state.healthConnect.bodyFatPct}%` : '';
  document.getElementById('bmi-value').textContent = (fitCap.bmi ? `BMI ${fitCap.bmi.toFixed(1)}` : 'BMI —') + bfText;
  document.getElementById('bmi-badge').textContent = t('profile.bmiMax', { rank: fitCap.maxRank });
  document.getElementById('bmi-desc').textContent = fitCap.rangeKg
    ? `${fitCap.label}. (${fitCap.rangeKg})`
    : t('profile.bmiEmpty');

  const physiqueEl = document.getElementById('physique-badge');
  const physique = hcHasBody
    ? evaluatePhysiqueTitle(
        state.profile.heightCm,
        state.profile.weightKg,
        state.healthConnect?.bodyFatPct,
        state.healthConnect?.leanMassKg
      )
    : null;
  if (physique) {
    physiqueEl.style.display = 'flex';
    physiqueEl.innerHTML = `<span>${icon('bolt', 13)} PHYSIQUE: <strong style="color:var(--accent-gold);">${physique.title.toUpperCase()}</strong></span><span style="font-family:var(--font-mono);font-size:10.5px;color:var(--text-muted);">${physique.detail} · FFMI ${physique.ffmi}</span>`;
  } else {
    physiqueEl.style.display = 'none';
  }

  // Sound toggle icon
  const soundBtn = document.getElementById('btn-toggle-sound');
  if (soundBtn) soundBtn.innerHTML = state.settings.soundEnabled !== false ? icon('soundOn', 16) : icon('soundOff', 16);

  // Active Status, Streaks, Combo, Sleep, Steps & Decay Warnings (clean SVG icons!)
  const statusList = document.getElementById('status-list');
  const statusItems = [];

  if (streak >= 1) {
    statusItems.push(`<div class="status-pill buff"><span>${icon('flame', 13)} ${t('status.streak', { n: streak })}</span><span>${t('status.best', { n: state.stats?.bestStreak || streak })}</span></div>`);
  }

  const todayAbs = getTodayTrainedAbilities(state);
  if (todayAbs.size >= 3) {
    statusItems.push(`<div class="status-pill buff"><span>${icon('bolt', 13)} ${t('status.comboDone')}</span><span>${todayAbs.size}/5</span></div>`);
  } else if (todayAbs.size > 0) {
    statusItems.push(`<div class="status-pill warn"><span>${icon('bolt', 13)} ${t('status.comboProg')}</span><span>${todayAbs.size}/3</span></div>`);
  }

  if (isWellRestedToday(state)) {
    statusItems.push(`<div class="status-pill buff"><span>${icon('moon', 13)} ${t('status.wellRested', { h: state.healthConnect.lastSleepHours })}</span><span>+10% XP</span></div>`);
  } else if (isFatiguedToday(state)) {
    statusItems.push(`<div class="status-pill debuff"><span>${icon('alert', 13)} ${t('status.fatigued', { h: state.healthConnect.lastSleepHours })}</span><span>${t('status.restUp')}</span></div>`);
  }

  if (hcOn && state.healthConnect?.stepsDate === todayKey() && state.healthConnect?.todaySteps > 0) {
    const steps = state.healthConnect.todaySteps;
    const src = state.healthConnect.stepsSource === 'Samsung Health' ? 'S-Health' : 'Steps';
    const distPart =
      state.healthConnect?.distanceDate === todayKey() && state.healthConnect?.todayDistanceKm > 0
        ? ` · ${state.healthConnect.todayDistanceKm} km`
        : '';
    statusItems.push(`<div class="status-pill ${steps >= 8000 ? 'buff' : 'warn'}"><span>${icon('steps', 13)} ${src.toUpperCase()}</span><span>${steps.toLocaleString()}${distPart}</span></div>`);
  }

  if (fitCap.status === 'capped') {
    statusItems.push(`<div class="status-pill warn"><span>${icon('alert', 13)} ${t('status.fitCap', { rank: fitCap.maxRank })}</span><span>BMI ${fitCap.bmi.toFixed(1)}</span></div>`);
  }
  for (const ab of ABILITIES) {
    const entry = state.abilities[ab.id];
    if (!entry || entry.xp <= 0) continue;
    const idle = daysSince(entry.lastActivity);
    const grace = state.settings.graceDays[ab.id] ?? ab.defaultGraceDays;
    if (idle >= grace) {
      statusItems.push(`<div class="status-pill debuff"><span>${icon('arrowDown', 13)} ${ab.decayName.toUpperCase()}</span><span>${idle}d (−${ab.decayPerDay}/d)</span></div>`);
    } else if (idle >= Math.max(1, grace - 2)) {
      statusItems.push(`<div class="status-pill warn"><span>${icon('clock', 13)} ${t('status.decayRisk', { ab: getAbilityShort(ab.id) })}</span><span>${t('status.daysLeft', { d: grace - idle })}</span></div>`);
    }
  }
  if (statusItems.length === 0) {
    statusItems.push(`<div class="status-pill buff"><span>${icon('sparkles', 13)} ${t('status.allStable')}</span><span>${t('status.ready')}</span></div>`);
  }
  statusList.innerHTML = statusItems.join('');

  // Interactive Radar Chart + Detail Bar
  renderRadarChart(document.getElementById('radar-container'), ranks, selectedRadarAbility || abilityFilter);
  const detailBar = document.getElementById('radar-detail-bar');
  const activeInspect = selectedRadarAbility || abilityFilter;
  if (detailBar) {
    if (activeInspect && ranks[activeInspect]) {
      const rInfo = ranks[activeInspect];
      const curXp = state.abilities[activeInspect]?.xp || 0;
      const idle = daysSince(state.abilities[activeInspect]?.lastActivity);
      const needTxt = rInfo.isMax ? t('radar.maxRank') : t('radar.xpToNext', { xp: Math.max(0, rInfo.nextMinXp - curXp), rank: rInfo.rank + 1 });
      const idleTxt = idle === 0 ? t('radar.trainedToday') : t('radar.trainedAgo', { d: idle });
      const isFiltered = abilityFilter === activeInspect;
      detailBar.style.display = 'flex';
      detailBar.innerHTML = `
        <div style="min-width:0;">
          <div style="font-weight:900;font-size:13px;color:var(--text-bright);">${escapeHtml(getAbilityLabel(activeInspect))} · <span style="color:var(--accent-gold);">Rank ${rInfo.rank} (${escapeHtml(rInfo.title)})</span></div>
          <div style="font-size:11px;color:var(--text-muted);font-family:var(--font-mono);margin-top:2px;">${curXp} XP · ${needTxt} · ${idleTxt}</div>
        </div>
        <button type="button" class="btn btn-sm ${isFiltered ? 'btn-primary' : 'btn-gold'}" data-toggle-ability-filter="${activeInspect}">
          ${icon('filter', 12)} ${isFiltered ? t('radar.clearFilter') : t('radar.filterBtn')}
        </button>
      `;
    } else {
      detailBar.style.display = 'none';
    }
  }

  // Ability Rank Strip (Rank 1–5 — clickable to inspect!)
  document.getElementById('abilities-strip').innerHTML = ABILITIES.map(ab => {
    const r = ranks[ab.id];
    const xp = state.abilities[ab.id]?.xp || 0;
    const idle = daysSince(state.abilities[ab.id]?.lastActivity);
    const grace = state.settings.graceDays[ab.id] ?? ab.defaultGraceDays;
    const capNote = r.capped ? `<div class="ab-cap">BMI Cap (R${r.rawRank})</div>` : '';
    const decayNote = xp > 0 && idle >= grace ? `<div class="ab-decay-risk">Decaying</div>` : '';
    const isSel = activeInspect === ab.id;
    const abName = getAbilityLabel(ab.id);
    return `
      <div class="ability-mini" data-radar-ability="${ab.id}" style="cursor:pointer;${isSel ? 'border-color:var(--accent-gold);box-shadow:0 0 0 1px var(--accent-gold);' : ''}" title="${abName} · Rank ${r.rank} (${r.title}) · ${xp} XP">
        <div class="ab-name">${abName}</div>
        <div class="ab-rank-num">R${r.rank}</div>
        <div class="ab-rank-title">${r.title}</div>
        <div class="ab-xp">${xp} XP</div>
        ${capNote}
        ${decayNote}
      </div>
    `;
  }).join('');

  // Skills List (Visual cards with integrated Mastery progress bar + optional ability filter)
  const mode = state.settings.skillDisplay || 'moons';
  document.getElementById('btn-mode-moons').classList.toggle('active', mode === 'moons');
  document.getElementById('btn-mode-stars').classList.toggle('active', mode === 'stars');

  const skillsList = document.getElementById('skills-list');
  const visibleSkills = abilityFilter
    ? state.skills.filter(sk => sk.linkedAbility === abilityFilter)
    : state.skills;

  if (visibleSkills.length === 0) {
    skillsList.innerHTML = abilityFilter
      ? `<div class="empty-state">${t('empty.skillsFiltered')}</div>`
      : `<div class="empty-state">${t('empty.skills')}</div>`;
  } else {
    skillsList.innerHTML = visibleSkills
      .map(sk => {
        const m = getSkillMastery(sk.xp);
        const abLabel = getAbilityLabel(sk.linkedAbility);
        const glyphs = mode === 'moons' ? renderMoonGlyphs(m.stars) : renderStarGlyphs(m.stars);
        const iconSrc = sk.iconImage || getAbilityIconUrl(sk.linkedAbility);
        const iconMarkup = `<img src="${iconSrc}" alt="${escapeHtml(abLabel)}"/>`;
        const masteryPct = Math.min(100, Math.round((m.stars / 5) * 100));
        let msHtml = '';
        if (sk.milestone && sk.milestone.target > 0) {
          const cur = Number(sk.milestone.current) || 0;
          const tgt = Number(sk.milestone.target);
          const pct = Math.min(100, Math.round((cur / tgt) * 100));
          const stepInc = tgt >= 100 ? 10 : 1;
          msHtml = `
            <div class="skill-milestone-row">
              <span style="color:var(--text-muted);white-space:nowrap;max-width:140px;overflow:hidden;text-overflow:ellipsis;" title="${escapeHtml(sk.milestone.label || '')}">${escapeHtml(sk.milestone.label || 'Milestone')}</span>
              <div class="ms-track"><div class="ms-fill" style="width:${pct}%"></div></div>
              <span style="font-family:var(--font-mono);color:var(--accent-gold);font-weight:800;white-space:nowrap;">${cur}/${tgt} ${escapeHtml(sk.milestone.unit || '')}</span>
              ${cur < tgt ? `<button class="btn btn-sm btn-gold" data-ms-inc="${sk.id}" data-ms-step="${stepInc}" style="padding:2px 7px;font-size:10px;">+${stepInc}</button>` : `<span style="color:var(--accent-emerald);font-weight:900;">${icon('check', 13)}</span>`}
            </div>
          `;
        }
        return `
          <div class="skill-item-wrap" data-edit-skill="${sk.id}" title="Right-click or long-press to edit">
            <div class="skill-top-row">
              <div class="skill-left">
                <div class="skill-icon" style="overflow:hidden;">${iconMarkup}</div>
                <div style="min-width:0">
                  <div class="skill-name">${escapeHtml(sk.name)}</div>
                  <div class="skill-sub">${abLabel} · ${sk.xp} XP</div>
                </div>
              </div>
              <div class="skill-right">
                <div class="mastery-glyphs" title="${m.stars.toFixed(1)} / 5.0 · Next step at ${m.nextXp} XP">${glyphs}</div>
                <button type="button" class="task-more-btn" data-skill-menu="${sk.id}" title="Skill actions">${icon('more', 14)}</button>
              </div>
            </div>
            <div class="skill-mastery-track" title="${masteryPct}% mastery (${m.stars.toFixed(1)}/5)">
              <div class="skill-mastery-fill" style="width:${masteryPct}%"></div>
            </div>
            ${msHtml}
          </div>
        `;
      })
      .join('');
  }

  // Daily Bounties
  const bountiesData = generateDailyBounties(state, false);
  const bountyList = document.getElementById('bounty-list');
  if (bountyList && bountiesData) {
    bountyList.innerHTML = (bountiesData.items || [])
      .map(b => {
        const abLabel = getAbilityShort(b.abilityId);
        return `
          <div class="bounty-row ${b.claimed ? 'claimed' : ''}">
            <div style="min-width:0;">
              <div style="font-weight:800;color:var(--text-bright);">${escapeHtml(b.title)}</div>
              <div style="font-size:10.5px;color:var(--text-muted);font-family:var(--font-mono);margin-top:2px;">+${abLabel} · +${b.xp} XP · +${b.gold} G</div>
            </div>
            <button class="btn btn-sm ${b.claimed ? '' : 'btn-gold'}" data-claim-bounty="${b.id}" ${b.claimed ? 'disabled' : ''}>${b.claimed ? icon('check', 13) : t('btn.claim')}</button>
          </div>
        `;
      })
      .join('');
    const rerollBtn = document.getElementById('btn-reroll-bounties');
    if (rerollBtn) {
      rerollBtn.disabled = (bountiesData.rerollsUsed || 0) >= 1;
      rerollBtn.innerHTML = (bountiesData.rerollsUsed || 0) >= 1 ? t('btn.rerolled') : `${icon('refresh', 13)}<span>${t('btn.reroll')}</span>`;
    }
  }

  // Quick-Log 1-Tap Routines Bar
  const rBar = document.getElementById('routines-bar');
  const routines = state.routines || [];
  if (rBar) {
    if (routines.length === 0) {
      rBar.style.display = 'none';
    } else {
      rBar.style.display = 'flex';
      rBar.innerHTML = routines
        .map(
          r => `
          <span class="routine-chip" data-run-routine="${r.id}" title="1-tap log routine">
            ${icon('bolt', 12)} ${escapeHtml(r.title)}
            <button type="button" class="skill-del" data-del-routine="${r.id}" style="padding:0 2px;font-size:11px;" title="Delete routine">${icon('x', 11)}</button>
          </span>
        `
        )
        .join('');
    }
  }

  // Task Tracker / Chronicle Panel
  const listEl = document.getElementById('task-list');
  document.querySelectorAll('[data-tracker-tab]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.trackerTab === activeTrackerTab);
  });

  if (activeTrackerTab === 'log') {
    const visibleLogs = abilityFilter
      ? state.logs.filter(l => (l.abilities || []).includes(abilityFilter))
      : state.logs;
    if (visibleLogs.length === 0) {
      listEl.innerHTML = `<div class="empty-state">${t('empty.logs')}</div>`;
    } else {
      listEl.innerHTML = visibleLogs
        .slice(0, 60)
        .map(entry => {
          const isPen = entry.type === 'penalty';
          const abTags = (entry.abilities || [])
            .map(id => `<span class="tag ${isPen ? 'tag-penalty' : 'tag-stat'}">${isPen ? '−' : '+'}${getAbilityShort(id)}</span>`)
            .join('');
          const skTags = (entry.skillIds || [])
            .map(id => {
              const sk = state.skills.find(s => s.id === id);
              return sk ? `<span class="tag tag-skill">${isPen ? '−' : '+'}${escapeHtml(sk.name)}</span>` : '';
            })
            .join('');
          const xpText = isPen ? `${entry.xpDelta} XP` : `+${entry.baseXp} XP`;
          return `
            <div class="log-entry ${isPen ? 'penalty' : ''}">
              <div class="task-top">
                <div class="task-title">${escapeHtml(entry.title)}</div>
                <div style="display:flex;align-items:center;gap:4px;">
                  <div class="task-xp" style="${isPen ? 'color:var(--accent-danger);' : ''}">${xpText}</div>
                  ${isPen ? '' : `<button class="task-more-btn" data-edit-log="${entry.id}" title="${t('btn.edit')}">${icon('edit', 13)}</button>`}
                  <button class="task-more-btn" data-delete-log="${entry.id}" title="Delete &amp; reverse XP" style="color:var(--accent-danger);">${icon('trash', 13)}</button>
                </div>
              </div>
              <div class="task-meta">
                <span class="tag ${isPen ? 'tag-penalty' : 'tag-rec'}">${isPen ? (entry.auto ? t('log.autoDecay') : t('log.penalty')) : t('log.completed')}</span>
                ${abTags}${skTags}
                <span style="margin-left:auto;font-size:10px;color:var(--text-muted);font-family:var(--font-mono);">${formatRelDate(entry.timestamp)}</span>
              </div>
            </div>
          `;
        })
        .join('');
    }
    return;
  }

  // Filter tasks for Today / Week / Recurring (+ optional Interactive Radar Ability Filter)
  let filteredTasks = state.tasks.filter(t => {
    if (abilityFilter && !(t.abilities || []).includes(abilityFilter)) return false;
    const st = getTaskStatus(t);
    if (activeTrackerTab === 'today') return st.isDueToday;
    if (activeTrackerTab === 'week') return st.isInThisWeek;
    if (activeTrackerTab === 'recurring') return t.recurrence !== 'one_time';
    return true;
  });

  // Sort: unchecked first, pinned Priority Top 3 first, then Time-of-Day Smart Sort (if enabled on Today tab) or manual order!
  const useSmartSort = activeTrackerTab === 'today' && state.settings?.smartSortEnabled !== false;
  filteredTasks = sortTasksSmart(filteredTasks, useSmartSort);

  if (filteredTasks.length === 0) {
    const msg =
      activeTrackerTab === 'today'
        ? t('empty.tasksToday')
        : activeTrackerTab === 'week'
        ? t('empty.tasksWeek')
        : t('empty.tasksRecurring');
    listEl.innerHTML = `<div class="empty-state">${msg}</div>`;
  } else {
    listEl.innerHTML = filteredTasks.map(t => renderTaskCard(t, state)).join('');
  }
}

// =========================================================================
// BOSS FIGHTS PAGE RENDERER
// =========================================================================
export function renderBossesPage(state) {
  const grid = document.getElementById('boss-grid');
  const bosses = state.bosses || [];
  if (bosses.length === 0) {
    grid.innerHTML = `<div class="card empty-state" style="grid-column:1/-1;">${t('empty.bosses')}</div>`;
    return;
  }

  grid.innerHTML = bosses
    .map(b => {
      const pct = Math.max(0, Math.round((b.hp / Math.max(1, b.maxHp)) * 100));
      const abLabel = ABILITIES.find(a => a.id === b.abilityId)?.label || b.abilityId;
      const sk = b.skillId ? state.skills.find(s => s.id === b.skillId) : null;
      const deadlineText = b.status === 'active' ? daysLeftLabel(b.deadline) : b.status === 'defeated' ? 'DEFEATED ✓' : 'FAILED ✕';

      const stepsHtml = (b.steps || []).length
        ? `<div class="boss-steps">${b.steps
            .map(
              st => `
            <div class="boss-step ${st.done ? 'done' : ''}">
              <button class="btn btn-sm ${st.done ? '' : 'btn-danger'}" data-boss-step="${b.id}|${st.id}" ${st.done || b.status !== 'active' ? 'disabled' : ''} style="padding:3px 7px;">${st.done ? icon('check', 12) : icon('sword', 12)}</button>
              <span>${escapeHtml(st.label)}</span>
            </div>`
            )
            .join('')}</div>`
        : '';

      return `
        <div class="boss-card ${b.status}">
          <div class="task-top">
            <div>
              <div style="font-size:16px;font-weight:900;color:var(--text-bright);display:flex;align-items:center;gap:7px;">${icon('sword', 16)} ${escapeHtml(b.title)}</div>
              <div style="font-size:11px;color:var(--text-muted);margin-top:2px;">
                ${abLabel}${sk ? ` · ${escapeHtml(sk.name)}` : ''} · Reward: <strong style="color:var(--accent-gold);">+${b.rewardXp} XP</strong>
              </div>
            </div>
            <div style="display:flex;align-items:center;gap:6px;">
              <span class="tag ${b.status === 'defeated' ? 'tag-due' : 'tag-overdue'}">${deadlineText}</span>
              <button class="task-more-btn" data-delete-boss="${b.id}" title="Delete Boss" style="color:var(--accent-danger);">${icon('trash', 13)}</button>
            </div>
          </div>

          <div class="boss-hp-track"><div class="boss-hp-fill" style="width:${pct}%"></div></div>
          <div style="display:flex;justify-content:space-between;font-family:var(--font-mono);font-size:11px;color:var(--text-muted);">
            <span>HP: <strong style="color:var(--text-bright);">${b.hp} / ${b.maxHp}</strong> (${pct}%)</span>
            <span>Due: ${b.deadline}</span>
          </div>

          ${stepsHtml}

          ${
            b.status === 'active'
              ? `<div style="display:flex;gap:8px;margin-top:10px;">
                  <button class="btn btn-sm btn-danger" data-boss-strike="${b.id}|60">${icon('sword', 13)} Strike (−60 HP)</button>
                  <button class="btn btn-sm btn-gold" data-boss-strike="${b.id}|150">${icon('bolt', 13)} Heavy Strike (−150 HP)</button>
                </div>`
              : ''
          }
        </div>
      `;
    })
    .join('');
}

// =========================================================================
// TROPHIES / ACHIEVEMENTS PAGE RENDERER (61 PIXEL BADGES)
// =========================================================================
export function renderTrophiesPage(state, category = 'All') {
  const unlockedMap = state.achievements?.unlocked || {};
  const unlockedCount = Object.keys(unlockedMap).length;
  document.getElementById('ach-progress-label').textContent = t('ach.unlocked', { n: unlockedCount, total: ACHIEVEMENTS.length });

  // Equippable Titles Bar
  const titles = getUnlockedTitles(state);
  const titleBar = document.getElementById('unlocked-titles-bar');
  if (titles.length > 0) {
    titleBar.style.display = 'block';
    titleBar.innerHTML = `
      <div style="font-size:10.5px;font-weight:800;color:var(--accent-gold);text-transform:uppercase;margin-bottom:6px;">${t('ach.titlesBar')}</div>
      <div class="chip-selector">
        <button class="chip-option ${!state.profile.customClass ? 'selected' : ''}" data-equip-title="">${t('ach.autoTitle')}</button>
        ${titles
          .map(
            t =>
              `<button class="chip-option ${state.profile.customClass === t.title ? 'selected-gold' : ''}" data-equip-title="${escapeHtml(t.title)}">★ ${escapeHtml(t.title)}</button>`
          )
          .join('')}
      </div>
    `;
  } else {
    titleBar.style.display = 'none';
  }

  // Category Filters
  const cats = ['All', 'Unlocked', ...new Set(ACHIEVEMENTS.map(a => a.cat))];
  document.getElementById('ach-filters').innerHTML = cats
    .map(c => `<button class="btn btn-sm ${c === category ? 'btn-gold' : ''}" data-ach-cat="${c}">${c}</button>`)
    .join('');

  const filtered = ACHIEVEMENTS.filter(a => {
    if (category === 'All') return true;
    if (category === 'Unlocked') return Boolean(unlockedMap[a.id]);
    return a.cat === category;
  });

  document.getElementById('ach-grid').innerHTML = filtered
    .map(a => {
      const isUnlocked = Boolean(unlockedMap[a.id]);
      return `
        <div class="ach-card ${isUnlocked ? 'unlocked' : 'locked'}">
          <img class="ach-badge" src="${getBadgeUrl(a.id)}" alt="${escapeHtml(a.name)}" loading="lazy" />
          <div style="min-width:0;">
            <div class="ach-name">${escapeHtml(a.name)}</div>
            <div class="ach-desc">${escapeHtml(a.desc)}</div>
            ${a.titleReward ? `<span class="ach-reward">Title: ${escapeHtml(a.titleReward)}</span>` : ''}
          </div>
        </div>
      `;
    })
    .join('');
}

// =========================================================================
// STATS & ANALYTICS PAGE RENDERER
// =========================================================================
export function renderStatsPage(state) {
  const st = state.stats || {};
  const liveStreak = getEffectiveStreak(state);
  const focusHrs = ((st.totalFocusMinutes || 0) / 60).toFixed(1);
  const unlockedCount = Object.keys(state.achievements?.unlocked || {}).length;

  document.getElementById('stats-summary-row').innerHTML = `
    <div class="vital-box"><div class="vital-label">${t('stats.streak')}</div><div class="vital-value" style="color:var(--accent-gold);">${icon('flame', 16)} ${liveStreak}d</div></div>
    <div class="vital-box"><div class="vital-label">${t('stats.focusTime')}</div><div class="vital-value">${icon('timer', 16)} ${focusHrs}h</div></div>
    <div class="vital-box"><div class="vital-label">${t('stats.bossesSlain')}</div><div class="vital-value" style="color:var(--accent-danger);">${icon('sword', 16)} ${st.bossesDefeated || 0}</div></div>
    <div class="vital-box"><div class="vital-label">${t('stats.trophies')}</div><div class="vital-value" style="color:var(--accent-emerald);">${icon('trophy', 16)} ${unlockedCount}/${ACHIEVEMENTS.length}</div></div>
  `;

  renderActivityHeatmap(document.getElementById('stats-heatmap'), state);
  renderXpBarChart(document.getElementById('stats-xp-chart'), state);
  renderBodyTrendChart(document.getElementById('stats-body-chart'), state);

  const rep = buildWeeklyReport(state, false);
  document.getElementById('stats-week-preview').innerHTML = renderReportMarkup(rep);

  // Personal Records (PRs)
  const prsEl = document.getElementById('stats-prs');
  if (prsEl) {
    const pr = state.personalRecords || {};
    const prItems = [
      { label: t('pr.steps'), val: pr.bestSteps ? pr.bestSteps.value.toLocaleString() : '—', meta: pr.bestSteps?.date || 'Health Connect' },
      { label: t('pr.run'), val: pr.longestRunKm ? `${pr.longestRunKm.value} km` : '—', meta: pr.longestRunKm?.date || '1km+' },
      { label: t('pr.pace'), val: pr.fastestPaceMinPerKm ? pr.fastestPaceMinPerKm.label : '—', meta: pr.fastestPaceMinPerKm?.date || '2km+' },
      { label: t('pr.workout'), val: pr.longestWorkoutMin ? `${pr.longestWorkoutMin.value}m` : '—', meta: pr.longestWorkoutMin?.title || 'Hevy / Health' },
      { label: t('pr.focus'), val: pr.longestFocusMin ? `${pr.longestFocusMin.value}m` : '—', meta: pr.longestFocusMin?.date || 'Focus Timer' },
      { label: t('pr.dayXp'), val: pr.bestDayXp ? `+${pr.bestDayXp.value} XP` : '—', meta: pr.bestDayXp?.date || '—' },
      { label: t('pr.weekXp'), val: pr.bestWeekXp ? `+${pr.bestWeekXp.value} XP` : '—', meta: pr.bestWeekXp?.weekStart ? `${pr.bestWeekXp.weekStart}` : '—' },
    ];
    prsEl.innerHTML = `<div class="pr-grid">${prItems
      .map(
        p => `
        <div class="pr-card">
          <div class="pr-label">${p.label}</div>
          <div class="pr-val">${escapeHtml(p.val)}</div>
          <div class="pr-meta">${escapeHtml(p.meta)}</div>
        </div>`
      )
      .join('')}</div>`;
  }

  // Smart Readiness & Correlation Insights
  const insightsEl = document.getElementById('stats-insights');
  if (insightsEl) {
    const { readiness } = buildSmartBriefing(state);
    const insights = computeCorrelationInsights(state);
    const factorsText = readiness.factors.length > 0 ? readiness.factors.join(' · ') : 'Baseline readiness';
    insightsEl.innerHTML = `
      <div style="margin-bottom:10px;padding:9px 11px;background:var(--bg-input);border-left:3px solid var(--accent-gold);border-radius:7px;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <span class="readiness-pill ${readiness.status}">${icon('bolt', 13)} READINESS ${readiness.score}% · ${escapeHtml(readiness.label.toUpperCase())}</span>
          <span style="font-size:10.5px;color:var(--text-muted);font-family:var(--font-mono);">${escapeHtml(factorsText)}</span>
        </div>
        <div style="font-size:11.5px;color:var(--text-muted);margin-top:6px;">${escapeHtml(readiness.advice)}</div>
      </div>
      <div class="insight-list">
        ${insights
          .map(
            ins => `
            <div class="insight-card ${ins.tone || ''}">
              <div class="insight-title">${icon(ins.icon, 14)} ${escapeHtml(ins.title)}</div>
              <div class="insight-text">${escapeHtml(ins.text)}</div>
            </div>`
          )
          .join('')}
      </div>
    `;
  }
}

export function renderReportMarkup(rep) {
  return `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:14px;margin-bottom:14px;padding:12px;background:var(--bg-input);border-left:4px solid var(--accent-gold);">
      <div>
        <div style="font-size:10.5px;color:var(--text-muted);font-family:monospace;text-transform:uppercase;">WEEK ${rep.rangeLabel}</div>
        <div style="font-size:18px;font-weight:900;color:var(--text-bright);margin-top:2px;">Net ${rep.netXp >= 0 ? '+' : ''}${rep.netXp} XP</div>
        <div style="font-size:11.5px;color:var(--text-muted);margin-top:2px;">${rep.tasksDone} tasks done · ${rep.penaltiesCount} setbacks</div>
      </div>
      <div style="text-align:center;">
        <div style="font-size:9.5px;color:var(--text-muted);font-weight:800;">GRADE</div>
        <div class="report-grade">${rep.grade}</div>
      </div>
    </div>
    <div class="vitals-grid" style="margin-bottom:0;">
      <div class="vital-box"><div class="vital-label">Strongest</div><div class="vital-value" style="font-size:12px;color:var(--accent-emerald);">${rep.strongest.label} (+${rep.strongest.xp})</div></div>
      <div class="vital-box"><div class="vital-label">Neglected</div><div class="vital-value" style="font-size:12px;color:var(--accent-danger);">${rep.neglected.label} (+${rep.neglected.xp})</div></div>
      <div class="vital-box"><div class="vital-label">Goalposts</div><div class="vital-value" style="font-size:12px;">${rep.goalpostsHit} / ${rep.goalpostsTotal}</div></div>
    </div>
  `;
}

// =========================================================================
// REWARD SHOP PAGE RENDERER
// =========================================================================
export function renderShopPage(state) {
  ensureShopState(state);
  const gold = Math.round(state.gold || 0);
  document.getElementById('shop-gold-balance').textContent = `${gold.toLocaleString()} G`;

  document.getElementById('shop-grid').innerHTML = state.shopItems
    .map(item => {
      const canAfford = gold >= item.cost;
      return `
        <div class="shop-card">
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px;">
            <div style="font-size:14.5px;font-weight:900;color:var(--text-bright);">${escapeHtml(item.name)}</div>
            ${item.special ? '' : `<button class="skill-del" data-del-shop="${item.id}" title="Remove reward">✕</button>`}
          </div>
          <div style="font-size:11.5px;color:var(--text-muted);flex:1;">${escapeHtml(item.desc || 'Personal reward')}</div>
          <div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px;">
            <span style="font-family:var(--font-mono);font-size:15px;font-weight:900;color:var(--accent-gold);">${item.cost} G</span>
            <button class="btn btn-sm ${canAfford ? 'btn-gold' : ''}" data-redeem-shop="${item.id}" ${canAfford ? '' : 'disabled'}>${t('btn.redeem')}</button>
          </div>
        </div>
      `;
    })
    .join('');

  const redList = document.getElementById('shop-redemptions');
  if (!state.redemptions || state.redemptions.length === 0) {
    redList.innerHTML = `<div class="empty-state">${t('empty.redemptions')}</div>`;
  } else {
    redList.innerHTML = state.redemptions
      .slice(0, 20)
      .map(
        r => `
        <div class="skill-item-wrap" style="padding:8px 12px;">
          <div class="skill-top-row">
            <span style="font-weight:800;font-size:13px;color:var(--text-bright);">${escapeHtml(r.name)}</span>
            <span style="font-family:monospace;font-size:12px;color:var(--accent-gold);font-weight:800;">−${r.cost} G · ${formatRelDate(r.timestamp)}</span>
          </div>
        </div>
      `
      )
      .join('');
  }
}
