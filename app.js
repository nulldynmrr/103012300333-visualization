// MeteoID — Dashboard Cuaca Real-Time Indonesia
// Data live gratis tanpa API key dari Open-Meteo API (https://open-meteo.com/)

const KOTA = {
  bandung: { nama: 'Bandung', lat: -6.9175, lon: 107.6191 },
  jakarta: { nama: 'Jakarta', lat: -6.2088, lon: 106.8456 },
  yogyakarta: { nama: 'Yogyakarta', lat: -7.7956, lon: 110.3695 },
  surabaya: { nama: 'Surabaya', lat: -7.2575, lon: 112.7521 },
  denpasar: { nama: 'Denpasar', lat: -8.6705, lon: 115.2126 }
};

let activeCityKey = 'bandung';
let activeFilter = 'all';
let dailyRecords = [];

let lineChartInstance = null;
let barChartInstance = null;
let pieChartInstance = null;

// Elemen DOM
const cityTabs = document.querySelectorAll('.city-tab');
const filterTabs = document.querySelectorAll('.filter-tab');
const refreshBtn = document.getElementById('refreshBtn');
const searchInput = document.getElementById('searchInput');
const periodText = document.getElementById('periodText');
const statusText = document.getElementById('statusText');
const apiJsonLink = document.getElementById('apiJsonLink');
const overviewTitle = document.getElementById('overviewTitle');
const insightTitle = document.getElementById('insightTitle');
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

// Pemetaan kode cuaca standar WMO dari Open-Meteo
function infoCuacaWMO(code) {
  if (code <= 1) {
    return { label: 'Cerah', group: 'clear', color: '#F59E0B' };
  }
  if (code <= 3) {
    return { label: 'Berawan', group: 'cloud', color: '#A3E635' };
  }
  if (code === 45 || code === 48) {
    return { label: 'Berkabut', group: 'cloud', color: '#9CA3AF' };
  }
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) {
    return { label: 'Hujan / Gerimis', group: 'rain', color: '#22C55E' };
  }
  if (code >= 95) {
    return { label: 'Badai Petir', group: 'rain', color: '#EF4444' };
  }
  return { label: 'Berawan', group: 'cloud', color: '#64748B' };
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
  const rainDays = rainArr.filter((v) => v > 0).length;

  overviewTitle.textContent = `Ringkasan Cuaca — ${kotaNama}`;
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
  const rainCount = records.filter((r) => r.group === 'rain').length;
  const cloudCount = records.filter((r) => r.group === 'cloud').length;
  const clearCount = records.filter((r) => r.group === 'clear').length;

  const rainPct = Math.round((rainCount / total) * 100);
  const cloudPct = Math.round((cloudCount / total) * 100);
  const clearPct = Math.max(0, 100 - rainPct - cloudPct);

  document.getElementById('sumRainVal').textContent = `${rainCount} hari`;
  document.getElementById('sumRainPct').textContent = `${rainPct}%`;
  document.getElementById('sumCloudVal').textContent = `${cloudCount} hari`;
  document.getElementById('sumCloudPct').textContent = `${cloudPct}%`;
  document.getElementById('sumClearVal').textContent = `${clearCount} hari`;
  document.getElementById('sumClearPct').textContent = `${clearPct}%`;

  document.getElementById('segRain').style.width = `${rainPct}%`;
  document.getElementById('segCloud').style.width = `${cloudPct}%`;
  document.getElementById('segClear').style.width = `${clearPct}%`;
}

