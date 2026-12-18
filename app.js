// MeteoID — Dashboard Cuaca Real-Time Indonesia
// Data historis live gratis tanpa API key dari Open-Meteo API (https://open-meteo.com/)

const KOTA = {
  bandung: { nama: 'Bandung', lat: -6.9175, lon: 107.6191 },
  jakarta: { nama: 'Jakarta', lat: -6.2088, lon: 106.8456 },
  yogyakarta: { nama: 'Yogyakarta', lat: -7.7956, lon: 110.3695 },
  surabaya: { nama: 'Surabaya', lat: -7.2575, lon: 112.7521 },
  denpasar: { nama: 'Denpasar', lat: -8.6705, lon: 115.2126 }
};

let activeCityKey = 'bandung';
let activeDays = 7;
let activeFilter = 'all';
let expandedDateIso = null;
let dailyRecords = [];

let lineChartInstance = null;
let barChartInstance = null;
let pieChartInstance = null;

// Elemen DOM
const cityTabs = document.querySelectorAll('.city-tab');
const periodBtns = document.querySelectorAll('.period-btn');
const filterTabs = document.querySelectorAll('.filter-tab');
const refreshBtn = document.getElementById('refreshBtn');
const searchInput = document.getElementById('searchInput');
const periodText = document.getElementById('periodText');
const statusText = document.getElementById('statusText');
const apiJsonLink = document.getElementById('apiJsonLink');
const overviewTitle = document.getElementById('overviewTitle');
const overviewTag = document.getElementById('overviewTag');
const insightTitle = document.getElementById('insightTitle');
const insightSubtitle = document.getElementById('insightSubtitle');
const coordText = document.getElementById('coordText');
const tableBody = document.getElementById('weatherTableBody');
const tableCountBadge = document.getElementById('tableCountBadge');

function formatTanggalPendek(isoDate) {
  const d = new Date(`${isoDate}T00:00:00`);
  return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' });
}

function formatTanggalLengkap(isoDate) {
  const d = new Date(`${isoDate}T00:00:00`);
  return d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  });
}

function formatDesimal(num) {
  return Number(num).toFixed(1).replace('.', ',');
}

// Ikon SVG cuaca minimalis untuk tabel harian
const IKON_CUACA = {
  sun: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>`,
  cloud: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/></svg>`,
  drizzle: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"/><path d="M8 19v1M12 19v1M16 19v1"/></svg>`,
  rain: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"/><path d="M8 16v4M12 18v4M16 16v4"/></svg>`,
  heavyRain: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"/><path d="M9 15l-1.5 5M13 15l-1.5 5M17 15l-1.5 5"/></svg>`,
  storm: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 16.326A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 .5 8.973"/><path d="m13 12-3 5h4l-3 5"/></svg>`
};

// Klasifikasi intensitas hujan harian mengacu pada standar BMKG (mm/hari)
// Mengatasi bias weather_code Open-Meteo yang mengambil 1 jam terburuk dalam sehari.
function klasifikasiCuacaBMKG(rainMm, wmoCode) {
  if (rainMm < 0.5) {
    if (wmoCode <= 1) {
      return { label: 'Cerah', group: 'dry', color: '#F59E0B', iconBg: '#FEF3C7', iconColor: '#D97706', icon: IKON_CUACA.sun };
    }
    return { label: 'Berawan', group: 'dry', color: '#A3E635', iconBg: '#F1F5F9', iconColor: '#475569', icon: IKON_CUACA.cloud };
  }
  if (rainMm < 5) {
    return { label: 'Gerimis / Hujan Sangat Ringan', group: 'light', color: '#38BDF8', iconBg: '#E0F2FE', iconColor: '#0284C7', icon: IKON_CUACA.drizzle };
  }
  if (rainMm < 20) {
    return { label: 'Hujan Ringan', group: 'light', color: '#22C55E', iconBg: '#DCFCE7', iconColor: '#16A34A', icon: IKON_CUACA.rain };
  }
  if (rainMm < 50) {
    return { label: 'Hujan Sedang', group: 'heavy', color: '#F97316', iconBg: '#FFEDD5', iconColor: '#EA580C', icon: IKON_CUACA.heavyRain };
  }
  return { label: 'Hujan Lebat', group: 'heavy', color: '#EF4444', iconBg: '#FEE2E2', iconColor: '#DC2626', icon: IKON_CUACA.storm };
}

