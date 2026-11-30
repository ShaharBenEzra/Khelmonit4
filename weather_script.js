/*
 * weather_script.js
 * ─────────────────────────────────────────────────────────
 * מה זה עושה:
 *   1. מושך מזג אוויר נוכחי + תחזית 7 ימים (מקסימום ומינימום) מ-open-meteo.com
 *   2. בונה את עמודות התחזית ב-HTML (forecast-container): לכל יום פס
 *      שמראה את טווח הטמפרטורות שלו, על סקאלה אחת משותפת לכל השבוע
 *   3. מציג שעון ותאריך שמתעדכנים כל 10 שניות
 *   4. מציג את התאריך העברי (hebcal.com)
 *
 * API: https://open-meteo.com (חינמי לחלוטין, ללא צורך במפתח)
 * תדירות עדכון מזג אוויר: כל 30 דקות
 *
 * לשינוי עיר: שנה את LAT ו-LON בלבד
 * ─────────────────────────────────────────────────────────
 */

// קואורדינטות ראשון לציון
const LAT = 31.97;
const LON = 34.81;

document.addEventListener('DOMContentLoaded', () => {

    // בניית מסגרת HTML לתחזית השבועית (7 עמודות ריקות בהתחלה)
    const forecastContainer = document.getElementById('forecast-container');
    if (forecastContainer) {
        forecastContainer.innerHTML = '';
        for (let i = 0; i < 7; i++) {
            forecastContainer.innerHTML += `
                <div class="forecast-item">
                    <span class="fc-day">--</span>
                    <span class="material-symbols-outlined fc-icon">cloud</span>
                    <span class="fc-max">--°</span>
                    <span class="fc-track"><span class="fc-fill"></span></span>
                    <span class="fc-min">--°</span>
                </div>
            `;
        }
    }

    // משיכת נתונים מהAPI ועדכון הממשק
    async function updateWeather() {
        try {
            const url = `https://api.open-meteo.com/v1/forecast`
                      + `?latitude=${LAT}&longitude=${LON}`
                      + `&current_weather=true`
                      + `&daily=weathercode,temperature_2m_max,temperature_2m_min,sunrise,sunset`
                      + `&timezone=auto`;

            const response = await fetch(url);
            const data = await response.json();

            // זריחה ושקיעה של היום - בשביל ערכת הצבעים האוטומטית (theme_picker.js).
            // נשמר ב-localStorage כדי שהערכה הנכונה תוחל כבר בטעינה הבאה, לפני הרשת.
            // השעות מגיעות בזמן מקומי ("2026-10-21T06:20"), בלי אזור זמן.
            const sun = { date: data.daily.time[0], sunrise: data.daily.sunrise[0], sunset: data.daily.sunset[0] };
            try { localStorage.setItem('dashboard-sun', JSON.stringify(sun)); } catch (e) { /* אין אחסון - נשתמש בברירת המחדל */ }
            window.dispatchEvent(new CustomEvent('dashboard-sun', { detail: sun }));

            const maxes = data.daily.temperature_2m_max.slice(0, 7).map(Math.round);
            const mins  = data.daily.temperature_2m_min.slice(0, 7).map(Math.round);

            // עדכון טמפרטורה, אייקון ותיאור נוכחיים
            const current = data.current_weather;
            const isDay = current.is_day !== 0;
            document.querySelector('.main-temp').textContent = `${Math.round(current.temperature)}°`;
            document.getElementById('main-weather-icon').textContent = getWeatherIcon(current.weathercode, isDay);
            const descEl  = document.getElementById('weather-desc');
            const rangeEl = document.getElementById('weather-range');
            if (descEl)  descEl.textContent  = getWeatherText(current.weathercode, isDay);
            if (rangeEl) rangeEl.textContent = `היום ${mins[0]}°–${maxes[0]}°`;

            // סקאלה אחת לכל השבוע - כך שאפשר להשוות ימים לפי גובה הפס
            const weekLow  = Math.min(...mins);
            const weekHigh = Math.max(...maxes);
            const span = Math.max(weekHigh - weekLow, 1);

            // עדכון תחזית 7 ימים
            const daysHe = ["א׳","ב׳","ג׳","ד׳","ה׳","ו׳","שבת"];
            const todayIndex = new Date().getDay();
            const items = document.querySelectorAll('.forecast-item');

            items.forEach((item, i) => {
                item.classList.toggle('is-today', i === 0);
                item.querySelector('.fc-day').textContent  = (i === 0) ? "היום" : daysHe[(todayIndex + i) % 7];
                item.querySelector('.fc-icon').textContent = getWeatherIcon(data.daily.weathercode[i], true);
                item.querySelector('.fc-max').textContent  = `${maxes[i]}°`;
                item.querySelector('.fc-min').textContent  = `${mins[i]}°`;

                const fill = item.querySelector('.fc-fill');
                fill.style.top    = `${((weekHigh - maxes[i]) / span) * 100}%`;
                fill.style.bottom = `${((mins[i] - weekLow) / span) * 100}%`;
            });

        } catch (error) {
            console.error("שגיאה בטעינת מזג האוויר:", error);
        }
    }

    /*
     * המרת קוד מזג אוויר (WMO) לאייקון Material Symbol
     * קודים: 0=שמש, 1-3=מעונן חלקית, 45-48=ערפל, 51-67=גשם,
     *        71-77=שלג, 80-82=ממטרים, 95+=סופה
     */
    function getWeatherIcon(code, isDay) {
        if (code === 0)               return isDay ? 'wb_sunny' : 'clear_night';
        if (code <= 2)                return isDay ? 'partly_cloudy_day' : 'partly_cloudy_night';
        if (code === 3)               return 'cloud';
        if (code === 45 || code === 48) return 'foggy';
        if (code >= 51 && code <= 67) return 'rainy';
        if (code >= 71 && code <= 77) return 'ac_unit';
        if (code >= 80 && code <= 82) return 'rainy';
        if (code >= 95)               return 'thunderstorm';
        return 'cloud';
    }

    function getWeatherText(code, isDay) {
        if (code === 0)               return isDay ? 'שמשי' : 'בהיר';
        if (code === 1)               return 'בהיר ברובו';
        if (code === 2)               return 'מעונן חלקית';
        if (code === 3)               return 'מעונן';
        if (code === 45 || code === 48) return 'ערפל';
        if (code >= 51 && code <= 57) return 'טפטוף';
        if (code >= 61 && code <= 67) return 'גשם';
        if (code >= 71 && code <= 77) return 'שלג';
        if (code >= 80 && code <= 82) return 'ממטרים';
        if (code >= 95)               return 'סופת רעמים';
        return '';
    }

    // שעון ותאריך
    function updateClock() {
        const now = new Date();
        const timeEl = document.getElementById('time');
        const dateEl = document.getElementById('date');
        if (timeEl) timeEl.textContent = now.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });
        if (dateEl) dateEl.textContent = now.toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'long' });
    }

    /*
     * תאריך עברי (למשל "כ״ט בתשרי תשפ״ז") מהממיר של hebcal.
     * מסירים את הניקוד שה-API מחזיר. אם אין רשת - השורה פשוט נשארת ריקה.
     */
    async function updateHebrewDate() {
        const el = document.getElementById('hebrew-date');
        if (!el) return;
        const now = new Date();
        const iso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
        try {
            const response = await fetch(`https://www.hebcal.com/converter?cfg=json&date=${iso}&g2h=1&strict=1`);
            if (!response.ok) throw new Error('שגיאת שרת');
            const data = await response.json();
            if (data.hebrew) el.textContent = data.hebrew.replace(/[֑-ׇ]/g, '');
        } catch (error) {
            console.error("שגיאה בטעינת התאריך העברי:", error);
        }
    }

    // הפעלה ראשונית
    updateClock();
    updateWeather();
    updateHebrewDate();

    setInterval(updateClock,      10000);    // שעון – כל 10 שניות
    setInterval(updateWeather,    1800000);  // מזג אוויר – כל 30 דקות
    setInterval(updateHebrewDate, 1800000);  // תאריך עברי – כל 30 דקות (מתחלף בחצות)
});
