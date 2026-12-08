import { ABILITIES, DIFFICULTIES, getLevelInfo } from './constants.js';
import {
  todayKey,
  addDaysKey,
  diffDaysKeys,
  getWeekStartKey,
  isoToLocalDayKey,
  daysSince,
  getEffectiveStreak,
  isSafeRoomActive,
  getTaskStatus,
  getAbilityRankSnapshot,
  saveState,
} from './state.js';

// =========================================================================
// 1. BURNOUT & RECOVERY ADVISOR (FATIGUE / READINESS SCORE)
// =========================================================================
export function recordSleepHistory(state, hours, dateKey = todayKey()) {
  if (!hours || hours < 0.5 || hours > 20) return;
  if (!Array.isArray(state.sleepHistory)) state.sleepHistory = [];
  const rounded = Math.round(hours * 10) / 10;
  const idx = state.sleepHistory.findIndex(e => e.date === dateKey);
  if (idx >= 0) {
    state.sleepHistory[idx].hours = rounded;
  } else {
    state.sleepHistory.push({ date: dateKey, hours: rounded });
    state.sleepHistory.sort((a, b) => a.date.localeCompare(b.date));
    if (state.sleepHistory.length > 60) {
      state.sleepHistory = state.sleepHistory.slice(-60);
    }
  }
}

export function computeReadiness(state) {
  const today = todayKey();
  const safeActive = isSafeRoomActive(state);
  let score = 80;
  const factors = [];

  // Sleep signal (last night + 3-day average)
  const sleepHist = Array.isArray(state.sleepHistory) ? state.sleepHistory : [];
  const hcSleep = state.healthConnect?.sleepDate === today ? state.healthConnect?.lastSleepHours : null;
  const recentSleeps = sleepHist.filter(e => diffDaysKeys(e.date, today) >= 0 && diffDaysKeys(e.date, today) <= 3);
  const lastSleep = hcSleep ?? (recentSleeps.length > 0 ? recentSleeps[recentSleeps.length - 1].hours : null);

  if (lastSleep !== null) {
    if (lastSleep >= 7.5) {
      score += 15;
      factors.push(`Great sleep (${lastSleep}h)`);
    } else if (lastSleep >= 7.0) {
      score += 8;
      factors.push(`Solid sleep (${lastSleep}h)`);
    } else if (lastSleep < 5.5) {
      score -= 28;
      factors.push(`Low sleep (${lastSleep}h)`);
    } else if (lastSleep < 6.5) {
      score -= 14;
      factors.push(`Short sleep (${lastSleep}h)`);
    }
  }

  const lowSleepStreak = recentSleeps.filter(e => e.hours < 6.0).length;
  if (lowSleepStreak >= 2) {
    score -= 15;
    factors.push(`${lowSleepStreak} short nights in a row`);
  }

  // Training load (workouts / hard fitness logs over last 5 days)
  const workoutDays = new Set();
  let heavyCount = 0;
  for (const log of state.logs || []) {
    if (log.type !== 'task' || !log.timestamp) continue;
    const d = isoToLocalDayKey(log.timestamp);
    const ago = diffDaysKeys(d, today);
    if (ago < 0 || ago > 4) continue;
    const isFitness = (log.abilities || []).includes('fitness') || Boolean(log.hcSessionId);
    if (isFitness && (log.baseXp || 0) >= 60) {
      workoutDays.add(d);
      if ((log.baseXp || 0) >= 110) heavyCount++;
    }
  }

  if (workoutDays.size >= 4) {
    score -= 18;
    factors.push(`${workoutDays.size}/5 heavy training days`);
  } else if (workoutDays.size === 3 && heavyCount >= 2) {
    score -= 10;
    factors.push(`High training load (${heavyCount} hard sessions)`);
  } else if (workoutDays.size >= 1 && workoutDays.size <= 3) {
    score += 5;
  }

  // Recent setbacks / penalties in last 3 days
  let recentPenalties = 0;
  for (const log of state.logs || []) {
    if (log.type !== 'penalty' || !log.timestamp) continue;
    const ago = diffDaysKeys(isoToLocalDayKey(log.timestamp), today);
    if (ago >= 0 && ago <= 2) recentPenalties++;
  }
  if (recentPenalties >= 2) {
    score -= 12;
    factors.push(`${recentPenalties} recent setbacks`);
  }

  score = Math.max(10, Math.min(100, Math.round(score)));

  let status = 'good';
  let label = 'Steady';
  let advice = 'Good energy for normal quests & steady progression.';
  let suggestSafeRoom = false;

  if (safeActive) {
    status = 'good';
    label = 'Safe Room';
    advice = 'Recovery pass active — decay is frozen. Rest & recharge guilt-free.';
  } else if (score >= 85) {
    status = 'peak';
    label = 'Peak Form';
    advice = 'Prime day to tackle Hard/Heroic quests or push a Boss Fight!';
  } else if (score >= 65) {
    status = 'good';
    label = 'Steady';
    advice = 'Balanced readiness — stay consistent with today’s core habits.';
  } else if (score >= 45) {
    status = 'caution';
    label = 'Fatigued';
    advice = 'Energy is dipping — favor light mobility, Easy tasks, and an early night.';
  } else {
    status = 'recovery';
    label = 'Recovery Needed';
    advice = 'Burnout risk detected! Consider a Rest Day or activating a Safe Room pass.';
    suggestSafeRoom = (state.safeRoom?.passes ?? 0) > 0;
  }

  return { score, status, label, advice, factors, suggestSafeRoom };
}

