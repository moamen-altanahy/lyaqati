"use strict";
// Workout planning logic for Lyaqati. Pure functions: the plan is computed from the
// real exercise catalogue, never typed in. Energy estimates use MET values from the
// Compendium of Physical Activities (resistance training 3.5, vigorous 6.0, calisthenics 3.8).
Object.defineProperty(exports, "__esModule", { value: true });
exports.EQUIP_AR = exports.MUSCLE_AR = exports.FOCUS_LABEL = exports.FOCUS = exports.SPLITS = exports.GOALS = void 0;
exports.levelRank = levelRank;
exports.allowedLevels = allowedLevels;
exports.seedNum = seedNum;
exports.pickForFocus = pickForFocus;
exports.sessionFor = sessionFor;
exports.calories = calories;
exports.buildPlan = buildPlan;
exports.validatePlan = validatePlan;
exports.GOALS = {
    strength: { label: 'قوة', sets: 5, reps: 5, rest: 150, met: 6.0, perRep: 3 },
    muscle: { label: 'تضخيم', sets: 4, reps: 10, rest: 90, met: 3.5, perRep: 3 },
    fatloss: { label: 'حرق دهون', sets: 3, reps: 15, rest: 45, met: 3.8, perRep: 2.5 },
    fitness: { label: 'لياقة عامة', sets: 3, reps: 12, rest: 60, met: 3.8, perRep: 2.5 }
};
exports.SPLITS = {
    2: [['full'], ['full']],
    3: [['push'], ['pull'], ['legs']],
    4: [['upper'], ['lower'], ['upper'], ['lower']],
    5: [['push'], ['pull'], ['legs'], ['upper'], ['lower']],
    6: [['push'], ['pull'], ['legs'], ['push'], ['pull'], ['legs']]
};
exports.FOCUS = {
    full: ['chest', 'lats', 'middle back', 'quadriceps', 'hamstrings', 'shoulders', 'abdominals'],
    push: ['chest', 'shoulders', 'triceps'],
    pull: ['lats', 'middle back', 'biceps', 'traps', 'forearms'],
    legs: ['quadriceps', 'hamstrings', 'glutes', 'calves', 'abdominals'],
    upper: ['chest', 'lats', 'shoulders', 'biceps', 'triceps'],
    lower: ['quadriceps', 'hamstrings', 'glutes', 'calves', 'abdominals']
};
exports.FOCUS_LABEL = { full: 'جسم كامل', push: 'دفع', pull: 'سحب', legs: 'أرجل', upper: 'علوي', lower: 'سفلي' };
exports.MUSCLE_AR = {
    chest: 'صدر', lats: 'ظهر عريض', 'middle back': 'منتصف الظهر', shoulders: 'أكتاف', triceps: 'ترايسبس',
    biceps: 'بايسبس', traps: 'ترابيس', forearms: 'ساعد', quadriceps: 'فخذ أمامي', hamstrings: 'فخذ خلفي',
    glutes: 'مؤخرة', calves: 'سمانة', abdominals: 'بطن', adductors: 'ضامة', abductors: 'مبعدة', neck: 'رقبة'
};
exports.EQUIP_AR = {
    'body only': 'وزن الجسم', dumbbell: 'دمبل', barbell: 'بار', machine: 'أجهزة', cable: 'كابل',
    kettlebells: 'كيتل بيل', bands: 'أستيك', 'e-z curl bar': 'بار متعرج', 'exercise ball': 'كرة', 'medicine ball': 'كرة طبية', 'foam roll': 'فوم رول', other: 'أخرى'
};
function levelRank(level) { return level === 'beginner' ? 0 : level === 'intermediate' ? 1 : 2; }
function allowedLevels(userLevel) {
    if (userLevel === 'beginner')
        return ['beginner'];
    if (userLevel === 'intermediate')
        return ['beginner', 'intermediate'];
    return ['beginner', 'intermediate', 'expert'];
}
// deterministic pseudo-random from a string seed
function seedNum(str) {
    let h = 2166136261;
    for (const ch of String(str)) {
        h ^= ch.charCodeAt(0);
        h = Math.imul(h, 16777619);
    }
    return Math.abs(h);
}
function pickForFocus(exercises, focus, opts) {
    const muscles = exports.FOCUS[focus];
    const levels = allowedLevels(opts.level);
    const equipment = opts.equipment && opts.equipment.length ? opts.equipment : null;
    const usable = exercises.filter(e => levels.includes(e.level) &&
        (e.primaryMuscles || []).some(m => muscles.includes(m)) &&
        (equipment ? equipment.includes(e.equipment) : true));
    // one exercise per muscle group first, so a session covers its focus
    const perMuscle = new Map();
    for (const e of usable) {
        const m = (e.primaryMuscles || [])[0] || '';
        if (!perMuscle.has(m))
            perMuscle.set(m, []);
        perMuscle.get(m).push(e);
    }
    const seed = seedNum(opts.seed + focus);
    const out = [];
    const seen = new Set();
    let i = 0;
    for (const m of muscles) {
        const list = perMuscle.get(m) || [];
        if (!list.length)
            continue;
        const e = list[(seed + i * 7) % list.length];
        if (!seen.has(e.name)) {
            out.push(e);
            seen.add(e.name);
        }
        i++;
    }
    // fill up to the requested count with other exercises for the same focus
    const target = opts.perDay || 6;
    let k = 0;
    while (out.length < target && k < usable.length * 2) {
        const e = usable[(seed + k * 13) % usable.length];
        if (!seen.has(e.name)) {
            out.push(e);
            seen.add(e.name);
        }
        k++;
    }
    return out.slice(0, Math.max(target, 4));
}
function sessionFor(exercises, focus, goal) {
    const g = exports.GOALS[goal];
    const items = exercises.map(e => ({
        name: e.name,
        muscle: (e.primaryMuscles || [])[0] || null,
        equipment: e.equipment,
        sets: g.sets,
        reps: g.reps,
        rest_seconds: g.rest
    }));
    const workSeconds = items.reduce((s, it) => s + it.sets * (it.reps * g.perRep + it.rest_seconds), 0);
    return {
        focus,
        focus_label: exports.FOCUS_LABEL[focus],
        items,
        minutes: Math.round(5 + workSeconds / 60), // 5 minutes of warm-up
        working_minutes: Math.round(workSeconds / 60)
    };
}
function calories(minutes, bodyKg, met) {
    if (!(bodyKg > 0))
        throw new Error('weight must be positive');
    if (!(minutes > 0))
        return 0;
    return Math.round(met * 3.5 * bodyKg / 200 * minutes);
}
function buildPlan(opts) {
    const { exercises, goal = 'fitness', level = 'beginner', days = 3, equipment = [], perDay = 6, seed = 'lyaqati', bodyKg = 80 } = opts;
    if (!exports.GOALS[goal])
        throw new Error('unknown goal');
    if (![2, 3, 4, 5, 6].includes(Number(days)))
        throw new Error('days must be 2 to 6');
    if (!exercises || !exercises.length)
        throw new Error('no exercises');
    const split = exports.SPLITS[Number(days)];
    const sessions = split.map((foci, idx) => {
        const picked = pickForFocus(exercises, foci[0], { level, equipment, seed: seed + '-' + idx, perDay });
        if (picked.length < 4)
            throw new Error('not enough exercises for ' + foci[0] + ' at this equipment');
        return sessionFor(picked, foci[0], goal);
    });
    const totalMinutes = sessions.reduce((s, x) => s + x.minutes, 0);
    const perSessionCal = calories(Math.round(totalMinutes / sessions.length), bodyKg, exports.GOALS[goal].met);
    return {
        goal, goal_label: exports.GOALS[goal].label,
        level, days: Number(days),
        equipment: equipment.length ? equipment : ['body only'],
        sessions,
        weekly_minutes: totalMinutes,
        weekly_calories: calories(totalMinutes, bodyKg, exports.GOALS[goal].met),
        per_session_calories: perSessionCal,
        body_kg: bodyKg
    };
}
function validatePlan(plan) {
    const problems = [];
    if (plan.sessions.length !== plan.days)
        problems.push('عدد الجلسات مش مطابق للأيام');
    for (const s of plan.sessions) {
        if (s.items.length < 4)
            problems.push('جلسة ' + s.focus_label + ' فيها أقل من 4 تمارين');
        for (const it of s.items) {
            if (it.sets < 1 || it.reps < 1)
                problems.push('مجموعات/تكرارات غير صحيحة في ' + it.name);
        }
    }
    // no two identical sessions back to back
    for (let i = 1; i < plan.sessions.length; i++) {
        const a = plan.sessions[i - 1].items.map(x => x.name).sort().join('|');
        const b = plan.sessions[i].items.map(x => x.name).sort().join('|');
        if (a === b)
            problems.push('جلستين متطابقتين ورا بعض');
    }
    return problems;
}