function klasifikasiPerJam(rainMm, wmoCode) {
  if (rainMm < 0.1) {
    if (wmoCode <= 1) return { label: 'Cerah', color: '#D97706', icon: IKON_CUACA.sun };
    return { label: 'Berawan', color: '#64748B', icon: IKON_CUACA.cloud };
  }
  if (wmoCode >= 95 || rainMm >= 10) {
    return { label: 'Badai / Lebat', color: '#DC2626', icon: IKON_CUACA.storm };
  }
  if (rainMm >= 5) {
    return { label: 'Hujan Sedang', color: '#EA580C', icon: IKON_CUACA.heavyRain };
  }
  if (rainMm >= 1) {
    return { label: 'Hujan Ringan', color: '#16A34A', icon: IKON_CUACA.rain };
  }
  return { label: 'Gerimis', color: '#0284C7', icon: IKON_CUACA.drizzle };
}

function renderMiniBars(containerId, values) {
  const el = document.getElementById(containerId);
  const maxVal = Math.max(...values, 1);
  el.innerHTML = values
    .map((v) => {
      const pct = Math.max(18, Math.round((v / maxVal) * 100));
      return `<span class="mini-bar" style="height:${pct}%"></span>`;
    })
    .join('');
}

function renderKPI(kotaNama, daily) {
  const maxArr = daily.temperature_2m_max;
  const minArr = daily.temperature_2m_min;
  const rainArr = daily.precipitation_sum;

  const maxTemp = Math.max(...maxArr);
  const maxIdx = maxArr.indexOf(maxTemp);
  const minTemp = Math.min(...minArr);
  const avgTemp =
    maxArr.reduce((acc, v, i) => acc + (v + minArr[i]) / 2, 0) / maxArr.length;
  const totalRain = rainArr.reduce((acc, v) => acc + v, 0);
  const rainDays = rainArr.filter((v) => v >= 0.5).length;

  overviewTitle.textContent = `Ringkasan Cuaca — ${kotaNama}`;
  overviewTag.textContent = `${daily.time.length} Hari`;
  document.getElementById('kpiMaxTemp').textContent = `${formatDesimal(maxTemp)} °C`;
  document.getElementById('kpiMaxDate').textContent = formatTanggalPendek(daily.time[maxIdx]);
  document.getElementById('kpiAvgTemp').textContent = `${formatDesimal(avgTemp)} °C`;
  document.getElementById('kpiMinTemp').textContent = `Min ${formatDesimal(minTemp)} °C`;
  document.getElementById('kpiRainTotal').textContent = `${formatDesimal(totalRain)} mm`;
  document.getElementById('kpiRainDays').textContent = `${rainDays} hari hujan`;

  renderMiniBars('miniBarsTemp', maxArr);
  renderMiniBars('miniBarsRain', rainArr);
}

function renderSummaryBar(records) {
  const total = records.length || 1;
  const dryCount = records.filter((r) => r.group === 'dry').length;
  const lightCount = records.filter((r) => r.group === 'light').length;
  const heavyCount = records.filter((r) => r.group === 'heavy').length;

  const dryPct = Math.round((dryCount / total) * 100);
  const lightPct = Math.round((lightCount / total) * 100);
  const heavyPct = Math.max(0, 100 - dryPct - lightPct);

  document.getElementById('sumDryVal').textContent = `${dryCount} hari`;
  document.getElementById('sumDryPct').textContent = `${dryPct}%`;
  document.getElementById('sumLightVal').textContent = `${lightCount} hari`;
  document.getElementById('sumLightPct').textContent = `${lightPct}%`;
  document.getElementById('sumHeavyVal').textContent = `${heavyCount} hari`;
  document.getElementById('sumHeavyPct').textContent = `${heavyPct}%`;

  document.getElementById('segDry').style.width = `${dryPct}%`;
  document.getElementById('segLight').style.width = `${lightPct}%`;
  document.getElementById('segHeavy').style.width = `${heavyPct}%`;
}

