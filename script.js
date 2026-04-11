/* =========================================
   EcoVolt — Enhanced Script v2.0
   ========================================= */

// ─── Constants ───────────────────────────────────────────────
const CO2_PER_KWH = 0.82; // kg CO2 per kWh (India average grid factor)

const APPLIANCE_ICONS = {
    'led': '💡', 'bulb': '💡', 'light': '💡',
    'fan': '🌀', 'ceiling': '🌀',
    'fridge': '🧊', 'refrigerator': '🧊',
    'ac': '❄️', 'air': '❄️', 'conditioner': '❄️',
    'wash': '🫧', 'washer': '🫧', 'machine': '🫧',
    'tv': '📺', 'television': '📺',
    'laptop': '💻', 'computer': '💻', 'pc': '💻',
    'geyser': '🚿', 'heater': '🔥', 'water': '🚿',
    'microwave': '📡', 'oven': '🔥',
    'iron': '👔', 'ironing': '👔',
    'mixer': '🥤', 'grinder': '🥤',
    'pump': '⚙️', 'motor': '⚙️',
    'charger': '🔋', 'phone': '📱',
};

const ENERGY_TIPS = [
    { emoji: '💡', text: 'LED bulbs use 90% less energy than incandescent bulbs — and last 25× longer.' },
    { emoji: '❄️', text: 'Setting your AC to 24°C instead of 18°C can cut consumption by up to 24%.' },
    { emoji: '🔌', text: 'Standby power (phantom load) can account for 5–10% of your electricity bill. Unplug devices when idle.' },
    { emoji: '🌊', text: '90% of a washing machine\'s energy goes to heating water. Use cold-water washes when possible.' },
    { emoji: '🧊', text: 'Keep your refrigerator coils clean and ensure the door seal is tight to save up to 15% on its energy use.' },
    { emoji: '⭐', text: 'A 5-star BEE-rated appliance can save 20–30% more energy than a 1-star model over its lifetime.' },
    { emoji: '🕐', text: 'Run heavy appliances (AC, washer) during off-peak hours (late night) if your utility offers time-of-use tariffs.' },
    { emoji: '🌱', text: 'Switching to solar panels can reduce your electricity bill by 50–80% and pay back in 4–5 years with subsidies.' },
    { emoji: '🌡️', text: 'Every 1°C increase in AC set temperature saves about 6% in energy consumption.' },
    { emoji: '📱', text: 'Unplug chargers when not in use — a phone charger draws power even when no device is connected.' },
];

// ─── State ───────────────────────────────────────────────────
let trackerItems = JSON.parse(localStorage.getItem('ecovolt_tracker') || '[]');
let lastResult = null;

// ─── DOM Refs ─────────────────────────────────────────────────
const DOM = {
    form: () => document.getElementById('energyForm'),
    appliance: () => document.getElementById('appliance'),
    power: () => document.getElementById('power'),
    hours: () => document.getElementById('hours'),
    tariff: () => document.getElementById('tariff'),
    result: () => document.getElementById('result'),
    energyTip: () => document.getElementById('energyTip'),
    addToTrackerBtn: () => document.getElementById('addToTrackerBtn'),
    themeToggle: () => document.getElementById('themeToggle'),
    trackerList: () => document.getElementById('trackerList'),
    chartCard: () => document.getElementById('chartCard'),
    barChart: () => document.getElementById('barChart'),
    toast: () => document.getElementById('toast'),
    statsAppliances: () => document.getElementById('statAppliances'),
    statsUnits: () => document.getElementById('statUnits'),
    statsBill: () => document.getElementById('statBill'),
    statsCarbon: () => document.getElementById('statCarbon'),
};

// ─── Utilities ────────────────────────────────────────────────
function formatINR(val) {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(val);
}

function formatNum(val, decimals = 2) {
    return Number(val).toFixed(decimals);
}

function getApplianceIcon(name) {
    const lower = name.toLowerCase();
    for (const [key, icon] of Object.entries(APPLIANCE_ICONS)) {
        if (lower.includes(key)) return icon;
    }
    return '⚡';
}

function showToast(message, type = 'success') {
    const toast = DOM.toast();
    toast.textContent = message;
    toast.className = `toast ${type} show`;
    setTimeout(() => { toast.classList.remove('show'); }, 2500);
}

