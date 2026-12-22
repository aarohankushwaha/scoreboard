import { useEffect, useRef } from 'react';

export default function Particles() {
  const ref = useRef(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas.getContext('2d');
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let dots = [], frame;

    function draw() {
      ctx.clearRect(0, 0, innerWidth, innerHeight);
      ctx.fillStyle = 'rgba(249,115,22,.35)';
      for (const d of dots) {
        if (!still) {
          d.x = (d.x + d.dx + innerWidth) % innerWidth;
          d.y = (d.y + d.dy + innerHeight) % innerHeight;
        }
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
        ctx.fill();
      }
      if (!still) frame = requestAnimationFrame(draw);
    }

    function start() {
      cancelAnimationFrame(frame);
      canvas.width = innerWidth;
      canvas.height = innerHeight;
      const count = Math.min(90, Math.round((innerWidth * innerHeight) / 14000));
      dots = Array.from({ length: count }, () => ({
        x: Math.random() * innerWidth, y: Math.random() * innerHeight,
        dx: (Math.random() - .5) * .5, dy: (Math.random() - .5) * .5,
        r: 2 + Math.random() * 4,
      }));
      draw();
    }

    start();
    addEventListener('resize', start);
    return () => { cancelAnimationFrame(frame); removeEventListener('resize', start); };
  }, []);
  return <canvas ref={ref} className="particles" aria-hidden="true" />;
}