// =========================================================================
// 2. "WHAT BREAKS TOMORROW?" SMART BRIEFING RADAR
// =========================================================================
export function buildSmartBriefing(state) {
  const today = todayKey();
  const safeActive = isSafeRoomActive(state);
  const alerts = [];

  // A. Abilities about to decay (within <= 2 days of grace period or already decaying)
  if (state.settings?.autoDecayEnabled !== false && !safeActive) {
    for (const ab of ABILITIES) {
      const xp = state.abilities?.[ab.id]?.xp || 0;
      if (xp <= 0) continue;
      const idle = daysSince(state.abilities?.[ab.id]?.lastActivity);
      const grace = state.settings?.graceDays?.[ab.id] ?? ab.defaultGraceDays;
      const left = grace - idle;
      if (left <= 0) {
        alerts.push({
          severity: 'danger',
          icon: 'alert',
          text: `${ab.label} is decaying now (${idle}d idle) — log 1 quick task to stop it`,
        });
      } else if (left <= 2) {
        alerts.push({
          severity: 'warn',
          icon: 'clock',
          text: `${ab.label} decays in ${left}d`,
        });
      }
    }
  }

  // B. Streak at risk today
  const streak = getEffectiveStreak(state);
  const activeToday = state.stats?.lastActiveDay === today;
  if (streak >= 2 && !activeToday) {
    alerts.push({
      severity: 'warn',
      icon: 'flame',
      text: `${streak}-day streak at risk — complete 1 task today to keep it alive`,
    });
  }

  // C. Weekly Goalposts needing sessions before Sunday
  const dayOfWeek = new Date().getDay(); // 0=Sun, 5=Fri, 6=Sat
  const daysLeftInWeek = dayOfWeek === 0 ? 0 : 7 - dayOfWeek;
  if (daysLeftInWeek <= 3) {
    for (const t of state.tasks || []) {
      if (t.recurrence !== 'goalpost') continue;
      const st = getTaskStatus(t);
      const remaining = Math.max(0, (t.weeklyTarget || 3) - (st.weeklyCount || 0));
      if (remaining > 0) {
        alerts.push({
          severity: remaining > daysLeftInWeek + 1 ? 'danger' : 'info',
          icon: 'target',
          text: `"${t.title}" needs ${remaining} more session${remaining > 1 ? 's' : ''} before Sunday`,
        });
      }
    }
  }

  // D. Boss deadlines <= 3 days away
  for (const b of state.bosses || []) {
    if (b.status !== 'active' || !b.deadline) continue;
    const left = diffDaysKeys(today, b.deadline);
    if (left >= 0 && left <= 3) {
      alerts.push({
        severity: left <= 1 ? 'danger' : 'warn',
        icon: 'sword',
        text: `Boss "${b.title}" ${left === 0 ? 'due TODAY' : `due in ${left}d`} (${b.currentHp}/${b.maxHp} HP)`,
      });
    }
  }

  const readiness = computeReadiness(state);
  return { readiness, alerts };
}