function animateValue(el, from, to, decimals = 0, prefix = '', suffix = '') {
    const duration = 600;
    const startTime = performance.now();
    const update = (currentTime) => {
        const elapsed = currentTime - startTime;
        const progress = Math.min(elapsed / duration, 1);
        const eased = 1 - Math.pow(1 - progress, 3);
        const current = from + (to - from) * eased;
        el.textContent = prefix + formatNum(current, decimals) + suffix;
        if (progress < 1) requestAnimationFrame(update);
    };
    requestAnimationFrame(update);
}

// ─── Theme ────────────────────────────────────────────────────
function updateThemeButton() {
    const isDark = !document.body.classList.contains('light');
    const btn = DOM.themeToggle();
    btn.querySelector('.theme-icon').textContent = isDark ? '☀️' : '🌙';
    btn.querySelector('.theme-label').textContent = isDark ? 'Light' : 'Dark';
}

function loadTheme() {
    const saved = localStorage.getItem('ecovolt_theme');
    if (saved === 'light') document.body.classList.add('light');
    updateThemeButton();
}

function toggleTheme() {
    document.body.classList.toggle('light');
    localStorage.setItem('ecovolt_theme', document.body.classList.contains('light') ? 'light' : 'dark');
    updateThemeButton();
}

// ─── Gauge ────────────────────────────────────────────────────
function updateGauge(monthlyKwh) {
    const fill = document.getElementById('gaugeFill');
    const needle = document.getElementById('gaugeNeedle');
    const label = document.getElementById('gaugeLabel');
    if (!fill) return;

    // 0–30 kWh = efficient (green zone), 30–100 = moderate, 100+ = high
    const maxKwh = 150;
    const pct = Math.min(monthlyKwh / maxKwh, 1);
    const totalLength = 251;
    const offset = totalLength - (pct * totalLength);
    fill.style.strokeDashoffset = offset;

    // Needle: -90deg = leftmost, +90deg = rightmost
    const angle = -90 + pct * 180;
    needle.style.transform = `rotate(${angle}deg)`;

    if (monthlyKwh < 30) {
        label.textContent = `${formatNum(monthlyKwh, 1)} kWh — Efficient`;
        label.style.fill = '#34d399';
    } else if (monthlyKwh < 100) {
        label.textContent = `${formatNum(monthlyKwh, 1)} kWh — Moderate`;
        label.style.fill = '#fbbf24';
    } else {
        label.textContent = `${formatNum(monthlyKwh, 1)} kWh — High Use`;
        label.style.fill = '#f87171';
    }
}

// ─── Stats Bar ────────────────────────────────────────────────
function updateStats() {
    const totalUnits = trackerItems.reduce((s, i) => s + i.monthlyKwh, 0);
    const totalBill = trackerItems.reduce((s, i) => s + i.bill, 0);
    const totalCarbon = totalUnits * CO2_PER_KWH;

    animateValue(DOM.statsAppliances(), 0, trackerItems.length, 0);
    animateValue(DOM.statsUnits(), 0, totalUnits, 2);
    DOM.statsBill().textContent = formatINR(totalBill);
    animateValue(DOM.statsCarbon(), 0, totalCarbon, 2);
}

// ─── Calculate ────────────────────────────────────────────────
function calculate() {
    const appliance = DOM.appliance().value.trim();
    const power = Number(DOM.power().value);
    const hours = Number(DOM.hours().value);
    const tariff = Number(DOM.tariff().value) || 8;
    const resultEl = DOM.result();

    if (!appliance) {
        showMessage('Please enter an appliance name.', true); return;
    }
    if (!power || power <= 0) {
        showMessage('Please enter a valid power value in Watts.', true); return;
    }
    if (!hours || hours <= 0 || hours > 24) {
        showMessage('Please enter valid daily usage hours (0.1 – 24).', true); return;
    }

    const kwhPerDay = (power * hours) / 1000;
    const monthlyKwh = kwhPerDay * 30;
    const bill = monthlyKwh * tariff;
    const carbon = monthlyKwh * CO2_PER_KWH;

    lastResult = { appliance, power, hours, tariff, kwhPerDay, monthlyKwh, bill, carbon };

    // Build result HTML
    resultEl.className = 'result-card has-result';
    resultEl.innerHTML = `
        <div class="result-row">
            <span class="result-label">Appliance</span>
            <span class="result-value">${getApplianceIcon(appliance)} ${appliance}</span>
        </div>
        <div class="result-row">
            <span class="result-label">Daily Consumption</span>
            <span class="result-value accent">${formatNum(kwhPerDay, 3)} kWh/day</span>
        </div>
        <div class="result-row">
            <span class="result-label">Monthly Units</span>
            <span class="result-value accent">${formatNum(monthlyKwh, 2)} kWh</span>
        </div>
        <div class="result-row">
            <span class="result-label">Estimated Bill</span>
            <span class="result-value green">${formatINR(bill)}</span>
        </div>
        <div class="result-row">
            <span class="result-label">CO₂ Emissions</span>
            <span class="result-value">${formatNum(carbon, 2)} kg/month</span>
        </div>
    `;

    // Energy tip
    const tip = ENERGY_TIPS[Math.floor(Math.random() * ENERGY_TIPS.length)];
    DOM.energyTip().innerHTML = `<span class="tip-emoji">${tip.emoji}</span>${tip.text}`;

    // Gauge
    updateGauge(monthlyKwh);

    // Enable add button
    DOM.addToTrackerBtn().disabled = false;
}