function renderInsights(kotaNama, daily, records) {
  const maxArr = daily.temperature_2m_max;
  const minArr = daily.temperature_2m_min;
  const rainArr = daily.precipitation_sum;

  const maxTemp = Math.max(...maxArr);
  const minTemp = Math.min(...minArr);
  const maxTempDate = formatTanggalPendek(daily.time[maxArr.indexOf(maxTemp)]);
  const avgRange =
    maxArr.reduce((acc, v, i) => acc + (v - minArr[i]), 0) / maxArr.length;

  const totalRain = rainArr.reduce((acc, v) => acc + v, 0);
  const rainDays = rainArr.filter((v) => v > 0).length;
  const heavyDays = rainArr.filter((v) => v >= 10).length;
  const peakRain = Math.max(...rainArr);
  const peakRainDate = formatTanggalPendek(daily.time[rainArr.indexOf(peakRain)]);

  // Hitung kategori dominan
  const groupCounts = {
    rain: records.filter((r) => r.group === 'rain').length,
    cloud: records.filter((r) => r.group === 'cloud').length,
    clear: records.filter((r) => r.group === 'clear').length
  };
  const dominantGroup = Object.entries(groupCounts).sort((a, b) => b[1] - a[1])[0];
  const domPct = Math.round((dominantGroup[1] / records.length) * 100);

  let domLabel = 'berawan';
  let rekomendasi = 'Cuaca relatif nyaman untuk aktivitas luar ruangan, namun tetap pantau perubahan langit.';
  if (dominantGroup[0] === 'rain') {
    domLabel = 'hujan atau gerimis';
    rekomendasi = 'Disarankan menyiapkan payung atau jas hujan saat beraktivitas di luar ruangan.';
  } else if (dominantGroup[0] === 'clear') {
    domLabel = 'cerah';
    rekomendasi = 'Cuaca mendukung aktivitas luar ruangan; gunakan pelindung matahari pada siang hari.';
  }

  insightTitle.textContent = `Insight Cuaca — ${kotaNama}`;

  document.getElementById('insightTemp').textContent =
    `Suhu harian di ${kotaNama} berada pada rentang ${formatDesimal(minTemp)} °C hingga ${formatDesimal(maxTemp)} °C ` +
    `dengan rata-rata selisih suhu siang-malam sebesar ${formatDesimal(avgRange)} °C. Puncak suhu tertinggi tercatat pada ${maxTempDate}.`;

  if (rainDays === 0) {
    document.getElementById('insightRain').textContent =
      `Tidak ada curah hujan yang tercatat di ${kotaNama} selama periode 14 hari ini (0,0 mm), menunjukkan pola cuaca yang kering.`;
  } else {
    document.getElementById('insightRain').textContent =
      `Tercatat ${rainDays} dari ${rainArr.length} hari mengalami hujan dengan total akumulasi ${formatDesimal(totalRain)} mm ` +
      `(${heavyDays} hari bercurah hujan ≥ 10 mm). Curah hujan tertinggi terjadi pada ${peakRainDate} sebesar ${formatDesimal(peakRain)} mm.`;
  }

  document.getElementById('insightSummary').textContent =
    `Kondisi cuaca selama 14 hari terakhir didominasi cuaca ${domLabel} (${domPct}% dari total hari). ${rekomendasi}`;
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

  tableBody.innerHTML = filtered
    .map(
      (row) => `
      <tr>
        <td>${row.tanggalLengkap}</td>
        <td>
          <span class="cond-cell">
            <span class="cond-dot" style="background:${row.color}"></span>
            <span>${row.kondisi}</span>
          </span>
        </td>
        <td>${formatDesimal(row.minTemp)}° / ${formatDesimal(row.maxTemp)}°C</td>
        <td class="num">${formatDesimal(row.rain)} mm</td>
      </tr>
    `
    )
    .join('');
}

function renderCharts(kotaNama, daily) {
  const labels = daily.time.map(formatTanggalPendek);
  const maxTemp = daily.temperature_2m_max;
  const minTemp = daily.temperature_2m_min;
  const avgTemp = maxTemp.map((v, i) => Number(((v + minTemp[i]) / 2).toFixed(1)));
  const rainData = daily.precipitation_sum;

  if (lineChartInstance) lineChartInstance.destroy();
  if (barChartInstance) barChartInstance.destroy();
  if (pieChartInstance) pieChartInstance.destroy();

  const gridStyle = { color: '#F1F3F5', drawBorder: false };
  const tickFont = { family: 'Inter, sans-serif', size: 11, color: '#6B7280' };

  // 1. LINE CHART — Tren Suhu Harian (Maksimum, Rata-rata, Minimum)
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
          pointRadius: 2.5,
          pointHoverRadius: 5,
          borderWidth: 2,
          tension: 0.35,
          fill: true
        },
        {
          label: 'Rata-rata',
          data: avgTemp,
          borderColor: '#18181B',
          pointRadius: 2,
          pointHoverRadius: 4,
          borderWidth: 1.75,
          tension: 0.35,
          fill: false
        },
        {
          label: 'Suhu Minimum',
          data: minTemp,
          borderColor: '#EF4444',
          pointRadius: 2.5,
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
          text: `Tren Suhu Harian ${kotaNama} (14 Hari)`,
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
          backgroundColor: rainData.map((v) => (v >= 10 ? '#EF4444' : '#22C55E')),
          borderRadius: 4,
          maxBarThickness: 16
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

  // 3. PIE CHART — Distribusi Kondisi Cuaca (WMO)
  const counts = {};
  const colorMap = {};
  daily.weather_code.forEach((code) => {
    const info = infoCuacaWMO(code);
    counts[info.label] = (counts[info.label] || 0) + 1;
    colorMap[info.label] = info.color;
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
          text: `Proporsi Kondisi Cuaca ${kotaNama}`,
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
  const url =
    `https://api.open-meteo.com/v1/forecast` +
    `?latitude=${kota.lat}&longitude=${kota.lon}` +
    `&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,weather_code` +
    `&timezone=Asia%2FJakarta&past_days=13&forecast_days=1`;

  statusText.classList.remove('error');
  statusText.textContent = `Mengambil data ${kota.nama} dari Open-Meteo...`;
  refreshBtn.disabled = true;

  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    const daily = data.daily;

    dailyRecords = daily.time.map((tgl, idx) => {
      const info = infoCuacaWMO(daily.weather_code[idx]);
      return {
        iso: tgl,
        tanggalLengkap: formatTanggalLengkap(tgl),
        kondisi: info.label,
        group: info.group,
        color: info.color,
        minTemp: daily.temperature_2m_min[idx],
        maxTemp: daily.temperature_2m_max[idx],
        rain: daily.precipitation_sum[idx]
      };
    });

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

muatDataCuaca();