// =========================================================================
// 3. CORRELATION INSIGHTS ("WHAT ACTUALLY BOOSTS YOU")
// =========================================================================
export function computeCorrelationInsights(state) {
  const insights = [];
  const logs = (state.logs || []).filter(l => l.type === 'task' && l.timestamp);

  // Group daily stats
  const dayStats = {};
  const weekdayTotals = Array.from({ length: 7 }, () => ({ xp: 0, days: new Set() }));
  const periodTotals = { morning: 0, afternoon: 0, evening: 0 };

  for (const log of logs) {
    const dKey = isoToLocalDayKey(log.timestamp);
    if (!dKey) continue;
    if (!dayStats[dKey]) {
      dayStats[dKey] = { totalXp: 0, mentalXp: 0, hasWorkout: false, tasks: 0 };
    }
    const xp = log.baseXp || 0;
    dayStats[dKey].totalXp += xp;
    dayStats[dKey].tasks++;

    const abs = log.abilities || [];
    if (abs.includes('academics') || abs.includes('productivity')) {
      dayStats[dKey].mentalXp += xp;
    }
    if (abs.includes('fitness') || log.hcSessionId) {
      dayStats[dKey].hasWorkout = true;
    }

    const dt = new Date(log.timestamp);
    if (!Number.isNaN(dt.getTime())) {
      const wd = dt.getDay();
      weekdayTotals[wd].xp += xp;
      weekdayTotals[wd].days.add(dKey);
      const hr = dt.getHours();
      if (hr >= 5 && hr < 12) periodTotals.morning += xp;
      else if (hr >= 12 && hr < 18) periodTotals.afternoon += xp;
      else periodTotals.evening += xp;
    }
  }

  const dayKeys = Object.keys(dayStats);

  // Insight A: Sleep vs XP correlation
  const sleepHist = Array.isArray(state.sleepHistory) ? state.sleepHistory : [];
  if (sleepHist.length >= 4) {
    let goodDays = 0;
    let goodXp = 0;
    let shortDays = 0;
    let shortXp = 0;
    for (const s of sleepHist) {
      const ds = dayStats[s.date];
      if (!ds) continue;
      if (s.hours >= 7.0) {
        goodDays++;
        goodXp += ds.totalXp;
      } else {
        shortDays++;
        shortXp += ds.totalXp;
      }
    }
    if (goodDays >= 2 && shortDays >= 2) {
      const avgGood = goodXp / goodDays;
      const avgShort = Math.max(1, shortXp / shortDays);
      const ratio = avgGood / avgShort;
      if (ratio >= 1.15) {
        insights.push({
          icon: 'moon',
          title: 'Sleep Multiplier',
          text: `On days with 7h+ sleep, you average ${ratio.toFixed(1)}× more XP (${Math.round(avgGood)} vs ${Math.round(avgShort)} XP/day).`,
          tone: 'emerald',
        });
      } else {
        insights.push({
          icon: 'moon',
          title: 'Sleep Resilience',
          text: `Your XP stays consistent even on short sleep (${Math.round(avgGood)} vs ${Math.round(avgShort)} XP/day), but aim for 7h+ to protect recovery.`,
          tone: 'gold',
        });
      }
    }
  }

  // Insight B: Workout days vs mental output
  const workoutDaysList = dayKeys.filter(k => dayStats[k].hasWorkout);
  const restDaysList = dayKeys.filter(k => !dayStats[k].hasWorkout);
  if (workoutDaysList.length >= 3 && restDaysList.length >= 3) {
    const avgW = workoutDaysList.reduce((sum, k) => sum + dayStats[k].mentalXp, 0) / workoutDaysList.length;
    const avgR = restDaysList.reduce((sum, k) => sum + dayStats[k].mentalXp, 0) / restDaysList.length;
    if (avgW > avgR * 1.12 && avgW >= 30) {
      const pct = Math.round(((avgW - avgR) / Math.max(1, avgR)) * 100);
      insights.push({
        icon: 'dumbbell',
        title: 'Training Boosts Focus',
        text: `Days when you train yield +${pct}% more Academics & Productivity XP than rest days.`,
        tone: 'emerald',
      });
    }
  }

  // Insight C: Strongest & Weakest Weekday
  const wdNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const activeWds = weekdayTotals
    .map((w, i) => ({ name: wdNames[i], avg: w.days.size > 0 ? w.xp / w.days.size : 0, count: w.days.size }))
    .filter(w => w.count >= 1)
    .sort((a, b) => b.avg - a.avg);

  if (activeWds.length >= 4) {
    const best = activeWds[0];
    const worst = activeWds[activeWds.length - 1];
    insights.push({
      icon: 'calendar',
      title: 'Weekly Rhythm',
      text: `${best.name} is your power day (~${Math.round(best.avg)} XP avg), while ${worst.name} is your slowest (~${Math.round(worst.avg)} XP).`,
      tone: 'primary',
    });
  }

  // Insight D: Prime Time of Day
  const totalPeriodXp = periodTotals.morning + periodTotals.afternoon + periodTotals.evening;
  if (logs.length >= 6 && totalPeriodXp > 0) {
    const entries = [
      { key: 'Morning (5am–12pm)', val: periodTotals.morning, icon: 'sunrise' },
      { key: 'Afternoon (12pm–6pm)', val: periodTotals.afternoon, icon: 'sun' },
      { key: 'Evening (6pm–12am)', val: periodTotals.evening, icon: 'moon' },
    ].sort((a, b) => b.val - a.val);
    const pct = Math.round((entries[0].val / totalPeriodXp) * 100);
    insights.push({
      icon: entries[0].icon,
      title: 'Peak Productivity Window',
      text: `You earn ${pct}% of your XP in the ${entries[0].key} — schedule Hard tasks & Boss prep here.`,
      tone: 'gold',
    });
  }

  if (insights.length === 0) {
    insights.push({
      icon: 'brain',
      title: 'Learning Your Patterns',
      text: 'Complete tasks across a few days (and sync Health Connect sleep/workouts) to unlock personal XP & energy correlations.',
      tone: 'primary',
    });
  }

  return insights;
}