function showMessage(msg, isError = false) {
    const resultEl = DOM.result();
    resultEl.className = 'result-card';
    resultEl.innerHTML = `<span style="color:${isError ? 'var(--red)' : 'var(--green)'}">${msg}</span>`;
    if (isError) showToast(msg, 'error');
}

// ─── Tracker ─────────────────────────────────────────────────
function addToTracker() {
    if (!lastResult) return;

    // Avoid duplicates by name
    const exists = trackerItems.find(i => i.appliance.toLowerCase() === lastResult.appliance.toLowerCase());
    if (exists) {
        showToast(`"${lastResult.appliance}" is already in the tracker.`, 'error');
        return;
    }

    const item = { ...lastResult, id: Date.now() };
    trackerItems.push(item);
    saveTracker();
    renderTracker();
    updateStats();
    showToast(`✅ "${item.appliance}" added to tracker!`, 'success');
    DOM.addToTrackerBtn().disabled = true;
}

function removeFromTracker(id) {
    trackerItems = trackerItems.filter(i => i.id !== id);
    saveTracker();
    renderTracker();
    updateStats();
    showToast('Removed from tracker.', 'success');
}

function clearTracker() {
    if (trackerItems.length === 0) return;
    trackerItems = [];
    saveTracker();
    renderTracker();
    updateStats();
    showToast('Tracker cleared.', 'success');
}

function saveTracker() {
    localStorage.setItem('ecovolt_tracker', JSON.stringify(trackerItems));
}

function renderTracker() {
    const list = DOM.trackerList();
    const chartCard = DOM.chartCard();

    if (trackerItems.length === 0) {
        list.innerHTML = `
            <div class="empty-state">
                <div class="empty-icon">📋</div>
                <p>No appliances tracked yet.</p>
                <small>Calculate an appliance and click <strong>Add to Tracker</strong>.</small>
            </div>`;
        chartCard.style.display = 'none';
        return;
    }

    list.innerHTML = trackerItems.map(item => `
        <div class="tracker-item" data-id="${item.id}">
            <div class="tracker-item-icon">${getApplianceIcon(item.appliance)}</div>
            <div class="tracker-item-info">
                <div class="tracker-item-name">${item.appliance}</div>
                <div class="tracker-item-meta">${item.power}W · ${item.hours}h/day · ₹${item.tariff}/kWh</div>
            </div>
            <div class="tracker-item-stats">
                <div class="tracker-item-kwh">${formatNum(item.monthlyKwh, 2)} kWh</div>
                <div class="tracker-item-bill">${formatINR(item.bill)}/mo</div>
            </div>
            <button class="tracker-item-remove" data-id="${item.id}" title="Remove">✕</button>
        </div>
    `).join('');

    // Remove buttons
    list.querySelectorAll('.tracker-item-remove').forEach(btn => {
        btn.addEventListener('click', () => removeFromTracker(Number(btn.dataset.id)));
    });

    // Bar chart
    chartCard.style.display = 'block';
    renderBarChart();
}

