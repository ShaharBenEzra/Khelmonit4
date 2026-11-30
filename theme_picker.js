// בחירת ערכת צבעים לדשבורד - הבחירה נשמרת ב-localStorage ונטענת מחדש בכל ביקור.
// "auto" = שקד ביום / גחלים בלילה + החשכה בלילה המאוחר. ההחלטה מתי זה
// יום נמצאת ב-DashboardAutoTheme (index.html), כדי שגם הטעינה הראשונה תשתמש בה.
(function () {
    const STORAGE_KEY = "dashboard-theme";
    const AUTO_ID = "auto";

    const AUTO_OPTION = { id: AUTO_ID, label: "אוטומטי: שקד ביום, גחלים בלילה", dots: ["#4d6b1f", "#fffdf9", "#ff7a33", "#0d0d0e"] };

    const THEMES = [
        { id: "gold",    label: "תורמוס",             cls: "theme-gold",    dots: ["#f2c94c", "#25231f", "#0e0d0b"] },
        { id: "steel",   label: "כחול פלדה",          cls: null,            dots: ["#6cb8e8", "#1f2329", "#0b0d10"] },
        { id: "emerald", label: "אזמרגד",             cls: "theme-emerald", dots: ["#4fd6a0", "#1c2620", "#0a0f0c"] },
        { id: "mono",    label: "מונוכרום",           cls: "theme-mono",    dots: ["#4ea3ff", "#232323", "#000000"] },
        { id: "sea",     label: "ים תיכון",           cls: "theme-sea",     dots: ["#ff8a65", "#172b27", "#061412"] },
        { id: "wine",    label: "יין ושמפניה",        cls: "theme-wine",    dots: ["#e8c39e", "#2a1b1f", "#120a0c"] },
        { id: "ember",   label: "גחלים",              cls: "theme-ember",   dots: ["#ff7a33", "#242427", "#0d0d0e"] },
        { id: "night",   label: "לילה",               cls: "theme-night",   dots: ["#7ee0c3", "#1a2236", "#070b16"] },
        { id: "day",     label: "מצב יום - שמש חזקה", cls: "theme-day",     dots: ["#b45309", "#e8e6e1", "#ffffff"], forceLight: true },
        { id: "morning", label: "בוקר",               cls: "theme-morning", dots: ["#1d5fd1", "#e4e9f0", "#ffffff"], forceLight: true },
        { id: "almond",  label: "שקד",                cls: "theme-almond",  dots: ["#4d6b1f", "#e9e3d8", "#fffdf9"], forceLight: true },
    ];

    function savedId() {
        return localStorage.getItem(STORAGE_KEY) || AUTO_ID;
    }

    // id = ערכה מהרשימה או "auto". באוטומטי - מחליטים לפי השעה הנוכחית
    function applyTheme(id) {
        const isAuto = id === AUTO_ID;
        const now = new Date();
        const resolvedId = isAuto ? DashboardAutoTheme.themeFor(now) : id;

        THEMES.forEach(t => { if (t.cls) document.body.classList.remove(t.cls); });
        const theme = THEMES.find(t => t.id === resolvedId) || THEMES[0];
        if (theme.cls) document.body.classList.add(theme.cls);
        document.body.classList.toggle("dark-mode", !theme.forceLight);
        document.body.classList.toggle("is-dimmed", isAuto && DashboardAutoTheme.isDimTime(now));

        localStorage.setItem(STORAGE_KEY, isAuto ? AUTO_ID : theme.id);
        renderPanel(isAuto ? AUTO_ID : theme.id);
    }

    // באוטומטי: בדיקה כל דקה (מעבר בזריחה/שקיעה ובשעות ההחשכה),
    // ומיד כשמגיעות שעות זריחה ושקיעה חדשות מ-weather_script.js
    function refreshAuto() {
        if (savedId() === AUTO_ID) applyTheme(AUTO_ID);
    }

    function renderPanel(activeId) {
        const panel = document.getElementById("theme-picker-panel");
        if (!panel) return;
        panel.querySelectorAll(".theme-swatch-row").forEach(el => el.remove());

        [AUTO_OPTION].concat(THEMES).forEach(theme => {
            const row = document.createElement("div");
            row.className = "theme-swatch-row"
                + (theme.id === activeId ? " is-selected" : "")
                + (theme.id === AUTO_ID ? " is-auto" : "");

            const dots = document.createElement("div");
            dots.className = "theme-swatch-dots";
            theme.dots.forEach(color => {
                const dot = document.createElement("span");
                dot.style.background = color;
                dots.appendChild(dot);
            });

            const label = document.createElement("span");
            label.className = "theme-swatch-label";
            label.textContent = theme.label;

            const check = document.createElement("span");
            check.className = "material-symbols-outlined theme-swatch-check";
            check.textContent = "check_circle";

            row.appendChild(dots);
            row.appendChild(label);
            row.appendChild(check);
            row.addEventListener("click", () => applyTheme(theme.id));

            panel.appendChild(row);
        });
    }

    document.addEventListener("DOMContentLoaded", () => {
        const btn   = document.getElementById("theme-picker-btn");
        const panel = document.getElementById("theme-picker-panel");
        if (!btn || !panel) return;

        renderPanel(savedId());

        setInterval(refreshAuto, 60 * 1000);
        window.addEventListener("dashboard-sun", refreshAuto);

        btn.addEventListener("click", (e) => {
            e.stopPropagation();
            panel.classList.toggle("is-open");
        });
        document.addEventListener("click", (e) => {
            if (!panel.contains(e.target) && e.target !== btn) {
                panel.classList.remove("is-open");
            }
        });
    });
})();
