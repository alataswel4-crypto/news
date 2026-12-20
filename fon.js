/* ===== ФОН (цвета) ===== */
/* Все цвета игры живут здесь. Рендер берёт их из window.Colors. */
window.Colors = {
    sky:    '#87ceeb', /* небо */
    ground: '#8b5a2b'  /* полотно земли — коричневый */
};

/* Небо: цвет на всю страницу. Травы нет — небо везде. */
document.body.style.background = window.Colors.sky;