function renderBarChart() {
    const chart = DOM.barChart();
    const maxKwh = Math.max(...trackerItems.map(i => i.monthlyKwh));
    chart.innerHTML = trackerItems.map(item => {
        const pct = Math.round((item.monthlyKwh / maxKwh) * 100);
        return `
            <div class="bar-item">
                <div class="bar-item-label" title="${item.appliance}">${getApplianceIcon(item.appliance)} ${item.appliance}</div>
                <div class="bar-track">
                    <div class="bar-fill" style="width:0%" data-target="${pct}">
                        <span class="bar-value">${formatNum(item.monthlyKwh, 1)}</span>
                    </div>
                </div>
            </div>
        `;
    }).join('');

    // Animate bars
    requestAnimationFrame(() => {
        chart.querySelectorAll('.bar-fill').forEach((bar, i) => {
            setTimeout(() => {
                bar.style.width = bar.dataset.target + '%';
            }, i * 80);
        });
    });
}

// ─── Presets ─────────────────────────────────────────────────
function fillPreset(name, watts, hrs) {
    DOM.appliance().value = name;
    DOM.power().value = watts;
    DOM.hours().value = hrs;
    DOM.appliance().focus();
    // Brief flash feedback
    [DOM.appliance(), DOM.power(), DOM.hours()].forEach(el => {
        el.style.transition = 'border-color 0.15s';
        el.style.borderColor = 'var(--accent)';
        setTimeout(() => { el.style.borderColor = ''; }, 400);
    });
}

// ─── Tabs ─────────────────────────────────────────────────────
function switchTab(tab) {
    document.querySelectorAll('.nav-pill').forEach(p => p.classList.toggle('active', p.dataset.tab === tab));
    document.querySelectorAll('.tab-panel').forEach(p => p.classList.toggle('active', p.id === `tab-${tab}`));
    if (tab === 'tracker') renderTracker();
}

// ─── Reset ────────────────────────────────────────────────────
function resetForm() {
    DOM.form().reset();
    DOM.result().className = 'result-card';
    DOM.result().innerHTML = '';
    DOM.energyTip().innerHTML = '';
    DOM.addToTrackerBtn().disabled = true;
    lastResult = null;
    // Reset gauge
    const fill = document.getElementById('gaugeFill');
    const needle = document.getElementById('gaugeNeedle');
    const label = document.getElementById('gaugeLabel');
    if (fill) fill.style.strokeDashoffset = '251';
    if (needle) needle.style.transform = 'rotate(-90deg)';
    if (label) { label.textContent = 'No data yet'; label.style.fill = ''; }
}

// ─── Init ─────────────────────────────────────────────────────
window.addEventListener('DOMContentLoaded', () => {
    loadTheme();
    updateStats();
    renderTracker();

    // Form submit
    DOM.form().addEventListener('submit', e => { e.preventDefault(); calculate(); });

    // Reset
    document.getElementById('resetButton').addEventListener('click', resetForm);

    // Add to tracker
    DOM.addToTrackerBtn().addEventListener('click', addToTracker);

    // Clear tracker
    document.getElementById('clearTrackerBtn').addEventListener('click', clearTracker);

    // Theme toggle
    DOM.themeToggle().addEventListener('click', toggleTheme);

    // Tab nav
    document.querySelectorAll('.nav-pill').forEach(pill => {
        pill.addEventListener('click', () => switchTab(pill.dataset.tab));
    });

    // Preset appliance buttons
    document.querySelectorAll('.preset-item').forEach(btn => {
        btn.addEventListener('click', () => {
            fillPreset(btn.dataset.name, btn.dataset.watts, btn.dataset.hrs);
        });
    });

    // Tariff preset pills
    document.querySelectorAll('.preset-pill').forEach(pill => {
        pill.addEventListener('click', () => {
            document.querySelectorAll('.preset-pill').forEach(p => p.classList.remove('active'));
            pill.classList.add('active');
            DOM.tariff().value = pill.dataset.value;
        });
    });

    // Tariff input sync with pills
    DOM.tariff().addEventListener('input', () => {
        document.querySelectorAll('.preset-pill').forEach(p => {
            p.classList.toggle('active', p.dataset.value === DOM.tariff().value);
        });
    });

    // Keyboard shortcut: Enter triggers calculate when in any field
    document.querySelectorAll('input').forEach(inp => {
        inp.addEventListener('keydown', e => {
            if (e.key === 'Enter') { e.preventDefault(); calculate(); }
        });
    });
});