// =========================================================================
// 4. ADAPTIVE GOALPOST & DIFFICULTY TUNING
// =========================================================================
export function getAdaptiveSuggestions(state) {
  const suggestions = [];
  const today = todayKey();
  const curWeekStart = getWeekStartKey();
  const dismissed = state.smart?.dismissedSuggestions || {};

  const isDismissed = sigId => {
    const dDate = dismissed[sigId];
    if (!dDate) return false;
    return diffDaysKeys(dDate, today) < 14;
  };

  for (const t of state.tasks || []) {
    const comps = t.completions || [];
    // A. Weekly Goalpost hitting 100% for 3 consecutive completed weeks -> suggest leveling up!
    if (t.recurrence === 'goalpost' && (t.weeklyTarget || 3) < 7) {
      const target = t.weeklyTarget || 3;
      let weeksHit = 0;
      for (let w = 1; w <= 3; w++) {
        const ws = addDaysKey(curWeekStart, -7 * w);
        const we = addDaysKey(ws, 6);
        const c = comps.filter(d => d >= ws && d <= we).length;
        if (c >= target) weeksHit++;
      }
      const sigId = `gp_up_${t.id}_${target}`;
      if (weeksHit === 3 && !isDismissed(sigId)) {
        suggestions.push({
          id: sigId,
          taskId: t.id,
          action: 'level_up_goalpost',
          newTarget: target + 1,
          icon: 'trendUp',
          title: `Level Up "${t.title}"`,
          desc: `You crushed ${target}x/week for 3 weeks straight! Bump target to ${target + 1}x/week?`,
          cta: `Bump to ${target + 1}x/wk`,
        });
      }
    }

    // B. Hard/Heroic recurring task with very low completion over last 14 days -> suggest easing difficulty
    if (t.recurrence !== 'one_time' && (t.difficulty === 'hard' || t.difficulty === 'heroic')) {
      const createdAgo = t.createdAt ? diffDaysKeys(isoToLocalDayKey(t.createdAt), today) : 20;
      if (createdAgo >= 12) {
        const recentStart = addDaysKey(today, -14);
        const recentHits = comps.filter(d => d >= recentStart && d <= today).length;
        if (recentHits <= 1) {
          const nextDiff = t.difficulty === 'heroic' ? 'hard' : 'medium';
          const nextLabel = DIFFICULTIES.find(d => d.id === nextDiff)?.label || nextDiff;
          const sigId = `diff_down_${t.id}_${t.difficulty}`;
          if (!isDismissed(sigId)) {
            suggestions.push({
              id: sigId,
              taskId: t.id,
              action: 'ease_difficulty',
              newDifficulty: nextDiff,
              icon: 'scale',
              title: `Reduce Friction on "${t.title}"`,
              desc: `Only completed ${recentHits}× in 14 days. Lower to ${nextLabel} to rebuild momentum?`,
              cta: `Switch to ${nextLabel}`,
            });
          }
        }
      }
    }
  }

  return suggestions.slice(0, 3);
}

export function applyAdaptiveSuggestion(state, suggestion) {
  const t = (state.tasks || []).find(task => task.id === suggestion.taskId);
  if (!t) return false;
  if (suggestion.action === 'level_up_goalpost') {
    t.weeklyTarget = Math.min(7, Number(suggestion.newTarget) || (t.weeklyTarget || 3) + 1);
  } else if (suggestion.action === 'ease_difficulty') {
    t.difficulty = suggestion.newDifficulty || 'medium';
  }
  dismissAdaptiveSuggestion(state, suggestion.id, false);
  saveState(state);
  return true;
}

export function dismissAdaptiveSuggestion(state, sigId, persist = true) {
  if (!state.smart) state.smart = { dismissedSuggestions: {}, pendingLearnRule: null };
  if (!state.smart.dismissedSuggestions) state.smart.dismissedSuggestions = {};
  state.smart.dismissedSuggestions[sigId] = todayKey();
  if (persist) saveState(state);
}