// Parser & Analyzer Pola Cuaca (membandingkan paruh awal vs paruh akhir periode)
function renderInsights(kotaNama, daily, records) {
  const n = daily.time.length;
  const half = Math.max(1, Math.floor(n / 2));

  const maxArr = daily.temperature_2m_max;
  const minArr = daily.temperature_2m_min;
  const rainArr = daily.precipitation_sum;

  const maxTemp = Math.max(...maxArr);
  const minTemp = Math.min(...minArr);
  const maxTempDate = formatTanggalPendek(daily.time[maxArr.indexOf(maxTemp)]);

  const avgAwalTemp =
    maxArr.slice(0, half).reduce((a, b) => a + b, 0) / half;
  const avgAkhirTemp =
    maxArr.slice(n - half).reduce((a, b) => a + b, 0) / half;
  const diffTemp = avgAkhirTemp - avgAwalTemp;
  let trenSuhu = 'stabil';
  if (diffTemp >= 0.6) trenSuhu = `cenderung menghangat (+${formatDesimal(diffTemp)} °C)`;
  else if (diffTemp <= -0.6) trenSuhu = `cenderung mendingin (${formatDesimal(diffTemp)} °C)`;

  const totalRain = rainArr.reduce((acc, v) => acc + v, 0);
  const rainDays = rainArr.filter((v) => v >= 0.5).length;
  const heavyDays = rainArr.filter((v) => v >= 20).length;
  const peakRain = Math.max(...rainArr);
  const peakRainDate = formatTanggalPendek(daily.time[rainArr.indexOf(peakRain)]);

  const rainAwal = rainArr.slice(0, half).reduce((a, b) => a + b, 0);
  const rainAkhir = rainArr.slice(n - half).reduce((a, b) => a + b, 0);
  let trenHujan = 'relatif merata';
  if (rainAkhir > rainAwal * 1.25) trenHujan = 'meningkat pada paruh akhir periode';
  else if (rainAwal > rainAkhir * 1.25) trenHujan = 'menurun pada paruh akhir periode';

  // Hitung kategori dominan
  const groupCounts = {
    dry: records.filter((r) => r.group === 'dry').length,
    light: records.filter((r) => r.group === 'light').length,
    heavy: records.filter((r) => r.group === 'heavy').length
  };
  const dominant = Object.entries(groupCounts).sort((a, b) => b[1] - a[1])[0];
  const domPct = Math.round((dominant[1] / records.length) * 100);

  let domLabel = 'hujan ringan';
  let rekomendasi = 'Siapkan payung lipat karena hujan lokal berintensitas ringan masih sering muncul.';
  if (dominant[0] === 'heavy') {
    domLabel = 'hujan sedang hingga lebat';
    rekomendasi = 'Waspadai genangan air dan jarak pandang saat berkendara, terutama pada sore hari.';
  } else if (dominant[0] === 'dry') {
    domLabel = 'cerah hingga berawan';
    rekomendasi = 'Kondisi relatif kering dan mendukung aktivitas luar ruangan sepanjang hari.';
  }

  insightTitle.textContent = `Analisis Pola Cuaca — ${kotaNama}`;
  insightSubtitle.textContent = `Dihitung otomatis dari data ${n} hari terakhir`;

  document.getElementById('insightTemp').textContent =
    `Suhu harian di ${kotaNama} berada di rentang ${formatDesimal(minTemp)} °C – ${formatDesimal(maxTemp)} °C ` +
    `(puncak pada ${maxTempDate}). Dibandingkan paruh awal periode, suhu siang hari ${trenSuhu}.`;

  if (rainDays === 0) {
    document.getElementById('insightRain').textContent =
      `Tidak tercatat curah hujan signifikan (< 0,5 mm) di ${kotaNama} dalam ${n} hari terakhir.`;
  } else {
    document.getElementById('insightRain').textContent =
      `Hujan turun pada ${rainDays} dari ${n} hari dengan total ${formatDesimal(totalRain)} mm (${heavyDays} hari kategori sedang/lebat ≥ 20 mm). ` +
      `Puncak hujan terjadi pada ${peakRainDate} (${formatDesimal(peakRain)} mm), dengan pola ${trenHujan}.`;
  }

  document.getElementById('insightSummary').textContent =
    `Pola ${n} hari terakhir didominasi ${domLabel} (${domPct}% hari). ${rekomendasi}`;
}

