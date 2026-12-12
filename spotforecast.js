/* Spotprognos för Elkoll: hämtar publicerade priser och låter användaren
   ange antagandet för återstående del av månaden. */
(() => {
  const card = document.querySelector('.layout .card');
  if (!card) return;

  const box = document.createElement('section');
  box.setAttribute('aria-live', 'polite');
  box.style.cssText = 'background:#f5faf6;border:1px solid #e1ece4;border-radius:13px;padding:13px;margin:0 0 18px';
  box.innerHTML = `
    <div style="font-weight:700;font-size:13px;margin-bottom:9px">Spotprognos för aktuell månad</div>
    <div style="display:grid;grid-template-columns:1fr auto;gap:8px;align-items:end">
      <div>
        <label for="spotArea" style="display:block;font-size:12px;margin-bottom:5px">Elområde</label>
        <select id="spotArea" style="width:100%;padding:10px;border:1px solid #dfe7e1;border-radius:10px;background:white;font:inherit">
          <option value="SE1">SE1 – Norra Sverige</option>
          <option value="SE2">SE2 – Norra Mellansverige</option>
          <option value="SE3" selected>SE3 – Södra Mellansverige</option>
          <option value="SE4">SE4 – Södra Sverige</option>
        </select>
      </div>
      <button id="fetchSpotForecast" type="button" class="btn">Hämta priser</button>
    </div>
    <p id="spotFetchStatus" style="font-size:12px;line-height:1.45;color:#65756c;margin:9px 0 0">
      Hämtar publicerade spotpriser från månadens början till idag.
    </p>
    <div style="margin-top:10px">
      <label for="futureSpot" style="display:block;font-size:12px;margin-bottom:5px">
        Antaget spotpris resten av månaden (öre/kWh)
      </label>
      <input id="futureSpot" type="number" step="0.01" disabled
        style="width:100%;padding:9px;border:1px solid #dfe7e1;border-radius:10px;background:white;font:inherit">
    </div>
    <p id="monthSpotSummary" style="font-size:12px;color:#315b45;margin:8px 0 0"></p>
    <p style="font-size:10px;color:#829087;line-height:1.4;margin:8px 0 0">
      Prognosen väger ihop publicerade priser hittills med ditt antagande för resten av månaden.
      Spotpriserna är utan moms, skatt och påslag.
      Källa: <a href="https://elprisersverige.nu/">Elpriser Sverige</a>.
    </p>`;
  card.insertBefore(box, card.querySelector('.control'));

  const area = box.querySelector('#spotArea');
  const button = box.querySelector('#fetchSpotForecast');
  const status = box.querySelector('#spotFetchStatus');
  const future = box.querySelector('#futureSpot');
  const summary = box.querySelector('#monthSpotSummary');

  try {
    area.value = localStorage.getItem('elkoll-area') || 'SE3';
  } catch (_) {}

  let monthData = null;

  area.addEventListener('change', () => {
    try {
      localStorage.setItem('elkoll-area', area.value);
    } catch (_) {}

    monthData = null;
    future.disabled = true;
    future.value = '';
    summary.textContent = '';
    status.textContent = 'Område ändrat. Hämta priser igen för det nya elområdet.';
  });

  const fmt = n =>
    new Intl.NumberFormat('sv-SE', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(n);

  function applyProjection() {
    if (!monthData || !Number.isFinite(Number(future.value))) return;

    const remainder = Number(future.value);
    const forecast =
      (monthData.sumOre + remainder * monthData.remainingPeriods) /
      monthData.totalPeriods;

    const spot = document.getElementById('spot');
    if (spot) {
      spot.value = forecast.toFixed(2);
      spot.dispatchEvent(new Event('input', { bubbles: true }));
    }

    summary.textContent =
      `Medel hittills: ${fmt(monthData.meanOre)} öre/kWh · ` +
      `Prognos månaden: ${fmt(forecast)} öre/kWh`;
  }

  future.addEventListener('input', applyProjection);

  document.getElementById('reset')?.addEventListener('click', () => {
    monthData = null;
    future.disabled = true;
    future.value = '';
    summary.textContent = '';
    status.textContent = 'Tryck på Hämta priser för att beräkna en ny prognos.';
  });

  button.addEventListener('click', async () => {
    button.disabled = true;
    status.textContent = 'Hämtar publicerade priser …';
    summary.textContent = '';

    try {
      const now = new Date();
      const year = now.getFullYear();
      const month = now.getMonth();
      const pad = n => String(n).padStart(2, '0');

      const from = `${year}-${pad(month + 1)}-01`;
      const to = `${year}-${pad(month + 1)}-${pad(now.getDate())}`;

      const url =
        `https://elprisersverige.nu/api/v1/prices?area=${area.value}` +
        `&from=${from}&to=${to}`;

      const response = await fetch(url, { cache: 'no-store' });

      if (!response.ok) {
        throw new Error(
          `Prisservicen svarade HTTP ${response.status}. Försök igen senare.`
        );
      }

      const data = await response.json();

      let sumOre = 0;
      let periods = 0;
      let completeDays = 0;
      let partialDays = 0;
      let staleDays = 0;

      for (const day of (data.days || [])) {
        if (day.stale) {
          staleDays++;
          continue;
        }

        if (day.status !== 'complete' && day.status !== 'partial') continue;

        let dayCount = 0;

        for (const item of (day.intervals || [])) {
          if (item.sekPerKwh === null || item.sekPerKwh === undefined) continue;

          const price = Number(item.sekPerKwh);
          if (!Number.isFinite(price)) continue;

          sumOre += price * 100;
          periods++;
          dayCount++;
        }

        if (dayCount && day.status === 'complete') completeDays++;
        if (dayCount && day.status === 'partial') partialDays++;
      }

      if (!periods) {
        throw new Error(
          'Det finns inga användbara priser för månaden ännu. Försök igen senare.'
        );
      }

      const totalPeriods = Math.round(
        (new Date(year, month + 1, 1) - new Date(year, month, 1)) / 900000
      );

      const meanOre = sumOre / periods;

      monthData = {
        sumOre,
        meanOre,
        totalPeriods,
        remainingPeriods: Math.max(0, totalPeriods - periods)
      };

      future.disabled = false;
      future.value = meanOre.toFixed(2);
      applyProjection();

      const monthName = new Intl.DateTimeFormat('sv-SE', {
        month: 'long'
      }).format(now);

      let msg =
        `${monthName}: ${fmt(meanOre)} öre/kWh i snitt hittills ` +
        `(${completeDays} hela dygn`;

      if (partialDays) msg += `, ${partialDays} delvisa dygn`;
      msg += '). Resterande del antas först ha samma snitt.';

      if (staleDays) {
        msg += ` ${staleDays} dygn med gammal data har utelämnats.`;
      }

      status.textContent = msg;
    } catch (error) {
      status.textContent =
        error.message || 'Kunde inte hämta spotpriser just nu.';
    } finally {
      button.disabled = false;
    }
  });
})();
