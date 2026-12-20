/* ===== ФОН (цвета и текстуры) ===== */
/* Все цвета и текстуры игры живут здесь. Рендер потом возьмёт их из window.Colors и window.Textures. */
window.Colors = {
    sky:    '#87ceeb', /* небо */
    ground: '#8b5a2b'  /* полотно земли — коричневый */
};

/* --- небо: цвет на всю страницу --- */
document.body.style.background = window.Colors.sky;

/* --- текстура полотна: рисуем шумную «земляную» картинку --- */
window.Textures = {};

(function () {
    const SIZE = 64; /* размер плитки текстуры */
    const cv = document.createElement('canvas');
    cv.width = SIZE; cv.height = SIZE;
    const ctx = cv.getContext('2d');

    /* базовый цвет полотна */
    ctx.fillStyle = window.Colors.ground;
    ctx.fillRect(0, 0, SIZE, SIZE);

    /* зерно: тёмные и светлые крапинки, как у земли */
    for (let i = 0; i < SIZE * SIZE * 0.6; i++) {
        const x = Math.random() * SIZE | 0;
        const y = Math.random() * SIZE | 0;
        const dark = Math.random() < 0.5;
        ctx.fillStyle = dark
            ? 'rgba(0,0,0,'   + (0.05 + Math.random() * 0.2) + ')'
            : 'rgba(255,220,180,' + (0.05 + Math.random() * 0.15) + ')';
        ctx.fillRect(x, y, 1, 1);
    }

    window.Textures.canvas = cv;

    /* стелим текстуру полотна на весь фон: сначала небо, поверх — земля.
       Пока рендера нет, земля видна как фон за джойстиком. */
    const url = 'url(' + cv.toDataURL() + ')';
    document.body.style.backgroundImage = url;
    document.body.style.backgroundSize = 'auto'; /* плитка повторяется */
})();
