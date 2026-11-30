/*
 * Event_script.js
 * ─────────────────────────────────────────────────────────
 * מה זה עושה:
 *   מושך את החגים והמועדים העבריים הקרובים ומציג אותם
 *   בעמודת "שבת ומועדים" בדשבורד, כל מועד עם "בעוד X ימים"
 *
 * API: https://www.hebcal.com (חינמי לחלוטין, ללא צורך במפתח)
 * תדירות: כל 30 דקות + מיד כשהמסך חוזר מ"שינה".
 *   לא מסתמכים על הרענון של auto_refresh.js: מסך טלוויזיה שנכנס
 *   ל-standby מקפיא את הטיימרים, והרענון יכול לא לקרות ימים שלמים -
 *   ואז הפרשה וה"בעוד X ימים" נשארים של שבוע שעבר.
 *
 * פרמטרים של ה-API:
 *   maj=on  → חגים מרכזיים (פסח, ראש השנה וכו')
 *   min=on  → מועדים קטנים (ט"ו בשבט, ל"ג בעומר וכו')
 *   mod=on  → מועדים מודרניים (יום העצמאות, חג הסיגד וכו')
 *   lg=he   → שמות בעברית
 *   start/end → חלון מתגלגל מהיום והלאה. לא year=now: זה נעצר
 *     ב-31 בדצמבר, ואחרי חנוכה הלוח היה מראה "אין מועדים קרובים".
 *     התאריך בכתובת גם מחליף אותה כל יום, כך שה-cache של הדפדפן
 *     אף פעם לא מגיש תשובה של יום קודם.
 * ─────────────────────────────────────────────────────────
 */

// שם ייחודי: Ynet_script.js כבר מגדיר REFRESH_MS גלובלי, ושני const באותו שם
// בשני קבצים מפילים את הקובץ השני כולו (SyntaxError)
const EVENTS_REFRESH_MS = 30 * 60 * 1000;
const HOLIDAYS_WINDOW_DAYS = 180;

const MONTH_NAMES = [
    "ינו׳","פבר׳","מרץ","אפר׳","מאי","יוני",
    "יולי","אוג׳","ספט׳","אוק׳","נוב׳","דצמ׳"
];

// "2026-10-30" → תאריך מקומי בחצות (new Date על המחרוזת הייתה מפרשת אותה כ-UTC)
function parseLocalDate(isoDate) {
    const [y, m, d] = isoDate.slice(0, 10).split('-').map(Number);
    return new Date(y, m - 1, d);
}

function startOfToday() {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

// Date → "2026-10-30" לפי השעון המקומי (toISOString היה נותן תאריך UTC - יום אחורה אחרי חצות)
function localIsoDate(date) {
    const pad = n => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

// כמה ימים מהיום, בעברית: היום / מחר / מחרתיים / בעוד 5 ימים
function daysAwayText(days) {
    if (days <= 0) return 'היום';
    if (days === 1) return 'מחר';
    if (days === 2) return 'מחרתיים';
    return `בעוד ${days} ימים`;
}

async function fetchHebrewHolidays() {
    const container = document.getElementById('holidays-list');
    if (!container) return;

    const today = startOfToday();
    const windowEnd = new Date(today.getFullYear(), today.getMonth(), today.getDate() + HOLIDAYS_WINDOW_DAYS);

    const url = 'https://www.hebcal.com/hebcal'
              + '?v=1&cfg=json&maj=on&min=on&mod=on'
              + `&start=${localIsoDate(today)}&end=${localIsoDate(windowEnd)}&lg=he`;

    try {
        const response = await fetch(url);
        if (!response.ok) throw new Error('שגיאת שרת');
        const data = await response.json();

        // מסנן רק אירועים מהיום והלאה, לוקח 3 הקרובים ביותר
        const upcoming = data.items
            .filter(item => parseLocalDate(item.date) >= today)
            .slice(0, 3);

        // בניית ה-HTML בפעולה אחת (יעיל יותר מ-appendChild בלולאה)
        let html = '';
        upcoming.forEach(event => {
            const eventDate = parseLocalDate(event.date);
            const days = Math.round((eventDate - today) / 86400000);
            html += `
                <div class="event-card">
                    <div class="event-date">
                        <span class="day">${eventDate.getDate()}</span>
                        <span class="month">${MONTH_NAMES[eventDate.getMonth()]}</span>
                    </div>
                    <div class="event-info">
                        <h4>${event.title}</h4>
                        <p class="${days <= 2 ? 'is-soon' : ''}">${daysAwayText(days)}</p>
                    </div>
                </div>
            `;
        });

        container.innerHTML = html || '<p class="panel-empty">אין מועדים קרובים</p>';

    } catch (error) {
        console.error("שגיאה בטעינת מועדים:", error);
        // נפילת רשת רגעית לא מוחקת רשימה שכבר מוצגת מרענון קודם
        if (!container.querySelector('.event-card')) {
            container.innerHTML = '<p class="panel-empty">לא הצלחנו לטעון את המועדים. ננסה שוב ברענון הבא.</p>';
        }
    }
}

/*
 * ─────────────────────────────────────────────────────────
 * לוח כניסת/יציאת שבת
 *   נמשך מ-hebcal לפי קואורדינטות ראשון לציון,
 *   ומציג את זמני הדלקת נרות והבדלה הקרובים,
 *   עם ספירה לאחור עד כניסת השבת (מתעדכנת כל 30 שניות).
 *   gy/gm/gd = התאריך של היום: hebcal מחזיר את השבת הקרובה אליו,
 *   כך שבמוצאי שבת עוד רואים "שבוע טוב" ובחצות עוברים לפרשה הבאה.
 * ─────────────────────────────────────────────────────────
 */

const SHABBAT_URL = 'https://www.hebcal.com/shabbat'
                   + '?cfg=json&geo=pos&latitude=31.9730&longitude=34.7925'
                   + '&tzid=Asia/Jerusalem&M=on&lg=he';

let shabbatCandles  = null;   // Date של הדלקת נרות
let shabbatHavdalah = null;   // Date של צאת שבת

function formatShabbatTime(date) {
    return date.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });
}

