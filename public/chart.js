const dayLabel = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

function tickStep(peak, minimum) {
  const tentative = Math.max(minimum, peak / 4);
  const magnitude = 10 ** Math.floor(Math.log10(tentative));
  const step = [1, 2, 2.5, 5, 10].find((factor) => factor * magnitude >= tentative);
  return step * magnitude;
}

export function createTrendChart(canvas, reading) {
  const ctx = canvas.getContext('2d');
  let series = [];
  let metric;
  let selected = 0;
  let bounds;

  function draw() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (!width || !height || !series.length) return;
    const scale = window.devicePixelRatio || 1;
    const pixels = [Math.round(width * scale), Math.round(height * scale)];
    if (canvas.width !== pixels[0] || canvas.height !== pixels[1]) {
      [canvas.width, canvas.height] = pixels;
    }

    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const compact = width < 450;
    const left = compact ? 46 : 52;
    const right = width - 9;
    const top = 13;
    const bottom = height - 29;
    const stepX = (right - left) / Math.max(1, series.length - 1);
    bounds = { left, right, stepX };
    const values = series.map((day) => day.observed ? day[metric.key] : null);
    const tick = tickStep(Math.max(0, ...values.map((value) => value ?? 0)), metric.minimum);
    const max = tick * 4;
    const x = (i) => left + stepX * i;
    const y = (value) => bottom - (bottom - top) * value / max;

    const weekStart = Math.max(0, series.length - 7);
    const weekEdge = Math.max(left, x(weekStart) - stepX / 2);
    ctx.fillStyle = '#203a41';
    ctx.fillRect(weekEdge, top, right - weekEdge, bottom - top);

    ctx.font = '12px system-ui';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right';
    for (let i = 0; i <= 4; i++) {
      const lineY = y(tick * i);
      ctx.strokeStyle = i === 0 ? '#466063' : '#32484a';
      ctx.beginPath();
      ctx.moveTo(left, lineY);
      ctx.lineTo(right, lineY);
      ctx.stroke();
      ctx.fillStyle = '#abc1c1';
      ctx.fillText(metric.axis(tick * i), left - 8, lineY);
    }

    const labelStep = compact ? 14 : 7;
    series.forEach((day, index) => {
      if (index !== series.length - 1 && (index % labelStep || (index > 0 && index > series.length - 5))) return;
      ctx.textAlign = index === 0 ? 'left' : index === series.length - 1 ? 'right' : 'center';
      ctx.fillText(dayLabel.format(new Date(day.date)), x(index), height - 9);
    });

    const sections = [];
    let section = [];
    values.forEach((value, index) => {
      if (value === null) {
        if (section.length) sections.push(section);
        section = [];
        ctx.fillStyle = '#abc1c1';
        ctx.fillRect(x(index) - 2, bottom - 2, 4, 2);
      } else {
        section.push([x(index), y(value)]);
      }
    });
    if (section.length) sections.push(section);

    const fill = ctx.createLinearGradient(0, top, 0, bottom);
    fill.addColorStop(0, 'rgba(114, 231, 201, .23)');
    fill.addColorStop(1, 'rgba(114, 231, 201, .025)');
    ctx.lineWidth = 2.25;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#78e9c8';
    for (const points of sections) {
      const [first, ...rest] = points;
      ctx.beginPath();
      ctx.moveTo(...first);
      rest.forEach((point) => ctx.lineTo(...point));
      ctx.stroke();
      ctx.lineTo(points.at(-1)[0], bottom);
      ctx.lineTo(first[0], bottom);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      if (points.length === 1) {
        ctx.beginPath();
        ctx.arc(...first, 2.5, 0, 2 * Math.PI);
        ctx.fillStyle = '#78e9c8';
        ctx.fill();
      }
    }

    const value = values[selected];
    const selectedX = x(selected);
    ctx.strokeStyle = '#7da8a5';
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 4]);
    ctx.beginPath();
    ctx.moveTo(selectedX, top);
    ctx.lineTo(selectedX, bottom);
    ctx.stroke();
    ctx.setLineDash([]);
    if (value !== null) {
      ctx.beginPath();
      ctx.arc(selectedX, y(value), 4, 0, 2 * Math.PI);
      ctx.fillStyle = '#78e9c8';
      ctx.fill();
      ctx.strokeStyle = '#152d33';
      ctx.stroke();
    }

    const detail = `${dayLabel.format(new Date(series[selected].date))} · ${value === null ? 'No data' : metric.value(value)}`;
    if (reading.textContent !== detail) reading.textContent = detail;
  }

  function select(index) {
    const next = Math.min(series.length - 1, Math.max(0, index));
    if (next !== selected) {
      selected = next;
      draw();
    }
  }

  function selectFromPointer(event) {
    if (!bounds?.stepX) return;
    const x = event.clientX - canvas.getBoundingClientRect().left;
    if (x >= bounds.left && x <= bounds.right) select(Math.round((x - bounds.left) / bounds.stepX));
  }

  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'mouse') selectFromPointer(event);
  });
  canvas.addEventListener('pointerdown', selectFromPointer);
  canvas.addEventListener('keydown', (event) => {
    if (!series.length) return;
    const destinations = { ArrowLeft: selected - 1, ArrowRight: selected + 1, Home: 0, End: series.length - 1 };
    if (Object.hasOwn(destinations, event.key)) {
      event.preventDefault();
      select(destinations[event.key]);
    }
  });

  new ResizeObserver(draw).observe(canvas);
  return {
    show(days, config) {
      series = days;
      metric = config;
      selected = days.length - 1;
      canvas.setAttribute('aria-label', config.label);
      draw();
    },
  };
}