// =========================================================================
// 5. NATURAL-LANGUAGE QUICK LOG PARSER
// =========================================================================
const ABILITY_LEXICON = {
  academics: [
    'study', 'studied', 'studying', 'exam', 'calculus', 'math', 'physics', 'biology', 'chemistry',
    'class', 'lecture', 'homework', 'assignment', 'essay', 'research', 'course', 'flashcard', 'anki',
    'estudar', 'estudei', 'prova', 'aula', 'faculdade', 'cálculo', 'calculo', 'matemática', 'resumo',
  ],
  culture: [
    'read', 'reading', 'book', 'novel', 'philosophy', 'museum', 'art', 'music', 'piano', 'guitar',
    'draw', 'drawing', 'paint', 'film', 'cinema', 'podcast', 'language', 'japanese', 'spanish', 'french',
    'meditate', 'meditation', 'journal', 'ler', 'li', 'livro', 'filosofia', 'música', 'desenhar', 'meditar',
  ],
  fitness: [
    'run', 'ran', 'running', 'jog', 'cardio', 'gym', 'workout', 'lift', 'lifting', 'weights', 'strength',
    'pushup', 'pullup', 'squat', 'bench', 'deadlift', 'swim', 'bike', 'cycling', 'treadmill', 'hiit',
    'walk', 'hike', 'yoga', 'stretch', 'mobility', 'calisthenics', 'hevy', 'corri', 'corrida', 'academia',
    'treino', 'treinei', 'esteira', 'bicicleta', 'caminhada', 'musculação',
  ],
  charisma: [
    'friend', 'friends', 'hangout', 'party', 'date', 'call', 'network', 'networking', 'speech',
    'presentation', 'pitch', 'interview', 'social', 'meetup', 'dinner', 'family', 'club', 'debate',
    'amigos', 'conversa', 'reunião', 'apresentação', 'entrevista', 'família',
  ],
  productivity: [
    'code', 'coding', 'program', 'python', 'javascript', 'project', 'ship', 'deploy', 'fix', 'bug',
    'clean', 'organize', 'budget', 'finance', 'tax', 'emails', 'inbox', 'plan', 'planning', 'deep work',
    'work', 'build', 'write', 'wrote', 'edit', 'programar', 'projeto', 'organizar', 'limpar', 'trabalho',
  ],
};

export function parseQuickLog(rawInput, state) {
  const raw = String(rawInput || '').trim();
  if (!raw) return null;
  const lower = raw.toLowerCase();

  // 1. Detect explicit difficulty tag
  let difficultyId = null;
  let cleaned = raw;
  const diffPatterns = [
    { id: 'heroic', rx: /\b(heroic|epic|boss|épico|epico)\b/i },
    { id: 'hard', rx: /\b(hard|intense|heavy|difícil|dificil|pesado)\b/i },
    { id: 'medium', rx: /\b(medium|med|normal|médio|medio)\b/i },
    { id: 'easy', rx: /\b(easy|quick|light|fácil|facil|leve|rápido|rapido)\b/i },
  ];
  for (const dp of diffPatterns) {
    if (dp.rx.test(lower)) {
      difficultyId = dp.id;
      cleaned = cleaned.replace(dp.rx, '').replace(/\s+/g, ' ').trim();
      break;
    }
  }

  // 2. Detect duration (e.g. 90m, 45min, 2h, 1.5h) or distance (5k, 10km) for auto-difficulty
  let inferredMinutes = 0;
  const hrMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hour|hours|hora|horas)\b/);
  const minMatch = lower.match(/(\d+)\s*(?:m|min|mins|minute|minutes|minuto|minutos)\b/);
  const kmMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:k|km)\b/);
  if (hrMatch) inferredMinutes += Math.round(parseFloat(hrMatch[1]) * 60);
  if (minMatch) inferredMinutes += parseInt(minMatch[1], 10);
  const km = kmMatch ? parseFloat(kmMatch[1]) : 0;

  if (!difficultyId) {
    if (inferredMinutes >= 120 || km >= 10) difficultyId = 'heroic';
    else if (inferredMinutes >= 55 || km >= 5) difficultyId = 'hard';
    else if (inferredMinutes >= 25 || km >= 2) difficultyId = 'medium';
    else if (inferredMinutes > 0) difficultyId = 'easy';
    else difficultyId = 'medium';
  }

  // 3. Match user's Skills (exact name or user-defined keywords)
  const matchedSkillIds = [];
  const matchedAbilities = new Set();

  for (const sk of state.skills || []) {
    const skName = (sk.name || '').toLowerCase();
    const kws = String(sk.keywords || '')
      .split(',')
      .map(k => k.trim().toLowerCase())
      .filter(Boolean);
    const nameHit = skName.length >= 2 && lower.includes(skName);
    const kwHit = kws.some(kw => lower.includes(kw));
    if (nameHit || kwHit) {
      matchedSkillIds.push(sk.id);
      if (sk.linkedAbility) matchedAbilities.add(sk.linkedAbility);
    }
  }

  // 4. Match Ability keywords (English + Portuguese)
  for (const [abId, words] of Object.entries(ABILITY_LEXICON)) {
    for (const w of words) {
      const escaped = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const rx = w.includes(' ') ? new RegExp(escaped, 'i') : new RegExp(`\\b${escaped}\\b`, 'i');
      if (rx.test(lower)) {
        matchedAbilities.add(abId);
        break;
      }
    }
  }

  // Also check explicit ability names ("academics", "fitness", etc.)
  for (const ab of ABILITIES) {
    if (new RegExp(`\\b${ab.id}\\b`, 'i').test(lower)) {
      matchedAbilities.add(ab.id);
    }
  }

  // Default fallback to productivity if nothing matched
  if (matchedAbilities.size === 0) {
    matchedAbilities.add('productivity');
  }

  // Clean title nicely (capitalize first char)
  const finalTitle = cleaned.length >= 2 ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1) : raw;

  return {
    title: finalTitle,
    difficultyId,
    abilityIds: [...matchedAbilities].slice(0, 2),
    skillIds: matchedSkillIds.slice(0, 3),
    inferredMinutes,
    inferredKm: km,
  };
}