// יחידות זמן בעברית, כולל הצורות הזוגיות (יומיים, שעתיים)
function hebrewUnit(n, one, two, many) {
    if (n === 1) return one;
    if (n === 2) return two;
    return `${n} ${many}`;
}

function countdownText(ms) {
    const totalMinutes = Math.max(1, Math.ceil(ms / 60000));
    const days    = Math.floor(totalMinutes / 1440);
    const hours   = Math.floor((totalMinutes % 1440) / 60);
    const minutes = totalMinutes % 60;

    const parts = [];
    if (days)  parts.push(hebrewUnit(days, 'יום', 'יומיים', 'ימים'));
    if (hours) parts.push(hebrewUnit(hours, 'שעה', 'שעתיים', 'שעות'));
    if (!days && minutes) parts.push(hebrewUnit(minutes, 'דקה', '2 דקות', 'דקות'));

    // "יומיים ו־5 שעות" - לפני מספר כותבים ו־ עם מקף עברי
    return 'בעוד ' + parts.reduce((text, part) => text + ' ו' + (/^\d/.test(part) ? '־' : '') + part);
}

function updateShabbatCountdown() {
    const el = document.getElementById('shabbat-countdown');
    if (!el || !shabbatCandles || !shabbatHavdalah) return;

    const now = new Date();
    if (now < shabbatCandles) {
        el.textContent = 'כניסת שבת ' + countdownText(shabbatCandles - now);
    } else if (now < shabbatHavdalah) {
        el.textContent = 'שבת שלום';
    } else {
        el.textContent = 'שבוע טוב';
    }
}

async function fetchShabbatTimes() {
    const container = document.getElementById('shabbat-times');
    if (!container) return;

    const today = new Date();
    const url = SHABBAT_URL
              + `&gy=${today.getFullYear()}&gm=${today.getMonth() + 1}&gd=${today.getDate()}`;

    try {
        const response = await fetch(url);
        if (!response.ok) throw new Error('שגיאת שרת');
        const data = await response.json();

        const candles  = data.items.find(item => item.category === 'candles');
        const havdalah = data.items.find(item => item.category === 'havdalah');
        const parasha  = data.items.find(item => item.category === 'parashat');

        if (!candles || !havdalah) {
            container.innerHTML = '';
            return;
        }

        shabbatCandles  = new Date(candles.date);
        shabbatHavdalah = new Date(havdalah.date);

        container.innerHTML = `
            <div class="shabbat-card">
                <div class="shabbat-title">
                    <span class="material-symbols-outlined">nightlight</span>
                    <span>${parasha ? parasha.hebrew : 'שבת'}</span>
                </div>
                <div class="shabbat-countdown" id="shabbat-countdown"></div>
                <div class="shabbat-times-row">
                    <div class="shabbat-time shabbat-in">
                        <span class="shabbat-label">כניסת שבת</span>
                        <span class="shabbat-value">${formatShabbatTime(shabbatCandles)}</span>
                    </div>
                    <div class="shabbat-time shabbat-out">
                        <span class="shabbat-label">צאת שבת</span>
                        <span class="shabbat-value">${formatShabbatTime(shabbatHavdalah)}</span>
                    </div>
                </div>
            </div>
        `;
        updateShabbatCountdown();

    } catch (error) {
        // משאירים את מה שכבר מוצג - הניסיון הבא בעוד חצי שעה
        console.error("שגיאה בטעינת זמני שבת:", error);
    }
}

function refreshEvents() {
    fetchHebrewHolidays();
    fetchShabbatTimes();
}

document.addEventListener('DOMContentLoaded', refreshEvents);
setInterval(refreshEvents, EVENTS_REFRESH_MS);              // פרשה ומועדים – כל 30 דקות
setInterval(updateShabbatCountdown, 30000);          // ספירה לאחור – כל 30 שניות

// מסך קיוסק שחזר מ"שינה" מתעדכן מיד ולא מחכה למחזור הבא
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') refreshEvents();
});
