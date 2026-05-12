export function pushAlert(container, { kind, title, text }) {
  const div = document.createElement('div');
  div.className = `alert alert--${kind || 'warn'}`;

  // Icon
  const iconEl = document.createElement('i');
  iconEl.className = 'alert__icon fa-solid';
  if (kind === 'ok') iconEl.classList.add('fa-circle-check');
  else if (kind === 'bad') iconEl.classList.add('fa-circle-xmark');
  else iconEl.classList.add('fa-triangle-exclamation');
  div.appendChild(iconEl);

  // Content wrapper
  const content = document.createElement('div');
  content.className = 'alert__content';

  const t = document.createElement('div');
  t.className = 'alert__title';
  t.textContent = title;
  content.appendChild(t);

  const p = document.createElement('div');
  p.className = 'alert__text';
  p.textContent = text;
  content.appendChild(p);

  div.appendChild(content);
  container.appendChild(div);
}