// =========================================================================
// 6. SMART LEARNING FROM MANUAL LOG RE-LINKS
// =========================================================================
export function extractLearnableKeyword(logTitle) {
  if (!logTitle) return '';
  // Strip leading emoji/symbols and trailing parenthetical metadata like "(40m · Hevy)"
  let cleaned = String(logTitle)
    .replace(/\([^)]*\)\s*$/g, '')
    .replace(/^[^\p{L}\p{N}]+/gu, '')
    .trim()
    .toLowerCase();

  // Ignore overly generic or tiny names
  const generic = new Set(['workout', 'exercise', 'session', 'training', 'task', 'gym', 'activity', 'routine']);
  if (cleaned.length < 3 || cleaned.length > 40 || generic.has(cleaned)) return '';
  return cleaned;
}

export function detectLearnableRelinkRule(state, entryTitle, oldSkillIds, newSkillIds) {
  if (!Array.isArray(newSkillIds) || newSkillIds.length !== 1) return null;
  const targetSkillId = newSkillIds[0];
  if (Array.isArray(oldSkillIds) && oldSkillIds.includes(targetSkillId)) return null;

  const sk = (state.skills || []).find(s => s.id === targetSkillId);
  if (!sk) return null;

  const keyword = extractLearnableKeyword(entryTitle);
  if (!keyword) return null;

  const existingKws = String(sk.keywords || '')
    .split(',')
    .map(k => k.trim().toLowerCase())
    .filter(Boolean);
  if (existingKws.includes(keyword) || sk.name.toLowerCase() === keyword) return null;

  return { keyword, skillId: sk.id, skillName: sk.name };
}

export function learnSkillKeyword(state, skillId, keyword) {
  const sk = (state.skills || []).find(s => s.id === skillId);
  if (!sk || !keyword) return false;
  const cleanKw = keyword.trim().toLowerCase();
  const list = String(sk.keywords || '')
    .split(',')
    .map(k => k.trim())
    .filter(Boolean);
  if (!list.some(k => k.toLowerCase() === cleanKw)) {
    list.push(cleanKw);
    sk.keywords = list.join(', ');
    saveState(state);
    return true;
  }
  return false;
}

// =========================================================================
// 7. WEAKEST-STAT WEEKLY AUTO-PLANNER
// =========================================================================
const PLAN_TEMPLATES = {
  academics: [
    { title: '45m Deep Study Session', difficultyId: 'medium', recurrence: 'goalpost', weeklyTarget: 3 },
    { title: 'Review Notes & Active Recall', difficultyId: 'easy', recurrence: 'spaced', intervalDays: 3 },
  ],
  culture: [
    { title: 'Read 25 Pages or Study Art/Music', difficultyId: 'easy', recurrence: 'goalpost', weeklyTarget: 4 },
    { title: 'Mindful Reflection / Cultural Exploration', difficultyId: 'medium', recurrence: 'one_time' },
  ],
  fitness: [
    { title: '30m Training or Cardio Session', difficultyId: 'medium', recurrence: 'goalpost', weeklyTarget: 3 },
    { title: '15m Mobility & Recovery Stretch', difficultyId: 'easy', recurrence: 'spaced', intervalDays: 2 },
  ],
  charisma: [
    { title: 'Reach Out to a Friend or Mentor', difficultyId: 'easy', recurrence: 'goalpost', weeklyTarget: 2 },
    { title: 'Practice Speaking / Social Meetup', difficultyId: 'medium', recurrence: 'one_time' },
  ],
  productivity: [
    { title: '60m Distraction-Free Deep Work Block', difficultyId: 'hard', recurrence: 'goalpost', weeklyTarget: 4 },
    { title: 'Weekly Plan & Inbox Zero Reset', difficultyId: 'easy', recurrence: 'one_time' },
  ],
};

