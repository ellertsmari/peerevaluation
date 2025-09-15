(() => {
  const state = {
    n: 4,
    values: [],
    total: 28, // cap: 7 * n
    minVal: 0,
    maxVal: 10,
    locked: [],
    projectGrade: 7,
  };

  const els = {
    groupSize: document.getElementById('groupSize'),
    applySize: document.getElementById('applySize'),
    resetEven: document.getElementById('resetEven'),
    totalPoints: document.getElementById('totalPoints'),
    average: document.getElementById('average'),
    membersBody: document.getElementById('membersBody'),
    projectGrade: document.getElementById('projectGrade'),
  };

  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

  function round1(v) { return Math.round(v * 10) / 10; }

  function recomputeTotals() {
    const sum = state.values.reduce((a, b) => a + b, 0);
    els.totalPoints.textContent = round1(sum).toString();
    const avg = sum / state.n;
    els.average.textContent = round1(avg).toString();
  }

  function feasibleBoundsForIndex(idx) {
    // Allow totals <= cap. If increasing v[idx] would push total above cap,
    // we can only allow it if other UNLOCKED members can be reduced down to min.
    // Max allowed new value:
    // newV <= cap - (oldSum - oldV) + capacityDownOthers
    const { n, total: cap, minVal, maxVal, locked, values } = state;
    const oldV = values[idx];
    const oldSum = values.reduce((a, b) => a + b, 0);
    let capacityDownOthers = 0;
    for (let j = 0; j < n; j++) {
      if (j === idx) continue;
      if (!locked[j]) capacityDownOthers += (values[j] - minVal);
    }
    const maxAllowed = Math.min(maxVal, round1(cap - (oldSum - oldV) + capacityDownOthers));
    const minAllowed = minVal;
    // If infeasible, clamp both to min
    if (maxAllowed < minAllowed) return [minAllowed, minAllowed];
    return [minAllowed, maxAllowed];
  }

  function redistribute(changedIdx, newValueRaw) {
    const { n, minVal, maxVal, locked, total: cap } = state;
    const [minAllowed, maxAllowed] = feasibleBoundsForIndex(changedIdx);
    const newValue = clamp(round1(newValueRaw), minAllowed, maxAllowed);
    const oldValue = state.values[changedIdx];
    let delta = round1(newValue - oldValue);
    if (Math.abs(delta) < 1e-9) return; // No change

    const oldSum = state.values.reduce((a, b) => a + b, 0);
    // Apply new value
    state.values[changedIdx] = newValue;
    let newSum = round1(oldSum - oldValue + newValue);

    // If we exceed the cap, reduce other UNLOCKED members proportionally down to min
    if (newSum > cap) {
      let neededReduction = round1(newSum - cap);
      const adjustable = new Set(Array.from({ length: n }, (_, j) => j).filter(j => j !== changedIdx && !locked[j]));
      let guard = 0;
      while (neededReduction > 1e-9 && adjustable.size > 0 && guard++ < 20) {
        const indices = Array.from(adjustable);
        const capacitiesDown = indices.map(j => state.values[j] - minVal);
        let totalCapDown = round1(capacitiesDown.reduce((a, b) => a + b, 0));
        if (totalCapDown <= 1e-9) break;
        let reducedThisRound = 0;
        for (let k = 0; k < indices.length; k++) {
          const j = indices[k];
          const capDown = capacitiesDown[k];
          if (capDown <= 0) continue;
          const portion = neededReduction * (capDown / totalCapDown);
          const proposed = state.values[j] - portion;
          const clamped = clamp(proposed, minVal, maxVal);
          const actualDelta = state.values[j] - clamped; // reduction amount
          state.values[j] = round1(clamped);
          reducedThisRound += actualDelta;
          if (Math.abs(clamped - minVal) < 1e-9) adjustable.delete(j);
        }
        reducedThisRound = round1(reducedThisRound);
        neededReduction = round1(neededReduction - reducedThisRound);
        if (Math.abs(reducedThisRound) < 1e-6) {
          // Fallback: reduce evenly
          const step = neededReduction / adjustable.size;
          for (const j of Array.from(adjustable)) {
            const clamped = clamp(state.values[j] - step, minVal, maxVal);
            const actualDelta = state.values[j] - clamped;
            state.values[j] = round1(clamped);
            neededReduction = round1(neededReduction - actualDelta);
            if (Math.abs(clamped - minVal) < 1e-9) adjustable.delete(j);
            if (neededReduction < 1e-9) break;
          }
        }
      }
    }
  }

  function gradeMeaningFor(v) {
    const rounded = Math.round(v); // .5 -> up
    const map = {
      10: 'Exceptional: This student needed to take full responsibility for the project',
      9: 'Really good: This student owns most parts of the project',
      8: 'Very good: This student took on more than the average of the work',
      7: 'Good: This student did the same amount of work as others in the group',
      6: 'Acceptable: This student could have been more active in the group work',
      5: 'O.K.: This student took on little responsibility',
      4: 'Lacking something: This student did not meet the group\'s standards for work',
      3: 'Unacceptable: Work participation was unacceptable but some work was done',
      2: 'Inactive: Hardly participated in the group work',
      1: 'Nothing: Did not do any part of the work',
      0: 'Invisible: Did no work and was not seen during the group work',
    };
    const key = clamp(rounded, 0, 10);
    return `${key} — ${map[key]}`;
  }

  function projectedGradeFor(v) {
    const X = state.projectGrade;
    const S = v; // assumes others agree with your assigned score
    const result = ((S - 7) * 0.1 + 1) * X;
    return round1(result);
  }

  function buildRow(i) {
    const tr = document.createElement('tr');
    const tdIdx = document.createElement('td');
    tdIdx.textContent = (i + 1).toString();

    const tdName = document.createElement('td');
    const nameInput = document.createElement('input');
    nameInput.className = 'name-input';
    nameInput.value = `Member ${i + 1}`;
    nameInput.setAttribute('aria-label', `Name for member ${i + 1}`);
    tdName.appendChild(nameInput);
    const meaning = document.createElement('div');
    meaning.className = 'meaning';
    meaning.textContent = gradeMeaningFor(state.values[i]);
    tdName.appendChild(meaning);

    const tdScore = document.createElement('td');
    tdScore.className = 'score-col';
    const scoreInput = document.createElement('input');
    scoreInput.type = 'number';
    scoreInput.min = state.minVal;
    scoreInput.max = state.maxVal;
    scoreInput.step = '0.1';
    scoreInput.className = 'score-input';
    scoreInput.value = state.values[i].toString();
    tdScore.appendChild(scoreInput);

    const tdSlider = document.createElement('td');
    tdSlider.className = 'slider-col';
    const slider = document.createElement('input');
    slider.type = 'range';
    slider.min = state.minVal;
    slider.max = state.maxVal;
    slider.step = '0.1';
    slider.className = 'slider';
    slider.value = state.values[i].toString();
    tdSlider.appendChild(slider);

    const tdLock = document.createElement('td');
    tdLock.className = 'lock-cell';
    const lock = document.createElement('input');
    lock.type = 'checkbox';
    lock.className = 'lock-checkbox';
    lock.checked = !!state.locked[i];
    tdLock.appendChild(lock);

    const tdProjected = document.createElement('td');
    const proj = document.createElement('span');
    proj.textContent = projectedGradeFor(state.values[i]).toString();
    tdProjected.appendChild(proj);

    // Sync helpers
    function pushSlider(val) { slider.value = String(val); }
    function pushNumber(val) { scoreInput.value = String(val); }
    function pushMeaning(val) { meaning.textContent = gradeMeaningFor(val); }
    function pushProjected(val) { proj.textContent = projectedGradeFor(val).toString(); }
    function syncLockState() {
      if (state.locked[i]) {
        tr.classList.add('locked-row');
        slider.disabled = true;
        scoreInput.disabled = true;
      } else {
        tr.classList.remove('locked-row');
        slider.disabled = false;
        scoreInput.disabled = false;
      }
    }

    slider.addEventListener('input', () => {
      const v = parseFloat(slider.value);
      redistribute(i, v);
      // sync all UI values after rebalancing
      refreshUI();
    });

    scoreInput.addEventListener('change', () => {
      const raw = parseFloat(scoreInput.value);
      const safe = isFinite(raw) ? raw : state.values[i];
      redistribute(i, safe);
      refreshUI();
    });

    lock.addEventListener('change', () => {
      state.locked[i] = lock.checked;
      syncLockState();
    });

    tr.appendChild(tdIdx);
    tr.appendChild(tdName);
    tr.appendChild(tdScore);
    tr.appendChild(tdSlider);
    tr.appendChild(tdLock);
    tr.appendChild(tdProjected);

    syncLockState();
    return tr;
  }

  function refreshUI() {
    // Update all rows' inputs to reflect state.values
    const rows = els.membersBody.querySelectorAll('tr');
    rows.forEach((tr, idx) => {
      const num = tr.querySelector('input[type=number]');
      const slider = tr.querySelector('input[type=range]');
      const meaning = tr.querySelector('.meaning');
      const proj = tr.querySelector('td:last-child span');
      const v = round1(state.values[idx]);
      if (num) num.value = String(v);
      if (slider) slider.value = String(v);
      if (meaning) meaning.textContent = gradeMeaningFor(v);
      if (proj) proj.textContent = projectedGradeFor(v).toString();
      // lock visuals
      if (state.locked[idx]) tr.classList.add('locked-row'); else tr.classList.remove('locked-row');
      if (slider) slider.disabled = !!state.locked[idx];
      if (num) num.disabled = !!state.locked[idx];
    });
    recomputeTotals();
  }

  function renderMembers() {
    els.membersBody.innerHTML = '';
    for (let i = 0; i < state.n; i++) {
      const tr = buildRow(i);
      els.membersBody.appendChild(tr);
    }
    recomputeTotals();
  }

  function setGroupSize(n) {
    const size = clamp(Math.floor(n), 2, 12);
    state.n = size;
    state.total = 7 * state.n; // cap
    // Start with equal split at 7 each
    state.values = Array.from({ length: state.n }, () => 7);
    state.locked = Array.from({ length: state.n }, () => false);
    renderMembers();
    // Update summary immediately
    recomputeTotals();
  }

  // Wire controls
  els.applySize.addEventListener('click', () => {
    const n = parseInt(els.groupSize.value, 10);
    setGroupSize(Number.isFinite(n) ? n : state.n);
    // Ensure displayed total matches new group
    els.totalPoints.textContent = String(state.total);
  });

  els.resetEven.addEventListener('click', () => {
    state.values = Array.from({ length: state.n }, () => 7);
    state.locked = state.locked.map(() => false);
    refreshUI();
  });

  els.projectGrade.addEventListener('change', () => {
    const raw = parseFloat(els.projectGrade.value);
    state.projectGrade = isFinite(raw) ? raw : state.projectGrade;
    refreshUI();
  });

  // Init
  setGroupSize(state.n);
})();