function renderTable() {
  const query = searchInput.value.trim().toLowerCase();
  const filtered = dailyRecords.filter((item) => {
    const matchFilter = activeFilter === 'all' || item.group === activeFilter;
    const matchQuery =
      !query ||
      item.tanggalLengkap.toLowerCase().includes(query) ||
      item.kondisi.toLowerCase().includes(query);
    return matchFilter && matchQuery;
  });

  tableCountBadge.textContent = `${filtered.length} dari ${dailyRecords.length} hari`;

  if (filtered.length === 0) {
    tableBody.innerHTML =
      '<tr><td colspan="4" class="empty-row">Tidak ada data cuaca yang cocok.</td></tr>';
    return;
  }

  const chevronSvg = `<svg class="chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>`;

  tableBody.innerHTML = filtered
    .map((row) => {
      const isOpen = expandedDateIso === row.iso;
      const hourlyHtml = isOpen
        ? `
        <tr class="hourly-detail-row">
          <td colspan="4">
            <div class="hourly-box">
              <div class="hourly-head">
                <strong>Detail Per Jam — ${row.tanggalLengkap}</strong>
                <span>Suhu • Kelembapan • Hujan</span>
              </div>
              <div class="hourly-grid">
                ${row.hourly
          .map(
            (h) => `
                  <div class="hour-item" title="${h.label}">
                    <div class="hour-top">
                      <span>${h.jam}</span>
                      <span style="color:${h.color}" aria-hidden="true">${h.icon}</span>
                    </div>
                    <div class="hour-meta">
                      <span>${formatDesimal(h.temp)}°C</span>
                      <span>${h.humidity}%</span>
                    </div>
                    <div class="hour-meta">
                      <span>${h.label}</span>
                      <span>${formatDesimal(h.rain)} mm</span>
                    </div>
                  </div>
                `
          )
          .join('')}
              </div>
            </div>
          </td>
        </tr>`
        : '';

      return `
      <tr class="day-row ${isOpen ? 'expanded' : ''}" data-iso="${row.iso}" title="Klik untuk melihat detail per jam">
        <td>
          <span class="date-cell">
            ${chevronSvg}
            <span>${row.tanggalLengkap}</span>
          </span>
        </td>
        <td>
          <span class="cond-cell">
            <span class="cond-icon" style="color:${row.iconColor}" aria-hidden="true">${row.icon}</span>
            <span>${row.kondisi}</span>
          </span>
        </td>
        <td>${formatDesimal(row.minTemp)}° / ${formatDesimal(row.maxTemp)}°C</td>
        <td class="num">${formatDesimal(row.rain)} mm</td>
      </tr>
      ${hourlyHtml}
    `;
    })
    .join('');
}

