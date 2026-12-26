'use strict';
for (const link of document.querySelectorAll('.game')) {
  for (let i = 0; i < 4; i++) {
    link.insertAdjacentHTML('beforeend','<svg class="corner" aria-hidden="true"><use href="#corner"/></svg>');
  }
}
for (const button of document.querySelectorAll('[data-open]')) {
  const dialog = document.getElementById(button.dataset.open);
  button.setAttribute('aria-haspopup', 'dialog');
  button.addEventListener('click', () => {
    dialog.showModal();
    dialog.scrollTop = 0;
  });
  dialog.addEventListener('click', event => {
    const b = dialog.getBoundingClientRect();
    if (event.clientX < b.left || event.clientX > b.right ||
        event.clientY < b.top || event.clientY > b.bottom) dialog.close();
  });
}

// A fixed star chart. Redraw only if the page dimensions change.
const canvas = document.querySelector('canvas');
function sky() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  const scale = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.ceil(w * scale);
  canvas.height = Math.ceil(h * scale);
  const ctx = canvas.getContext('2d');
  ctx.scale(scale,scale);
  let seed = 140;
  const rand = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < w*h/685; i++) {
    const x = rand()*w, y = rand()*h, r = .25 + rand()**4;
    ctx.fillStyle = rand() > .45 ? '#a9cce8' : '#ffda9c';
    ctx.globalAlpha = .08 + rand()*.52;
    ctx.beginPath();
    ctx.arc(x,y,r,0,Math.PI*2);
    ctx.fill();
    if (r > 1.21) {
      ctx.fillRect(x-.4,y-4,.8,8);
      ctx.fillRect(x-3,y-.4,6,.8);
    }
  }
  ctx.translate(w/2,h*.55);
  const radius = Math.min(w*.47, h*.70);
  ctx.lineWidth = .75;
  ctx.strokeStyle = '#c7aa7a';
  ctx.globalAlpha = .15;
  for (const size of [.82,.95,.977,1]) {
    ctx.beginPath();
    ctx.arc(0,0,radius*size,0,Math.PI*2);
    ctx.stroke();
  }
  for (let i = 0; i < 360; i++) {
    ctx.rotate(Math.PI / 180);
    ctx.beginPath();
    ctx.moveTo(0,radius*.977);
    ctx.lineTo(0, radius*.977-(i%10 ? 4 : 15));
    ctx.stroke();
    if (i%30 === 0) {
      ctx.beginPath();
      ctx.moveTo(0,radius);
      ctx.lineTo(radius*.5,-radius*.866);
      ctx.stroke();
    }
  }
}
new ResizeObserver(sky).observe(canvas);
