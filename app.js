(function () {
  'use strict';

  var NS = 'http://www.w3.org/2000/svg';
  var calmo = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho',
    'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  var CATEGORIAS = ['viagens', 'casa', 'pessoas', 'escola', 'trabalho'];
  var ICONES = ['copo', 'folha', 'arcoiris', 'basket'];
  var CHAOS = ['#12404a', '#8f1d2c', '#20357f', '#5c1846', '#a8321a'];

  function $(id) { return document.getElementById(id); }
  var html = document.documentElement;
  var pagina = $('pagina'), lista = $('lista'), hoje = $('hoje'), chao = $('chao'), anoEl = $('ano');
  var cru = $('cru'), cruDentro = $('cru-dentro'), queimado = $('queimado'), ramais = $('ramais');
  var svgCru = $('svg-cru'), svgQueimado = $('svg-queimado'), svgRamais = $('svg-ramais');
  var tela = $('faiscas'), ctx = tela.getContext('2d');
  var fogo = hoje.querySelector('.fogo'), hojeTexto = hoje.querySelector('.hoje-texto');

  if (!calmo) html.classList.add('js-anim');

  var eventos = [];          // {ev, li, d, ay, ax, ramal, estado, t0}
  var tabela = [];           // pontos do rastilho, y sempre crescente
  var marcosAno = [];        // [y, ano decimal]
  var largura = 0, altura = 0, docH = 0, inicioY = 0, fimY = 0, maxScroll = 0;
  var cabeca = null;         // y atual da cabeça a arder

  /* ---------- utilitários ---------- */
  function el(nome, classe, texto) {
    var e = document.createElement(nome);
    if (classe) e.className = classe;
    if (texto !== undefined) e.textContent = texto;
    return e;
  }
  function svg(nome, attrs, pai) {
    var e = document.createElementNS(NS, nome);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (pai) pai.appendChild(e);
    return e;
  }
  var semente = 7;
  function acaso() { semente = (semente * 16807) % 2147483647; return semente / 2147483647; }
  function limitar(v, a, b) { return v < a ? a : v > b ? b : v; }
  function f1(v) { return Math.round(v * 10) / 10; }

  /* ---------- datas ---------- */
  function lerData(s) {
    var p = String(s || '').split('-');
    var a = parseInt(p[0], 10), m = parseInt(p[1], 10), d = parseInt(p[2], 10);
    if (!isFinite(a)) a = new Date().getFullYear();
    if (!(m >= 1 && m <= 12)) m = 0;
    if (!(d >= 1 && d <= 31) || !m) d = 0;
    return { a: a, m: m, d: d, valor: a + ((m || 6.5) - 1) / 12 + (d || 15) / 372 };
  }
  function escreverData(d, aprox) {
    if (!d.m) return (aprox ? 'por volta de ' : '') + d.a;
    var t = (d.d ? d.d + ' de ' : '') + MESES[d.m - 1] + ' de ' + d.a;
    return (aprox ? 'c. ' : '') + t;
  }

  /* ---------- acontecimentos ---------- */
  function criarEvento(ev, i) {
    var d = lerData(ev.data);
    var cat = CATEGORIAS.indexOf(ev.categoria) >= 0 ? ev.categoria : 'outro';
    var li = el('li', 'evento c-' + cat + ' f' + (i % 4) + ' ' + (i % 2 ? 'esq' : 'dir'));
    li.style.setProperty('--r', [1.6, -2.2, 1.2, -1.4, 2.4, -1.8][i % 6] + 'deg');

    var raios = svg('svg', { 'class': 'raios', viewBox: '-100 -100 200 200', 'aria-hidden': 'true' });
    for (var k = 0; k < 14; k++) {
      var longo = k % 2 ? 80 : 98;
      svg('path', { d: 'M46 -1.5 L' + longo + ' -5 Q' + (longo + 3) + ' 0 ' + longo + ' 4 L48 2 Z', transform: 'rotate(' + (k * 360 / 14 + 6) + ')' }, raios);
    }
    var papel = el('article', 'papel');
    var sombra = el('div', 'sombra'), folha = el('div', 'folha');
    sombra.setAttribute('aria-hidden', 'true');
    folha.setAttribute('aria-hidden', 'true');
    var c = el('div', 'conteudo');
    // "icone" troca só a ilustração; um valor desconhecido fica com a da categoria
    var icone = ICONES.indexOf(ev.icone) >= 0 ? ev.icone : cat;
    var arte = $('il-' + icone).content.firstElementChild.cloneNode(true);
    c.appendChild(arte);
    var h2 = el('h2');
    // as palavras com hífen não se partem a meio
    String(ev.titulo || '').split(/(\S+-\S+)/).forEach(function (parte, j) {
      if (parte) h2.appendChild(j % 2 ? el('span', 'junto', parte) : document.createTextNode(parte));
    });
    c.appendChild(h2);
    var quando = el('time', 'quando', escreverData(d, ev.aprox));
    quando.setAttribute('datetime', String(ev.data || ''));
    c.appendChild(quando);
    if (ev.local) c.appendChild(el('p', 'local', ev.local));
    if (ev.texto) c.appendChild(el('p', 'texto', ev.texto));
    (Array.isArray(ev.fotos) ? ev.fotos : []).forEach(function (f) {
      if (!f || String(f.src).indexOf('data:image/') !== 0) return;
      var moldura = el('figure', 'foto'), img = el('img');
      img.alt = 'Fotografia: ' + String(ev.titulo || '');
      if (f.largura > 0 && f.altura > 0) { img.width = f.largura; img.height = f.altura; }
      img.src = f.src;
      moldura.appendChild(img);
      c.appendChild(moldura);
      // volta a medir o rastilho quando a imagem estiver pronta
      if (img.decode) img.decode().then(remedir, remedir);
      else img.addEventListener('load', remedir);
    });
    if (ev.privado) c.appendChild(el('p', 'privado', 'Só para mim'));
    papel.appendChild(sombra);
    papel.appendChild(folha);
    papel.appendChild(c);
    li.appendChild(raios);
    li.appendChild(papel);
    lista.appendChild(li);
    return { li: li, d: d, estado: 0, t0: 0, ramal: null };
  }

  function preparar(dados) {
    var ordenados = dados.map(function (ev) { return { ev: ev, v: lerData(ev.data).valor }; })
      .sort(function (a, b) { return a.v - b.v; });
    eventos = ordenados.map(function (o, i) { return criarEvento(o.ev, i); });
    eventos.forEach(function (e, i) {
      var intervalo = i ? (e.d.valor - eventos[i - 1].d.valor) * 62 : 0;
      e.li.style.marginTop = Math.round(limitar(intervalo, 90, 320)) + 'px';
    });
  }

  /* ---------- decorações ---------- */
  function raiosCapa(id) {
    var g = $(id);
    for (var k = 0; k < 22; k++) {
      var a = k * Math.PI * 2 / 22, b = a + 0.13, r = k % 2 ? 330 : 430, r0 = 66;
      svg('path', {
        d: 'M' + f1(88 + Math.cos(a + 0.05) * r0) + ' ' + f1(86 + Math.sin(a + 0.05) * r0) +
          'L' + f1(88 + Math.cos(a) * r) + ' ' + f1(86 + Math.sin(a) * r) +
          'L' + f1(88 + Math.cos(b) * r) + ' ' + f1(86 + Math.sin(b) * r) + 'Z',
        fill: k % 2 ? '#ff7a3d' : '#fff3df', opacity: k % 2 ? 0.34 : 0.13
      }, g);
    }
  }

  function estouro(x, y, r, n, cores, atraso, rodar) {
    var fora = svg('g', { transform: 'translate(' + x + ' ' + y + ')' }, fogo);
    var g = svg('g', {}, fora);
    g.style.setProperty('--d', atraso + 's');
    for (var k = 0; k < n; k++) {
      var comp = r * (k % 2 ? 0.74 : 1), w = r * 0.075;
      var t = 'rotate(' + (k * 360 / n + rodar) + ')';
      svg('path', { d: 'M' + f1(r * 0.24) + ' 0Q' + f1(comp * 0.62) + ' ' + f1(-w * 1.5) + ' ' + f1(comp) + ' 0Q' + f1(comp * 0.62) + ' ' + f1(w * 1.1) + ' ' + f1(r * 0.24) + ' 0Z', fill: cores[k % cores.length], transform: t }, g);
      if (!(k % 2)) svg('circle', { cx: f1(comp + r * 0.1), cy: 0, r: f1(r * 0.035), fill: cores[(k + 1) % cores.length], transform: t }, g);
    }
  }
  function fogoFinal() {
    estouro(0, 0, 230, 22, ['#ffd23f', '#ff7a3d', '#ffa3b8', '#ff7a3d'], 0, 4);
    estouro(0, 0, 118, 16, ['#fff3df', '#8fd6ea'], 0.08, 15);
    estouro(-205, -95, 82, 14, ['#8fd6ea', '#fff3df'], 0.25, 0);
    estouro(200, 45, 96, 16, ['#ffa3b8', '#fff3df'], 0.38, 8);
    estouro(-175, 170, 62, 12, ['#ff7a3d', '#ffd23f'], 0.5, 12);
  }

  /* ---------- geometria do rastilho ---------- */
  function topo(node) { return node.getBoundingClientRect().top + window.scrollY; }

  function indice(y) {
    var a = 0, b = tabela.length - 1;
    while (b - a > 1) {
      var m = (a + b) >> 1;
      if (tabela[m].y > y) b = m; else a = m;
    }
    return a;
  }
  function xEm(y) {
    var i = indice(y), p = tabela[i], q = tabela[i + 1] || p;
    var t = q.y > p.y ? limitar((y - p.y) / (q.y - p.y), 0, 1) : 0;
    return p.x + (q.x - p.x) * t;
  }

  function bez(a, b, c, d, t) {
    var u = 1 - t;
    return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
  }

  function construir(pontos) {
    var d = 'M' + f1(pontos[0].x) + ' ' + f1(pontos[0].y);
    tabela = [{ x: pontos[0].x, y: pontos[0].y }];
    for (var i = 1; i < pontos.length; i++) {
      var p = pontos[i - 1], q = pontos[i], h = q.y - p.y;
      var c1y = p.y + h * 0.5, c2y = q.y - h * 0.5;
      // a partir do fósforo, o fio sai já inclinado
      var c1x = p.x, c2x = q.x;
      d += 'C' + f1(c1x) + ' ' + f1(c1y) + ' ' + f1(c2x) + ' ' + f1(c2y) + ' ' + f1(q.x) + ' ' + f1(q.y);
      var n = Math.max(12, Math.ceil((h + Math.abs(q.x - p.x)) / 5));
      for (var j = 1; j <= n; j++) {
        var t = j / n;
        tabela.push({ x: bez(p.x, c1x, c2x, q.x, t), y: bez(p.y, c1y, c2y, q.y, t) });
      }
    }
    return d;
  }

  // pequenos riscos ao longo do fio (torção e cinza)
  function riscos(passo, fazer) {
    var resto = 0, d = '';
    for (var i = 1; i < tabela.length; i++) {
      var p = tabela[i - 1], q = tabela[i], dx = q.x - p.x, dy = q.y - p.y;
      var L = Math.sqrt(dx * dx + dy * dy);
      if (!L) continue;
      while (resto < L) {
        var t = resto / L;
        d += fazer(p.x + dx * t, p.y + dy * t, dx / L, dy / L);
        resto += passo;
      }
      resto -= L;
    }
    return d;
  }

  function tracar(pai, d, cor, w, extra) {
    var a = { d: d, stroke: cor, 'stroke-width': w };
    for (var k in extra) a[k] = extra[k];
    return svg('path', a, pai);
  }

  function desenharFio(d) {
    svgCru.textContent = '';
    svgQueimado.textContent = '';
    tracar(svgCru, d, '#1c1214', 10, { transform: 'translate(5 6)', opacity: 0.35 });
    tracar(svgCru, d, '#1c1214', 12);
    tracar(svgCru, d, '#fff3df', 9);
    tracar(svgCru, riscos(8, function (x, y, tx, ty) {
      // risco oblíquo: tangente + normal
      var ux = (tx - ty) * 0.707, uy = (ty + tx) * 0.707;
      return 'M' + f1(x - ux * 4.6) + ' ' + f1(y - uy * 4.6) + 'L' + f1(x + ux * 4.6) + ' ' + f1(y + uy * 4.6);
    }), '#b4743f', 2.6, { 'stroke-linecap': 'butt' });

    semente = 11;
    tracar(svgQueimado, d, '#1c1214', 5.5);
    tracar(svgQueimado, d, '#4a3a38', 2.5, { 'stroke-dasharray': '9 5 3 8 14 4' });
    tracar(svgQueimado, riscos(11, function (x, y, tx, ty) {
      var o = (acaso() - 0.5) * 11, l = 1 + acaso() * 3;
      return 'M' + f1(x - ty * o) + ' ' + f1(y + tx * o) + 'l' + f1((acaso() - 0.5) * l * 2) + ' ' + f1((acaso() - 0.3) * l);
    }), '#cdbfae', 2.2, { opacity: 0.7 });
  }

  function desenharRamal(e) {
    var r = e.ramal;
    var d = 'M' + f1(r.x0) + ' ' + f1(r.y0) + 'Q' + f1(r.cx) + ' ' + f1(r.cy) + ' ' + f1(r.x1) + ' ' + f1(r.y1);
    var g = svg('g', {}, svgRamais);
    tracar(g, d, '#1c1214', 7);
    tracar(g, d, '#fff3df', 4.5);
    tracar(g, d, '#b4743f', 4.5, { 'stroke-dasharray': '1.6 6', 'stroke-linecap': 'butt' });
    r.ardido = tracar(g, d, '#2a1b1b', 6, { pathLength: 100, 'stroke-dasharray': '100 100', 'stroke-dashoffset': e.estado === 2 ? 0 : 100 });
    svg('circle', { cx: f1(r.x0), cy: f1(r.y0), r: 6, fill: '#1c1214', stroke: '#fff3df', 'stroke-width': 2 }, g);
  }

  function medir() {
    largura = pagina.clientWidth;
    altura = window.innerHeight;
    docH = pagina.offsetHeight;
    maxScroll = Math.max(1, html.scrollHeight - altura);

    var ponta = $('ponta').getBoundingClientRect();
    var ix = ponta.left + ponta.width / 2, iy = ponta.top + window.scrollY + ponta.height / 2;
    inicioY = iy;
    var telemovel = largura <= 760;
    var anoDir = telemovel ? 0 : largura * 0.29;

    var pontos = [{ x: ix, y: iy }];
    eventos.forEach(function (e, i) {
      var r = e.li.getBoundingClientRect();
      var cima = r.top + window.scrollY;
      var direita = r.left + r.width / 2 > (largura + anoDir) / 2 || telemovel || largura < 1100;
      e.ay = cima + Math.min(r.height * 0.45, 190);
      if (telemovel) {
        e.ax = i % 2 ? Math.max(30, r.left - 92) : r.left - 30;
      } else if (largura < 1100) {
        var folga = r.left - anoDir;
        e.ax = anoDir + folga * (i % 2 ? 0.2 : 0.75);
      } else {
        var alcance = limitar(largura * 0.25, 240, 330);
        e.ax = direita ? Math.max(anoDir + 40, r.left - alcance) : Math.min(largura - 60, r.right + alcance);
      }
      var x1 = direita ? r.left + 16 : r.right - 16;
      var y1 = e.ay + 26;
      e.ramal = { x0: e.ax, y0: e.ay, cx: (e.ax + x1) / 2, cy: e.ay - 30, x1: x1, y1: y1 };
      e.fundo = r.bottom + window.scrollY;
      pontos.push({ x: e.ax, y: e.ay });
    });

    var hy = topo(hoje);
    fimY = hy + hoje.offsetHeight * 0.6;
    var hx = telemovel ? largura * 0.56 : (largura + anoDir) / 2;
    fogo.style.left = hx + 'px';
    fogo.style.top = (fimY - hy) + 'px';
    hojeTexto.style.left = hx + 'px';
    pontos.push({ x: telemovel ? largura * 0.12 : hx - 220, y: hy + hoje.offsetHeight * 0.15 });
    pontos.push({ x: hx, y: fimY });
    pontos.push({ x: hx + (telemovel ? -50 : 120), y: docH + 70 });

    var d = construir(pontos);
    [svgCru, svgQueimado, svgRamais].forEach(function (s) {
      s.setAttribute('width', largura);
      s.setAttribute('height', docH);
    });
    $('ceu-fio').style.height = docH + 'px';
    $('ceu-faiscas').style.height = docH + 'px';
    ramais.style.height = docH + 'px';
    desenharFio(d);
    svgRamais.textContent = '';
    eventos.forEach(desenharRamal);

    var agora = new Date();
    var anoHoje = agora.getFullYear() + agora.getMonth() / 12;
    if (eventos.length) {
      anoHoje = Math.max(anoHoje, eventos[eventos.length - 1].d.valor);
      marcosAno = [[inicioY, eventos[0].d.valor]];
      // o ano fica parado desde que o cartão abre até a cabeça passar o fundo dele
      // (ou quase chegar ao seguinte, se isso vier primeiro); só depois avança
      eventos.forEach(function (e, i) {
        var seguinte = i + 1 < eventos.length ? eventos[i + 1].ay : fimY;
        marcosAno.push([e.ay - 3, e.d.valor]);
        marcosAno.push([Math.min(e.fundo, e.ay + (seguinte - e.ay) * 0.8), e.d.valor]);
      });
      marcosAno.push([fimY, anoHoje]);
    } else marcosAno = [[inicioY, anoHoje], [fimY, anoHoje]];

    ajustarTela();
    cabeca = cabeca === null ? alvo() : limitar(cabeca, inicioY, fimY);
    if (calmo) {
      queimado.style.height = '0px';
      cru.style.top = '0px';
      cru.style.height = docH + 'px';
      cruDentro.style.top = '0px';
    }
    atualizar();
  }

  // y onde a cabeça deve estar para a posição de scroll atual
  function alvo() {
    var s = limitar(window.scrollY, 0, maxScroll);
    var base = s + altura * 0.55;
    var a = inicioY - altura * 0.55;             // correção no início
    var b = fimY - (maxScroll + altura * 0.55);  // correção no fim
    var la = Math.min(maxScroll / 2, Math.max(altura * 0.7, Math.abs(a) * 1.6));
    var lb = Math.min(maxScroll / 2, Math.max(altura * 0.7, Math.abs(b) * 1.6));
    var y = base + a * Math.max(0, 1 - s / la) + b * Math.max(0, 1 - (maxScroll - s) / lb);
    return limitar(y, inicioY, fimY);
  }

  /* ---------- ano e cor do chão ---------- */
  var colunas = [], anoMostrado = 0;
  function criarAno() {
    for (var i = 0; i < 4; i++) {
      var col = el('span', 'col'), fita = el('span', 'fita');
      for (var n = 0; n < 10; n++) fita.appendChild(el('b', '', String(n)));
      col.appendChild(fita);
      anoEl.appendChild(col);
      colunas.push(fita);
    }
  }
  function mostrarAno(y) {
    var i = 0;
    while (i < marcosAno.length - 2 && marcosAno[i + 1][0] < y) i++;
    var p = marcosAno[i], q = marcosAno[i + 1];
    var t = limitar((y - p[0]) / Math.max(1, q[0] - p[0]), 0, 1);
    var ano = Math.floor(p[1] + (q[1] - p[1]) * t);
    if (ano === anoMostrado) return;
    anoMostrado = ano;
    var s = ('000' + ano).slice(-4);
    for (var k = 0; k < 4; k++) colunas[k].style.transform = 'translateY(' + (-s.charAt(k)) + 'em)';
    var dec = Math.floor(ano / 10) - Math.floor((marcosAno[0][1]) / 10);
    chao.style.backgroundColor = CHAOS[((dec % CHAOS.length) + CHAOS.length) % CHAOS.length];
  }

  /* ---------- estado consoante a cabeça ---------- */
  function atualizar() {
    var y = calmo ? alvo() : cabeca;
    if (!calmo) {
      var h = Math.max(0, Math.round(y));
      queimado.style.height = h + 'px';
      cru.style.top = h + 'px';
      cru.style.height = Math.max(0, docH - h) + 'px';
      cruDentro.style.top = -h + 'px';
    }
    mostrarAno(y);
    var capaFora = window.scrollY > altura * (largura <= 760 ? 0.62 : 0.55);
    anoEl.classList.toggle('visivel', capaFora && eventos.length > 0);
    if (calmo) return;

    var agora = performance.now();
    eventos.forEach(function (e) {
      if (e.estado === 0 && y >= e.ay - 2) {
        e.estado = 1;
        e.t0 = agora;
      } else if (e.estado && y < e.ay - 14) {
        e.estado = 0;
        e.li.classList.remove('aceso');
        e.ramal.ardido.setAttribute('stroke-dashoffset', 100);
      }
    });
    if (y >= fimY - 30) {
      if (!hoje.classList.contains('rebentou')) {
        hoje.classList.add('rebentou');
        explodir(xEm(fimY), fimY, 60, 2);
      }
    } else if (y < fimY - 90) hoje.classList.remove('rebentou');
  }

  /* ---------- faíscas ---------- */
  var MAX = 220, parts = [], lado = 460, dpr = 1;
  var CORES = ['#ffffff', '#ffffff', '#fff6c2', '#fff6c2', '#ffe27a', '#ffa347'];
  var brilho = document.createElement('canvas');
  (function () {
    brilho.width = brilho.height = 96;
    var g = brilho.getContext('2d');
    var r = g.createRadialGradient(48, 48, 0, 48, 48, 48);
    r.addColorStop(0, 'rgba(255,255,255,1)');
    r.addColorStop(0.18, 'rgba(255,240,180,.8)');
    r.addColorStop(0.45, 'rgba(255,160,60,.25)');
    r.addColorStop(1, 'rgba(255,120,40,0)');
    g.fillStyle = r;
    g.fillRect(0, 0, 96, 96);
  })();

  function ajustarTela() {
    var novo = largura <= 760 ? 340 : 540;
    var r = Math.min(window.devicePixelRatio || 1, 2);
    if (novo === lado && r === dpr && tela.width) return;
    lado = novo; dpr = r;
    tela.width = tela.height = lado * dpr;
    tela.style.width = tela.style.height = lado + 'px';
  }

  function juntar(p) {
    if (parts.length >= MAX) parts.shift();
    parts.push(p);
  }
  function faisca(x, y, forca) {
    var a = Math.random() * Math.PI * 2;
    var v = (150 + Math.random() * Math.random() * 500) * forca;
    var vida = 0.08 + Math.random() * 0.25 * forca;
    juntar({ t: 0, x: x + Math.cos(a) * 3, y: y + Math.sin(a) * 3, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      vida: vida, id: 0, cor: CORES[(Math.random() * CORES.length) | 0],
      w: 0.9 + Math.random() * 1.3, garfo: Math.random() < 0.2 ? Math.random() * 6 : -1 });
  }
  function brasa(x, y, forca) {
    var a = -Math.PI / 2 + (Math.random() - 0.5) * 3.4;
    var v = (40 + Math.random() * 120) * forca;
    juntar({ t: 1, x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, vida: 0.5 + Math.random() * 0.8, id: 0,
      cor: Math.random() < 0.6 ? '#ffa347' : '#ffe27a', w: 1.2 + Math.random() * 1.2 });
  }
  function fumo(x, y) {
    juntar({ t: 2, x: x + (Math.random() - 0.5) * 8, y: y - 6, vx: (Math.random() - 0.5) * 14, vy: -18 - Math.random() * 20,
      vida: 1 + Math.random() * 0.8, id: 0, w: 4 + Math.random() * 4 });
  }
  function explodir(x, y, n, forca) {
    if (calmo) return;
    for (var i = 0; i < n; i++) faisca(x, y, forca);
    for (var j = 0; j < n / 6; j++) brasa(x, y, forca);
  }

  function pontoRamal(r, t) {
    var u = 1 - t;
    return { x: u * u * r.x0 + 2 * u * t * r.cx + t * t * r.x1, y: u * u * r.y0 + 2 * u * t * r.cy + t * t * r.y1 };
  }

  var resto = 0, restoFumo = 0;
  function pintar(dt, forca, agora) {
    var hx = xEm(cabeca), hy = cabeca;
    var ox = hx - lado / 2, oy = hy - lado / 2;
    tela.style.transform = 'translate3d(' + f1(ox) + 'px,' + f1(oy) + 'px,0)';

    resto += dt * (340 + 380 * (forca - 1));
    while (resto >= 1) {
      resto--;
      faisca(hx, hy, forca);
      if (Math.random() < 0.05) brasa(hx, hy, forca);
    }
    restoFumo += dt * 6;
    if (restoFumo >= 1) { restoFumo = 0; fumo(hx, hy); }

    // rastilhos laterais a arder
    var cabecas = [];
    eventos.forEach(function (e) {
      if (e.estado !== 1) return;
      var t = limitar((agora - e.t0) / 250, 0, 1);
      e.ramal.ardido.setAttribute('stroke-dashoffset', 100 - t * 100);
      var p = pontoRamal(e.ramal, t);
      cabecas.push(p);
      for (var k = 0; k < 4; k++) faisca(p.x, p.y, 0.7);
      if (t >= 1) {
        e.estado = 2;
        e.li.classList.add('aceso');
        explodir(p.x, p.y, 34, 1.35);
      }
    });

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, lado, lado);
    ctx.lineCap = 'round';

    for (var i = parts.length - 1; i >= 0; i--) {
      var p = parts[i];
      p.id += dt;
      if (p.id >= p.vida) { parts.splice(i, 1); continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.t === 1) { p.vy += 320 * dt; p.vx *= 1 - dt; }
      else if (p.t === 0) { p.vx *= 1 - 2.2 * dt; p.vy *= 1 - 2.2 * dt; }
    }

    // fumo, por baixo
    ctx.fillStyle = '#d9cfc6';
    parts.forEach(function (p) {
      if (p.t !== 2) return;
      var k = p.id / p.vida;
      ctx.globalAlpha = 0.11 * (1 - k);
      ctx.beginPath();
      ctx.arc(p.x - ox, p.y - oy, p.w * (1 + k * 2.2), 0, 7);
      ctx.fill();
    });

    // troço em brasa atrás da cabeça
    var y0 = Math.max(inicioY, hy - 60);
    if (hy - y0 > 1) {
      var n = 14, ax = xEm(y0), ay = y0;
      for (var s = 1; s <= n; s++) {
        var by = y0 + (hy - y0) * s / n, bx = xEm(by), q = s / n;
        ctx.globalAlpha = q * (0.75 + Math.random() * 0.25);
        ctx.strokeStyle = q > 0.75 ? '#ffd23f' : q > 0.4 ? '#ff7a3d' : '#d9421f';
        ctx.lineWidth = 3 + q * 4;
        ctx.beginPath();
        ctx.moveTo(ax - ox, ay - oy);
        ctx.lineTo(bx - ox, by - oy);
        ctx.stroke();
        ax = bx; ay = by;
      }
    }

    ctx.globalCompositeOperation = 'lighter';
    parts.forEach(function (p) {
      if (p.t === 2) return;
      var k = 1 - p.id / p.vida, x = p.x - ox, y = p.y - oy;
      var cauda = p.t === 0 ? 0.07 : 0.03;
      // desvanece antes da borda da tela, para não haver cortes retos
      var borda = (Math.min(x, y, lado - x, lado - y) - 14) / 40;
      ctx.globalAlpha = limitar(Math.min(k * 1.6, borda), 0, 1);
      ctx.strokeStyle = p.cor;
      ctx.lineWidth = p.w;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - p.vx * cauda, y - p.vy * cauda);
      if (p.garfo >= 0 && k < 0.55) {   // estrelinha na ponta
        for (var j = 0; j < 4; j++) {
          var a = p.garfo + j * 1.65, c = 5 + (j % 2) * 5;
          ctx.moveTo(x, y);
          ctx.lineTo(x + Math.cos(a) * c, y + Math.sin(a) * c);
        }
      }
      ctx.stroke();
    });

    ctx.globalAlpha = 0.9;
    var g = 68 + Math.random() * 18 + (forca - 1) * 20;
    ctx.drawImage(brilho, hx - ox - g / 2, hy - oy - g / 2, g, g);
    cabecas.forEach(function (c) { ctx.drawImage(brilho, c.x - ox - 18, c.y - oy - 18, 36, 36); });
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(hx - ox, hy - oy, 3.4 + Math.random() * 1.2, 0, 7);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
  }

  /* ---------- ciclo ---------- */
  var raf = 0, antes = 0, scrollAntes = window.scrollY, velocidade = 0;
  function ciclo(agora) {
    raf = requestAnimationFrame(ciclo);
    var dt = Math.min(0.05, (agora - (antes || agora - 16)) / 1000);
    antes = agora;
    var s = window.scrollY;
    var v = Math.abs(s - scrollAntes) / Math.max(dt, 0.008);
    scrollAntes = s;
    velocidade += (v - velocidade) * Math.min(1, dt * 8);
    var t = alvo();
    cabeca += (t - cabeca) * (1 - Math.exp(-dt / (Math.abs(t - cabeca) > 900 ? 0.07 : 0.16)));
    if (Math.abs(t - cabeca) < 0.4) cabeca = t;
    atualizar();
    pintar(dt, 1 + Math.min(1, velocidade / 1800), agora);
  }
  function ligar() {
    if (calmo || raf || document.hidden || !tabela.length) return;
    antes = 0;
    raf = requestAnimationFrame(ciclo);
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { cancelAnimationFrame(raf); raf = 0; }
    else ligar();
  });

  /* ---------- arranque ---------- */
  var pendente = 0;
  function remedir() {
    if (pendente) return;
    pendente = requestAnimationFrame(function () { pendente = 0; medir(); ligar(); });
  }

  function arrancar() {
    medir();
    ligar();
    window.addEventListener('resize', remedir);
    window.addEventListener('load', remedir);
    if (window.ResizeObserver) new ResizeObserver(remedir).observe(pagina);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(remedir);
    if (calmo) window.addEventListener('scroll', atualizar, { passive: true });
  }

  function falhar() {
    $('ceu-faiscas').hidden = true;
    var p = $('erro');
    p.textContent = 'Não foi possível carregar os acontecimentos. Verifica a ligação e volta a abrir a página.';
    p.hidden = false;
  }

  raiosCapa('raios-capa');
  raiosCapa('raios-porta');
  fogoFinal();
  criarAno();
  function ler(ficheiro) {
    return fetch(ficheiro, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    });
  }
  // aceita uma lista simples ou {"nota": "...", "eventos": [...]}
  function listaDe(dados) {
    var todos = Array.isArray(dados) ? dados : dados && dados.eventos;
    if (!Array.isArray(todos)) throw new Error('formato');
    return todos.filter(function (e) { return e && typeof e === 'object'; });
  }

  function abrirPagina(dados, listaEventos) {
    html.classList.remove('trancado');
    var porta = $('porta');
    if (porta) porta.remove();
    window.scrollTo(0, 0);
    if (dados && !Array.isArray(dados) && typeof dados.nota === 'string' && dados.nota) {
      $('nota').textContent = dados.nota;
      $('nota').hidden = false;
    }
    preparar(listaEventos);
  }

  /* ---------- sem ficheiro cifrado: ficheiros simples ---------- */
  function semCifra() {
    // o segundo ficheiro é opcional: se faltar ou não for válido, ignora-se
    var privados = ler('eventos-privados.json')
      .then(function (dados) {
        return listaDe(dados).map(function (e) { return Object.assign({}, e, { privado: true }); });
      })
      .catch(function () { return []; });

    Promise.all([ler('eventos.json'), privados])
      .then(function (res) { abrirPagina(res[0], listaDe(res[0]).concat(res[1])); })
      .catch(function () { abrirPagina(null, []); falhar(); })
      .then(arrancar);
  }

  /* ---------- porta ---------- */
  var SEM_CIFRA = {};
  function bytes(b64) {
    var s = atob(b64), u = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
    return u;
  }
  function decifrar(senha, cofre, i) {
    var blob = cofre.blobs[i];
    if (!blob) return Promise.resolve(null);       // nenhuma serviu
    var st = window.crypto.subtle;
    return st.importKey('raw', new TextEncoder().encode(senha), 'PBKDF2', false, ['deriveKey'])
      .then(function (base) {
        return st.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes(blob.salt), iterations: cofre.iter },
          base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
      })
      .then(function (chave) { return st.decrypt({ name: 'AES-GCM', iv: bytes(blob.iv) }, chave, bytes(blob.dados)); })
      .then(function (claro) { return JSON.parse(new TextDecoder().decode(claro)); },
        function () { return decifrar(senha, cofre, i + 1); });
  }

  function montarPorta() {
    var form = $('form-porta'), campo = $('senha'), botao = $('entrar'), ver = $('mostrar'), estado = $('porta-estado');
    var ocupado = false;
    function dizer(texto, mal) {
      estado.textContent = texto;
      estado.classList.toggle('mal', !!mal);
    }
    var cofre = ler('eventos.cifrado.json').catch(function (erro) {
      if (erro.message === 'HTTP 404') return SEM_CIFRA;
      return null;
    });
    var semSubtle = !(window.crypto && window.crypto.subtle);
    var SEM_SUBTLE = 'Este navegador não consegue abrir a página em segurança. Abre-a por uma ligação https num navegador atualizado.';

    cofre.then(function (c) {
      if (c === SEM_CIFRA) semCifra();
      else if (semSubtle) { dizer(SEM_SUBTLE, true); botao.disabled = campo.disabled = ver.disabled = true; }
    });

    ver.addEventListener('click', function () {
      var mostrar = campo.type === 'password';
      campo.type = mostrar ? 'text' : 'password';
      ver.textContent = mostrar ? 'esconder' : 'mostrar';
    });

    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      if (ocupado || semSubtle) return;
      var senha = campo.value.trim().toLowerCase().replace(/\s+/g, '-');
      if (!senha) { dizer('Escreve a palavra-passe.', true); return; }
      ocupado = true;
      botao.disabled = true;
      dizer('A abrir…');
      function parar(texto) {
        ocupado = false;
        botao.disabled = false;
        dizer(texto, true);
      }
      cofre.then(function (c) {
        if (c === SEM_CIFRA) return;
        if (!c) {
          parar('Não foi possível carregar a página. Verifica a ligação e volta a abri-la.');
          return;
        }
        return decifrar(senha, c, 0).then(function (dados) {
          if (!dados) { parar('Palavra-passe errada'); campo.select(); return; }
          campo.value = '';
          abrirPagina(dados, listaDe(dados));
          arrancar();
        });
      }).catch(function () { parar('Algo correu mal ao abrir. Volta a carregar a página.'); });
    });
  }

  montarPorta();
})();