export function buildWeeklyAutoPlan(state) {
  const { ranks } = getAbilityRankSnapshot(state);
  const scored = ABILITIES.map(ab => {
    const xp = state.abilities?.[ab.id]?.xp || 0;
    const idle = daysSince(state.abilities?.[ab.id]?.lastActivity);
    const rank = ranks[ab.id]?.rank || 1;
    // Higher score = more urgently needs attention
    const needScore = (6 - rank) * 30 + Math.min(20, idle) * 4 - Math.min(200, xp / 20);
    return { ab, xp, idle, rank, needScore };
  }).sort((a, b) => b.needScore - a.needScore);

  const proposals = [];
  const existingTitles = new Set((state.tasks || []).map(t => t.title.toLowerCase()));

  // Pick top 2 most neglected abilities + any urgent Boss Fight prep
  const activeBoss = (state.bosses || [])
    .filter(b => b.status === 'active')
    .sort((a, b) => (a.deadline || '9999').localeCompare(b.deadline || '9999'))[0];

  if (activeBoss) {
    const abObj = ABILITIES.find(a => a.id === activeBoss.abilityId) || ABILITIES[0];
    proposals.push({
      reason: `⚔️ Boss deadline: ${activeBoss.deadline}`,
      title: `Boss Prep: ${activeBoss.title} (45m sprint)`,
      difficultyId: 'hard',
      recurrence: 'one_time',
      scope: 'today',
      abilityIds: [abObj.id],
      skillIds: activeBoss.skillId ? [activeBoss.skillId] : [],
    });
  }

  for (const item of scored.slice(0, 3)) {
    if (proposals.length >= 3) break;
    const matchingSkill = (state.skills || []).find(s => s.linkedAbility === item.ab.id);
    const tplList = PLAN_TEMPLATES[item.ab.id] || PLAN_TEMPLATES.productivity;
    const tpl = tplList.find(p => !existingTitles.has(p.title.toLowerCase())) || tplList[0];

    const title = matchingSkill ? `${tpl.title} (${matchingSkill.name})` : tpl.title;
    proposals.push({
      reason: `${item.ab.label} is Rank ${item.rank} (${item.idle}d idle)`,
      title,
      difficultyId: tpl.difficultyId,
      recurrence: tpl.recurrence,
      weeklyTarget: tpl.weeklyTarget || 3,
      intervalDays: tpl.intervalDays || 2,
      scope: 'today',
      abilityIds: [item.ab.id],
      skillIds: matchingSkill ? [matchingSkill.id] : [],
    });
  }

  return {
    weakestAbility: scored[0]?.ab || ABILITIES[0],
    proposals,
  };
}

// =========================================================================
// 8. PERSONAL RECORDS (PR) & PROGRESSIVE OVERLOAD TRACKER
// =========================================================================
export function createEmptyPRs() {
  return {
    bestSteps: null,           // { value, date }
    longestRunKm: null,        // { value, date, title }
    fastestPaceMinPerKm: null, // { value, label, date, title } (lower is better, >=2km)
    longestFocusMin: null,     // { value, date, label }
    longestWorkoutMin: null,   // { value, date, title }
    bestDayXp: null,           // { value, date }
    bestWeekXp: null,          // { value, weekStart }
  };
}

function formatPaceLabel(minPerKm) {
  const m = Math.floor(minPerKm);
  const s = Math.round((minPerKm - m) * 60);
  const adjM = s === 60 ? m + 1 : m;
  const adjS = s === 60 ? 0 : s;
  return `${adjM}:${String(adjS).padStart(2, '0')}/km`;
}

export function checkAndUpdatePersonalRecords(state, event = {}) {
  if (!state.personalRecords) state.personalRecords = createEmptyPRs();
  const pr = state.personalRecords;
  const today = todayKey();
  const broken = [];

  const updateHigher = (key, val, meta, labelFn, periodKey = null) => {
    if (!val || val <= 0) return;
    const prev = pr[key];
    if (!prev) {
      pr[key] = periodKey ? { value: val, ...meta, lastRewardedPeriod: periodKey } : { value: val, ...meta };
    } else if (val > prev.value) {
      const samePeriod =
        periodKey &&
        (prev.lastRewardedPeriod === periodKey ||
          prev.date === periodKey ||
          prev.weekStart === periodKey);

      pr[key] = periodKey ? { value: val, ...meta, lastRewardedPeriod: periodKey } : { value: val, ...meta };
      if (!samePeriod) {
        broken.push({ key, label: labelFn(val), prevValue: prev.value, newValue: val });
      }
    }
  };

  // Steps PR (cumulative per day -> updates live value, awards PR bonus at most ONCE per new record day!)
  if (event.steps && event.steps >= 1000) {
    const stepDay = event.date || today;
    updateHigher(
      'bestSteps',
      Math.round(event.steps),
      { date: stepDay },
      v => `Best Steps: ${v.toLocaleString()}`,
      stepDay
    );
  }

  // Running Distance & Fastest Pace PR
  if (event.distanceKm && event.distanceKm >= 1) {
    const dist = Math.round(event.distanceKm * 100) / 100;
    updateHigher(
      'longestRunKm',
      dist,
      { date: event.date || today, title: event.title || 'Run' },
      v => `Longest Run: ${v} km`
    );
    if (dist >= 2 && event.durationMinutes && event.durationMinutes > 0) {
      const pace = event.durationMinutes / dist;
      if (pace >= 2.5 && pace <= 15) {
        const roundedPace = Math.round(pace * 100) / 100;
        const prev = pr.fastestPaceMinPerKm;
        const paceLabel = formatPaceLabel(roundedPace);
        if (!prev) {
          pr.fastestPaceMinPerKm = { value: roundedPace, label: paceLabel, date: event.date || today, title: event.title || 'Run' };
        } else if (roundedPace < prev.value - 0.03) {
          pr.fastestPaceMinPerKm = { value: roundedPace, label: paceLabel, date: event.date || today, title: event.title || 'Run' };
          broken.push({ key: 'fastestPaceMinPerKm', label: `Fastest Pace: ${paceLabel}`, prevValue: prev.value, newValue: roundedPace });
        }
      }
    }
  }

  // Longest Workout PR
  if (event.workoutMinutes && event.workoutMinutes >= 15) {
    updateHigher(
      'longestWorkoutMin',
      Math.round(event.workoutMinutes),
      { date: event.date || today, title: event.title || 'Workout' },
      v => `Longest Workout: ${v}m`
    );
  }

  // Longest Focus Session PR
  if (event.focusMinutes && event.focusMinutes >= 10) {
    updateHigher(
      'longestFocusMin',
      Math.round(event.focusMinutes),
      { date: today, label: event.label || 'Focus' },
      v => `Longest Focus: ${v}m`
    );
  }

  // Daily & Weekly XP PR (evaluated from logs)
  if (event.checkXpTotals) {
    let dayXp = 0;
    let weekXp = 0;
    const wkStart = getWeekStartKey();
    for (const log of state.logs || []) {
      if (log.type !== 'task' || !log.timestamp) continue;
      const d = isoToLocalDayKey(log.timestamp);
      if (d === today) dayXp += log.baseXp || 0;
      if (d >= wkStart && d <= today) weekXp += log.baseXp || 0;
    }
    if (dayXp >= 50) {
      updateHigher('bestDayXp', dayXp, { date: today }, v => `Best Day XP: +${v} XP`, today);
    }
    if (weekXp >= 150) {
      updateHigher('bestWeekXp', weekXp, { weekStart: wkStart }, v => `Best Week XP: +${v} XP`, wkStart);
    }
  }

  // Award PR bonus XP & Gold for newly broken records (only when beating a prior PR!)
  let bonusXp = 0;
  let bonusGold = 0;
  if (broken.length > 0) {
    bonusXp = broken.length * 30;
    bonusGold = broken.length * 15;
    state.totalXp = (state.totalXp || 0) + bonusXp;
    state.gold = (state.gold || 0) + bonusGold;
  }

  if (broken.length > 0 || event.steps || event.distanceKm || event.workoutMinutes || event.focusMinutes || event.checkXpTotals) {
    saveState(state);
  }

  return { broken, bonusXp, bonusGold };
}