function renderCharts(kotaNama, daily) {
  const labels = daily.time.map(formatTanggalPendek);
  const maxTemp = daily.temperature_2m_max;
  const minTemp = daily.temperature_2m_min;
  const avgTemp = maxTemp.map((v, i) => Number(((v + minTemp[i]) / 2).toFixed(1)));
  const rainData = daily.precipitation_sum;
  const n = daily.time.length;

  if (lineChartInstance) lineChartInstance.destroy();
  if (barChartInstance) barChartInstance.destroy();
  if (pieChartInstance) pieChartInstance.destroy();

  const gridStyle = { color: '#F1F3F5', drawBorder: false };
  const tickFont = { family: 'Inter, sans-serif', size: 11, color: '#6B7280' };

  // 1. LINE CHART — Tren Suhu Harian
  lineChartInstance = new Chart(document.getElementById('lineChart'), {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label: 'Suhu Maksimum',
          data: maxTemp,
          borderColor: '#16A34A',
          backgroundColor: 'rgba(22, 163, 74, 0.08)',
          pointRadius: 3,
          pointHoverRadius: 5,
          borderWidth: 2,
          tension: 0.35,
          fill: true
        },
        {
          label: 'Rata-rata',
          data: avgTemp,
          borderColor: '#18181B',
          pointRadius: 2.5,
          pointHoverRadius: 4,
          borderWidth: 1.75,
          tension: 0.35,
          fill: false
        },
        {
          label: 'Suhu Minimum',
          data: minTemp,
          borderColor: '#EF4444',
          pointRadius: 3,
          pointHoverRadius: 5,
          borderWidth: 2,
          tension: 0.35,
          fill: false
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      plugins: {
        title: {
          display: true,
          text: `Tren Suhu Harian ${kotaNama} (${n} Hari Terakhir)`,
          align: 'start',
          font: { family: 'Inter, sans-serif', size: 12.5, weight: '600' },
          color: '#374151',
          padding: { bottom: 10 }
        },
        legend: {
          position: 'bottom',
          align: 'start',
          labels: {
            usePointStyle: true,
            boxWidth: 8,
            padding: 14,
            font: { family: 'Inter, sans-serif', size: 11.5 }
          }
        },
        tooltip: {
          backgroundColor: '#FFFFFF',
          titleColor: '#111827',
          bodyColor: '#374151',
          borderColor: '#E5E7EB',
          borderWidth: 1,
          padding: 10,
          callbacks: {
            label: (ctx) => ` ${ctx.dataset.label}: ${formatDesimal(ctx.parsed.y)} °C`
          }
        }
      },
      scales: {
        x: { grid: { display: false }, ticks: tickFont },
        y: {
          grid: gridStyle,
          ticks: { ...tickFont, callback: (v) => `${v}°` }
        }
      }
    }
  });

  // 2. BAR CHART — Curah Hujan Harian (mm)
  barChartInstance = new Chart(document.getElementById('barChart'), {
    type: 'bar',
    data: {
      labels,
      datasets: [
        {
          label: 'Curah Hujan (mm)',
          data: rainData,
          backgroundColor: rainData.map((v) => {
            if (v >= 50) return '#EF4444';
            if (v >= 20) return '#F97316';
            if (v >= 5) return '#22C55E';
            return '#38BDF8';
          }),
          borderRadius: 4,
          maxBarThickness: 20
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        title: {
          display: true,
          text: `Curah Hujan Harian ${kotaNama} (mm)`,
          align: 'start',
          font: { family: 'Inter, sans-serif', size: 12.5, weight: '600' },
          color: '#374151',
          padding: { bottom: 10 }
        },
        legend: { display: false },
        tooltip: {
          backgroundColor: '#FFFFFF',
          titleColor: '#111827',
          bodyColor: '#374151',
          borderColor: '#E5E7EB',
          borderWidth: 1,
          padding: 10,
          callbacks: {
            label: (ctx) => ` Curah Hujan: ${formatDesimal(ctx.parsed.y)} mm`
          }
        }
      },
      scales: {
        x: { grid: { display: false }, ticks: { ...tickFont, maxRotation: 45 } },
        y: {
          beginAtZero: true,
          grid: gridStyle,
          ticks: { ...tickFont, callback: (v) => `${v} mm` }
        }
      }
    }
  });

  // 3. PIE CHART — Proporsi Intensitas Cuaca (Standar BMKG)
  const counts = {};
  const colorMap = {};
  dailyRecords.forEach((rec) => {
    counts[rec.kondisi] = (counts[rec.kondisi] || 0) + 1;
    colorMap[rec.kondisi] = rec.color;
  });

  const pieLabels = Object.keys(counts);
  const pieValues = Object.values(counts);
  const totalDays = pieValues.reduce((a, b) => a + b, 0);

  pieChartInstance = new Chart(document.getElementById('pieChart'), {
    type: 'pie',
    data: {
      labels: pieLabels,
      datasets: [
        {
          label: 'Jumlah Hari',
          data: pieValues,
          backgroundColor: pieLabels.map((lbl) => colorMap[lbl]),
          borderColor: '#FFFFFF',
          borderWidth: 2
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        title: {
          display: true,
          text: `Proporsi Intensitas Cuaca ${kotaNama}`,
          align: 'start',
          font: { family: 'Inter, sans-serif', size: 12.5, weight: '600' },
          color: '#374151',
          padding: { bottom: 8 }
        },
        legend: {
          position: 'bottom',
          labels: {
            usePointStyle: true,
            boxWidth: 8,
            padding: 12,
            font: { family: 'Inter, sans-serif', size: 11.5 }
          }
        },
        tooltip: {
          backgroundColor: '#FFFFFF',
          titleColor: '#111827',
          bodyColor: '#374151',
          borderColor: '#E5E7EB',
          borderWidth: 1,
          padding: 10,
          callbacks: {
            label: (ctx) => {
              const pct = ((ctx.parsed / totalDays) * 100).toFixed(1).replace('.', ',');
              return ` ${ctx.label}: ${ctx.parsed} hari (${pct}%)`;
            }
          }
        }
      }
    }
  });
}

async function muatDataCuaca() {
  const kota = KOTA[activeCityKey] || KOTA.bandung;
  const pastDays = activeDays - 1;
  const url =
    `https://api.open-meteo.com/v1/forecast` +
    `?latitude=${kota.lat}&longitude=${kota.lon}` +
    `&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,weather_code` +
    `&hourly=temperature_2m,precipitation,relative_humidity_2m,weather_code` +
    `&timezone=Asia%2FJakarta&past_days=${pastDays}&forecast_days=1`;

  statusText.classList.remove('error');
  statusText.textContent = `Mengambil data ${kota.nama} (${activeDays} hari)...`;
  refreshBtn.disabled = true;

  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    const daily = data.daily;
    const hourly = data.hourly;

    // Kelompokkan data per jam berdasarkan tanggal (YYYY-MM-DD)
    const hourlyByDate = {};
    if (hourly && hourly.time) {
      hourly.time.forEach((isoTime, i) => {
        const dateKey = isoTime.slice(0, 10);
        const jam = isoTime.slice(11, 16);
        const rainMm = hourly.precipitation[i] ?? 0;
        const hInfo = klasifikasiPerJam(rainMm, hourly.weather_code[i]);
        if (!hourlyByDate[dateKey]) hourlyByDate[dateKey] = [];
        hourlyByDate[dateKey].push({
          jam,
          temp: hourly.temperature_2m[i],
          humidity: hourly.relative_humidity_2m[i],
          rain: rainMm,
          label: hInfo.label,
          color: hInfo.color,
          icon: hInfo.icon
        });
      });
    }

    dailyRecords = daily.time.map((tgl, idx) => {
      const rain = daily.precipitation_sum[idx];
      const info = klasifikasiCuacaBMKG(rain, daily.weather_code[idx]);
      return {
        iso: tgl,
        tanggalLengkap: formatTanggalLengkap(tgl),
        kondisi: info.label,
        group: info.group,
        color: info.color,
        iconColor: info.iconColor,
        icon: info.icon,
        minTemp: daily.temperature_2m_min[idx],
        maxTemp: daily.temperature_2m_max[idx],
        rain,
        hourly: hourlyByDate[tgl] || []
      };
    });
    expandedDateIso = null;

    const startLabel = formatTanggalPendek(daily.time[0]);
    const endLabel = formatTanggalLengkap(daily.time[daily.time.length - 1]);
    periodText.textContent = `Periode: ${startLabel} – ${endLabel}`;
    coordText.textContent = `Koordinat: ${kota.lat.toFixed(2)}, ${kota.lon.toFixed(2)}`;
    apiJsonLink.href = url;

    renderKPI(kota.nama, daily);
    renderSummaryBar(dailyRecords);
    renderCharts(kota.nama, daily);
    renderTable();
    renderInsights(kota.nama, daily, dailyRecords);

    const jam = new Date().toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit'
    });
    statusText.textContent = `Pembaruan terakhir: ${jam} WIB`;
  } catch (err) {
    statusText.classList.add('error');
    statusText.textContent = `Gagal memuat API (${err.message}). Coba muat ulang.`;
  } finally {
    refreshBtn.disabled = false;
  }
}

cityTabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    cityTabs.forEach((t) => t.classList.remove('active'));
    tab.classList.add('active');
    activeCityKey = tab.dataset.city;
    muatDataCuaca();
  });
});

periodBtns.forEach((btn) => {
  btn.addEventListener('click', () => {
    periodBtns.forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    activeDays = Number(btn.dataset.days);
    muatDataCuaca();
  });
});

filterTabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    filterTabs.forEach((t) => t.classList.remove('active'));
    tab.classList.add('active');
    activeFilter = tab.dataset.filter;
    renderTable();
  });
});

searchInput.addEventListener('input', renderTable);
refreshBtn.addEventListener('click', muatDataCuaca);

tableBody.addEventListener('click', (e) => {
  const row = e.target.closest('.day-row');
  if (!row) return;
  const iso = row.dataset.iso;
  expandedDateIso = expandedDateIso === iso ? null : iso;
  renderTable();
});

muatDataCuaca();