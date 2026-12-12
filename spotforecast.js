
/* Elkoll price and use scenarios, based on the user's existing bill calculator. */
(() => {
  const card = document.querySelector('.layout .card');
  if (!card) return;

  const box = document.createElement('section');
  box.setAttribute('aria-live', 'polite');
  box.style.cssText = 'background:#f5faf6;border:1px solid #e1ece4;border-radius:13px;padding:14px;margin:0 0 18px';
  box.innerHTML = `
    <h3 style="font-size:15px;margin:0 0 10px">Spotprognos för aktuell månad</h3>
    <div style="display:grid;grid-template-columns:1fr auto;gap:8px;align-items:end">
      <div><label for="spotArea" style="display:block;font-size:12px;margin-bottom:5px">Elområde för spotpris</label>
        <select id="spotArea" style="width:100%;padding:10px;border:1px solid #dfe7e1;border-radius:10px;background:white;font:inherit">
          <option value="SE1">SE1 – Norra Sverige</option><option value="SE2">SE2 – Norra Mellansverige</option>
          <option value="SE3">SE3 – Södra Mellansverige</option><option value="SE4">SE4 – Södra Sverige</option>
        </select></div>
      <button id="fetchSpotForecast" type="button" class="btn">Hämta snitt</button>
    </div>
    <p id="spotFetchStatus" style="font-size:12px;line-height:1.45;color:#65756c;margin:9px 0"></p>
    <div id="spotScenarioCards" style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px"></div>
    <p style="font-size:10px;color:#829087;line-height:1.4;margin:8px 0 0">Välj −10 %, snittet eller +10 % av månadens publicerade snitt hittills. Valet används som prognos för hela månaden. Spotpris utan moms, skatt och påslag. Källa: <a href="https://elprisersverige.nu/">Elpriser Sverige</a>.</p>
    <hr style="border:0;border-top:1px solid #e1ece4;margin:16px 0">
    <h3 style="font-size:15px;margin:0 0 8px">Förbrukningsprognos</h3>
    <label for="consumptionBase" style="display:block;font-size:12px;margin-bottom:5px">Förbrukning hittills denna månad (kWh)</label>
    <input id="consumptionBase" type="number" min="0" step="1" style="width:100%;padding:9px;border:1px solid #dfe7e1;border-radius:10px;background:white;font:inherit">
    <p id="consumptionProjectionNote" style="font-size:11px;color:#65756c;line-height:1.4;margin:7px 0 0">Prognosen räknas upp till månadens sista dag utifrån genomsnittlig förbrukning per dag.</p>
    <div id="consumptionScenarioCards" style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:7px;margin-top:9px"></div>`;
  card.insertBefore(box, card.querySelector('.control'));

  const area = box.querySelector('#spotArea');
  const fetchButton = box.querySelector('#fetchSpotForecast');
  const status = box.querySelector('#spotFetchStatus');
  const spotCards = box.querySelector('#spotScenarioCards');
  const consumptionInput = box.querySelector('#consumptionBase');
  const consumptionCards = box.querySelector('#consumptionScenarioCards');
  const consumptionNote = box.querySelector('#consumptionProjectionNote');
  let spotAverage = null;
  let applyingScenario = false;

  try { area.value = localStorage.getItem('elkoll-area') || 'SE3'; } catch (_) {}
  area.addEventListener('change', () => {
    try { localStorage.setItem('elkoll-area', area.value); } catch (_) {}
    spotAverage = null;
    spotCards.replaceChildren();
    status.textContent = 'Område ändrat. Hämta snitt igen.';
  });

  const fmt = (n, decimals = 2) => new Intl.NumberFormat('sv-SE', {
    minimumFractionDigits: decimals, maximumFractionDigits: decimals
  }).format(n);

  function selectScenario(fieldId, value, buttons, selectedButton) {
    const field = document.getElementById(fieldId);
    if (!field) return;
    applyingScenario = true;
    field.value = String(Math.round(value * 100) / 100);
    field.dispatchEvent(new Event('input', { bubbles: true }));
    applyingScenario = false;
    buttons.forEach(button => {
      button.dataset.selected = button === selectedButton ? 'yes' : 'no';
      button.style.outline = button === selectedButton ? '2px solid #18744c' : 'none';
    });
  }

  function makeCards(container, base, unit, fieldId, valueDecimals = 2) {
    const cases = [
      {label:'−15 %', factor:0.85},
      {label:'Snitt', factor:1},
      {label:'+15 %', factor:1.15}
    ];
    const buttons = cases.map((scenario, i) => {
      const value = base * scenario.factor;
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.selected = i === 1 ? 'yes' : 'no';
      button.style.cssText = 'border:0;border-radius:11px;padding:10px 5px;background:#e8f1eb;color:#173b2b;font:inherit;cursor:pointer;min-width:0';
      button.style.outline = i === 1 ? '2px solid #18744c' : 'none';
      button.innerHTML = `<span style="display:block;font-size:11px;color:#60746a">${scenario.label}</span><strong style="display:block;font-size:13px;margin-top:3px">${fmt(value, valueDecimals)} ${unit}</strong>`;
      button.addEventListener('click', () => selectScenario(fieldId, value, buttons, button));
      container.appendChild(button);
      return button;
    });
    selectScenario(fieldId, base, buttons, buttons[1]);
  }

  function renderSpotScenarios() {
    if (!Number.isFinite(spotAverage)) return;
    spotCards.replaceChildren();
    makeCards(spotCards, spotAverage, 'öre/kWh', 'spot', 2);
  }

  function renderConsumptionScenarios() {
    const used = Math.max(0, Number(consumptionInput.value) || 0);
    const now = new Date();
    const elapsedDays = now.getDate();
    const monthDays = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const base = elapsedDays > 0 ? used / elapsedDays * monthDays : used;
    consumptionCards.replaceChildren();
    consumptionNote.textContent = `Uppskattning för hela månaden: ${fmt(base, 0)} kWh (${fmt(used, 0)} kWh på ${elapsedDays} av ${monthDays} dagar).`;
    if (used > 0) makeCards(consumptionCards, base, 'kWh', 'kwh', 0);
  }

  // Convert the existing whole-month estimate to an approximate month-to-date baseline.
  // Replace this with your actual meter reading if available.
  const currentEstimate = Number(document.getElementById('kwh')?.value || 1594);
  const initialDays = new Date().getDate();
  const initialMonthDays = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate();
  consumptionInput.value = String(Math.round(currentEstimate * initialDays / initialMonthDays));
  consumptionInput.addEventListener('input', renderConsumptionScenarios);
  document.getElementById('kwh')?.addEventListener('input', () => {
    if (!applyingScenario) {
      consumptionInput.value = document.getElementById('kwh').value;
      renderConsumptionScenarios();
    }
  });
  renderConsumptionScenarios();

  document.getElementById('reset')?.addEventListener('click', () => {
    consumptionInput.value = document.getElementById('kwh')?.value || '1594';
    renderConsumptionScenarios();
  });

  fetchButton.addEventListener('click', async () => {
    fetchButton.disabled = true;
    status.textContent = 'Hämtar publicerade priser …';
    try {
      const now = new Date();
      const pad = n => String(n).padStart(2, '0');
      const from = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-01`;
      const to = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
      const url = `https://elprisersverige.nu/api/v1/prices?area=${area.value}&from=${from}&to=${to}`;
      const response = await fetch(url, { cache: 'no-store' });
      if (!response.ok) throw new Error(`Prisservicen svarade HTTP ${response.status}. Försök igen senare.`);
      const data = await response.json();
      let sum = 0, count = 0, completeDays = 0, partialDays = 0, staleDays = 0;
      for (const day of (data.days || [])) {
        if (day.stale) { staleDays++; continue; }
        if (day.status !== 'complete' && day.status !== 'partial') continue;
        let dayCount = 0;
        for (const item of (day.intervals || [])) {
          if (item.sekPerKwh === null || item.sekPerKwh === undefined) continue;
          const price = Number(item.sekPerKwh);
          if (!Number.isFinite(price)) continue;
          sum += price * 100;
          count++;
          dayCount++;
        }
        if (dayCount && day.status === 'complete') completeDays++;
        if (dayCount && day.status === 'partial') partialDays++;
      }
      if (!count) throw new Error('Det finns inga användbara priser för månaden ännu. Försök igen senare.');
      spotAverage = sum / count;
      renderSpotScenarios();
      const monthName = new Intl.DateTimeFormat('sv-SE', { month: 'long' }).format(now);
      status.textContent = `${monthName}: ${fmt(spotAverage)} öre/kWh i snitt hittills (${completeDays} hela dygn${partialDays ? `, ${partialDays} delvisa dygn` : ''}).` + (staleDays ? ` ${staleDays} dygn med gammal data har utelämnats.` : '');
    } catch (error) {
      status.textContent = error.message || 'Kunde inte hämta spotpriser just nu.';
    } finally {
      fetchButton.disabled = false;
    }
  });
})();