// =========================================================================
// 9. TIME-OF-DAY SMART SORTING
// =========================================================================
export function getTaskPreferredHour(task) {
  const hrs = Array.isArray(task.completionHours) ? task.completionHours : [];
  if (hrs.length >= 2) {
    // Circular mean or simple average (most completions fall within daytime/evening)
    const sum = hrs.reduce((a, b) => a + b, 0);
    return Math.round(sum / hrs.length);
  }
  // Fallback keyword hints in task title
  const t = String(task.title || '').toLowerCase();
  if (/\b(morning|wake|breakfast|sunrise|manhã|manha|acordar)\b/.test(t)) return 8;
  if (/\b(lunch|noon|afternoon|almoço|almoco|tarde)\b/.test(t)) return 14;
  if (/\b(evening|night|sleep|bed|dinner|noite|dormir|jantar)\b/.test(t)) return 21;
  return null;
}

export function getTaskTimeBadge(task) {
  const hr = getTaskPreferredHour(task);
  if (hr === null) return null;
  if (hr >= 5 && hr < 12) return { icon: 'sunrise', label: 'AM', hour: hr };
  if (hr >= 12 && hr < 18) return { icon: 'sun', label: 'PM', hour: hr };
  return { icon: 'moon', label: 'Eve', hour: hr };
}

export function getHourDistance(a, b) {
  const diff = Math.abs(a - b);
  return Math.min(diff, 24 - diff);
}

export function sortTasksSmart(tasks, smartEnabled = true, nowHour = new Date().getHours()) {
  return [...tasks].sort((a, b) => {
    const sa = getTaskStatus(a);
    const sb = getTaskStatus(b);
    const da = a.recurrence === 'one_time' ? sa.completedOneTime : sa.doneToday;
    const db = b.recurrence === 'one_time' ? sb.completedOneTime : sb.doneToday;
    if (da !== db) return da ? 1 : -1;

    const pa = a.pinned ? 1 : 0;
    const pb = b.pinned ? 1 : 0;
    if (pa !== pb) return pb - pa;

    if (smartEnabled) {
      const ha = getTaskPreferredHour(a);
      const hb = getTaskPreferredHour(b);
      if (ha !== null && hb !== null) {
        const distA = getHourDistance(ha, nowHour);
        const distB = getHourDistance(hb, nowHour);
        if (distA !== distB) return distA - distB;
      } else if (ha !== null && getHourDistance(ha, nowHour) <= 3) {
        return -1;
      } else if (hb !== null && getHourDistance(hb, nowHour) <= 3) {
        return 1;
      }
    }
    return 0;
  });
}
