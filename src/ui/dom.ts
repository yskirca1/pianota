type Attrs = { class?: string; text?: string; html?: string; onclick?: () => void };

/** Tiny element builder: `h('button', { class: 'primary', text: 'Başla', onclick })`. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Attrs = {},
  children: (Node | null)[] = [],
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (attrs.class) el.className = attrs.class;
  if (attrs.text !== undefined) el.textContent = attrs.text;
  if (attrs.html !== undefined) el.innerHTML = attrs.html;
  if (attrs.onclick) el.addEventListener('click', attrs.onclick);
  for (const c of children) if (c) el.append(c);
  return el;
}

export function show(root: HTMLElement, ...children: Node[]): void {
  root.replaceChildren(h('main', { class: 'screen' }, children));
}

/** The org's backlit display panel inside its graphite body; `below` sits under the panel (e.g. the keys). */
export function orgPanel(lcdChildren: Node[], below: Node[] = []): HTMLElement {
  return h('div', { class: 'org' }, [h('div', { class: 'lcd' }, lcdChildren), ...below]);
}
