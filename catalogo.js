(function () {
  const $ = id => document.getElementById(id);
  const fmt = n => '$' + Math.round(n).toLocaleString('es-AR');
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let lineas = [];          // [{ tipo, linea, foto, aromas:[{id, aroma, precio, disponible}] }]
  let carrito = JSON.parse(localStorage.getItem('serenite-carrito') || '[]');
  let filtro = 'Todos';
  const ORDEN = ['Sahumerios', 'Velas', 'Difusores', 'Aromatizantes', 'Esencias'];
  const pos = t => { const i = ORDEN.indexOf(t); return i < 0 ? 99 : i; };
  const cmpTipo = (a, b) => (pos(a) - pos(b)) || a.localeCompare(b, 'es');

  function parseCSV(txt) {
    const filas = []; let fila = [], campo = '', comillas = false;
    for (let i = 0; i < txt.length; i++) {
      const c = txt[i];
      if (comillas) {
        if (c === '"' && txt[i + 1] === '"') { campo += '"'; i++; }
        else if (c === '"') comillas = false;
        else campo += c;
      } else if (c === '"') comillas = true;
      else if (c === ',') { fila.push(campo); campo = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && txt[i + 1] === '\n') i++;
        fila.push(campo); filas.push(fila); fila = []; campo = '';
      } else campo += c;
    }
    if (campo || fila.length) { fila.push(campo); filas.push(fila); }
    return filas;
  }
  const num = s => Number(String(s).replace(/[^\d,.-]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.')) || 0;

  function armar(filas) {
    const [cab, ...datos] = filas;
    const ix = n => cab.findIndex(h => h.trim().toLowerCase() === n);
    const I = { id: ix('id'), tipo: ix('tipo'), linea: ix('línea'), aroma: ix('aroma'), precio: ix('precio'), estado: ix('estado'), foto: ix('foto'), unid: ix('unidades'), fotop: ix('foto producto') };
    const mapa = new Map();
    datos.forEach(r => {
      if (!r[I.linea]) return;
      const k = r[I.tipo] + '|' + r[I.linea];
      if (!mapa.has(k)) mapa.set(k, { tipo: r[I.tipo], linea: r[I.linea], foto: '', aromas: [] });
      const l = mapa.get(k);
      const fotoP = I.fotop >= 0 ? r[I.fotop] : '';
      if (!l.foto && (fotoP || r[I.foto])) l.foto = fotoP || r[I.foto];
      l.aromas.push({ id: r[I.id], aroma: r[I.aroma], foto: r[I.foto] || fotoP, precio: num(r[I.precio]), disponible: r[I.estado] === 'Disponible', unid: I.unid >= 0 ? num(r[I.unid]) : 0 });
    });
    lineas = [...mapa.values()].sort((a, b) =>
      (b.aromas.some(x => x.disponible) - a.aromas.some(x => x.disponible)) || cmpTipo(a.tipo, b.tipo) || a.linea.localeCompare(b.linea, 'es'));
  }

  function pintarFiltros() {
    const tipos = ['Todos', ...new Set(lineas.map(l => l.tipo).sort(cmpTipo))];
    $('filtros').innerHTML = tipos.map(t => `<button class="${t === filtro ? 'on' : ''}">${esc(t)}</button>`).join('');
    $('filtros').querySelectorAll('button').forEach(b => b.onclick = () => { filtro = b.textContent; pintarFiltros(); pintar(); });
  }

  function pintar() {
    const vis = lineas.filter(l => filtro === 'Todos' || l.tipo === filtro);
    $('productos').innerHTML = vis.map((l, n) => {
      const precios = l.aromas.map(a => a.precio), min = Math.min(...precios), max = Math.max(...precios);
      const hay = l.aromas.some(a => a.disponible);
      const foto = l.foto ? `<img src="${esc(l.foto)}" alt="${esc(l.linea)}" loading="lazy">` : `<div class="sinfoto">${esc(l.linea)}</div>`;
      const opciones = l.aromas.map(a => `<option value="${esc(a.id)}" ${a.disponible ? '' : 'disabled'}>${esc(a.aroma)}${min !== max ? ' · ' + fmt(a.precio) : ''}${a.disponible ? '' : ' (sin stock)'}</option>`).join('');
      return `<article class="prod">${foto}<div class="info">
        <h3>${esc(l.linea)}</h3>
        <div class="precio">${min !== max ? 'desde ' : ''}${fmt(min)}</div>
        ${l.aromas[0].unid > 0 ? `<div class="unidad">Caja x${l.aromas[0].unid} · ${fmt(min / l.aromas[0].unid)} c/u</div>` : ''}
        ${hay ? `<select data-n="${n}">${opciones}</select>
        <div class="acciones"><input type="number" min="1" value="1" inputmode="numeric" aria-label="Cantidad"><button class="btn" data-n="${n}">Agregar</button></div>`
        : '<div class="agotado">Sin stock por ahora</div>'}
      </div></article>`;
    }).join('') || '<p class="aviso">No hay productos en esta categoría.</p>';
    $('productos').querySelectorAll('.prod select').forEach(s => {
      const primera = [...s.options].find(o => !o.disabled); if (primera) s.value = primera.value;
      // al elegir un aroma con foto propia, se muestra esa foto
      s.onchange = () => {
        const l = vis[s.dataset.n], a = l.aromas.find(x => String(x.id) === s.value), img = s.closest('.prod').querySelector('img');
        if (img && a) img.src = a.foto || l.foto;
      };
    });
    $('productos').querySelectorAll('button.btn').forEach(b => b.onclick = () => {
      const l = vis[b.dataset.n], card = b.closest('.prod');
      const a = l.aromas.find(x => String(x.id) === card.querySelector('select').value);
      const cant = Math.max(1, parseInt(card.querySelector('input').value, 10) || 1);
      const ya = carrito.find(c => c.id === a.id);
      if (ya) ya.cant += cant; else carrito.push({ id: a.id, linea: l.linea, aroma: a.aroma, precio: a.precio, cant });
      guardar(); b.textContent = '¡Agregado!'; setTimeout(() => b.textContent = 'Agregar', 1200);
    });
  }

  function guardar() {
    localStorage.setItem('serenite-carrito', JSON.stringify(carrito));
    const n = carrito.reduce((s, c) => s + c.cant, 0);
    $('verCarrito').hidden = n === 0; $('cuenta').textContent = `(${n})`;
    $('items').innerHTML = carrito.map((c, i) =>
      `<div class="linea"><span>${c.cant} × ${esc(c.linea)} – ${esc(c.aroma)}</span><span>${fmt(c.precio * c.cant)} <button data-i="${i}" aria-label="Quitar">✕</button></span></div>`).join('');
    $('items').querySelectorAll('button').forEach(b => b.onclick = () => { carrito.splice(b.dataset.i, 1); guardar(); if (!carrito.length) $('carrito').hidden = true; });
    $('total').textContent = fmt(carrito.reduce((s, c) => s + c.precio * c.cant, 0));
  }

  // Al cargar el catálogo, actualiza precios del carrito guardado y saca lo que ya no está disponible.
  function sincronizarCarrito() {
    const todos = new Map(); lineas.forEach(l => l.aromas.forEach(a => todos.set(String(a.id), a)));
    carrito = carrito.filter(c => todos.get(String(c.id))?.disponible).map(c => ({ ...c, precio: todos.get(String(c.id)).precio }));
    guardar();
  }

  $('verCarrito').onclick = () => $('carrito').hidden = false;
  $('cerrar').onclick = () => $('carrito').hidden = true;
  $('carrito').onclick = e => { if (e.target.id === 'carrito') $('carrito').hidden = true; };
  $('enviar').onclick = () => {
    const nombre = $('nombre').value.trim();
    if (!nombre) { $('nombre').focus(); $('nombre').placeholder = 'Contanos tu nombre'; return; }
    const entrega = document.querySelector('input[name=entrega]:checked').value;
    const pago = document.querySelector('input[name=pago]:checked').value;
    const texto = [`¡Hola Serenité! Soy ${nombre} y quiero hacer este pedido:`, '',
      ...carrito.map(c => `• ${c.cant} × ${c.linea} – ${c.aroma} (${fmt(c.precio * c.cant)})`), '',
      `Total: ${$('total').textContent}`, `Entrega: ${entrega}`, `Pago: ${pago}`].join('\n');
    window.open(`https://wa.me/${CONFIG.WHATSAPP}?text=${encodeURIComponent(texto)}`, '_blank');
  };

  const url = CONFIG.CSV_URL + (CONFIG.CSV_URL.includes('?') ? '&' : '?') + 't=' + Date.now();
  fetch(url).then(r => { if (!r.ok) throw new Error(r.status); return r.text(); })
    .then(t => { armar(parseCSV(t)); pintarFiltros(); pintar(); sincronizarCarrito(); })
    .catch(() => { $('productos').innerHTML = '<p class="aviso">No pudimos cargar los productos. Escribinos por WhatsApp.</p>'; guardar(); });
})();
