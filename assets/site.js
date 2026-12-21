/* CuillaUI 站点交互脚本 · 移植自 ViNote 的交互模式
   ① 浅色/深色/跟随系统三态主题（localStorage 记忆，与 ViNote 同键名机制）
   ② ⌘K / Ctrl+K 命令面板搜索与跳转
   ③ 当前页导航高亮（桌面侧栏 + 移动底栏） */
(function () {
  'use strict';

  /* ---------- ① 主题三态 ---------- */
  var THEME_KEY = 'cuilla.theme'; // 与 ViNote 的 vinote.theme 同机制，换前缀避免与其它站点冲突
  var mq = window.matchMedia('(prefers-color-scheme: dark)');

  function readChoice() {
    try {
      var v = localStorage.getItem(THEME_KEY);
      return v === 'light' || v === 'dark' ? v : 'system';
    } catch (e) { return 'system'; }
  }
  function applyTheme(choice) {
    var dark = choice === 'dark' || (choice === 'system' && mq.matches);
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#0e1014' : '#f4f5f7');
    // 同步所有主题切换按钮的选中态
    var btns = document.querySelectorAll('[data-theme-choice]');
    for (var i = 0; i < btns.length; i++) {
      var on = btns[i].getAttribute('data-theme-choice') === choice;
      btns[i].classList.toggle('active', on);
      btns[i].setAttribute('aria-checked', on ? 'true' : 'false');
    }
  }
  function chooseTheme(next) {
    try {
      if (next === 'system') localStorage.removeItem(THEME_KEY);
      else localStorage.setItem(THEME_KEY, next);
    } catch (e) { /* 隐私模式忽略 */ }
    applyTheme(next);
  }
  function cycleTheme() {
    var order = ['light', 'dark', 'system'];
    var cur = readChoice();
    chooseTheme(order[(order.indexOf(cur) + 1) % order.length]);
  }
  // 页面加载即应用，避免闪白
  applyTheme(readChoice());
  if (mq.addEventListener) mq.addEventListener('change', function () { if (readChoice() === 'system') applyTheme('system'); });

  /* ---------- ② 命令面板 ---------- */
  var COMMANDS = [
    { title: '首页', hint: '回到工作台', href: 'index.html', icon: 'home', hue: 'hue-home' },
    { title: '项目列表', hint: '我的开源项目', href: 'projects.html', icon: 'grid', hue: 'hue-project' },
    { title: '关于我', hint: '个人介绍', href: 'about.html', icon: 'user', hue: 'hue-about' },
    { title: '我的项目库', hint: 'GitHub Repositories', href: 'https://github.com/CuillaUI?tab=repositories', icon: 'github', hue: 'hue-home', ext: true },
    { title: '我的收藏库', hint: 'GitHub Stars', href: 'https://github.com/CuillaUI?tab=stars', icon: 'star', hue: 'hue-project', ext: true },
    { title: 'Pages 后台', hint: '站点托管设置', href: 'https://github.com/CuillaUI/CuillaUI.github.io/settings/pages', icon: 'settings', hue: 'hue-pages', ext: true }
  ];
  var ICONS = {
    home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    github: '<path d="M12 2a10 10 0 0 0-3 19.5c.5.1.7-.2.7-.5v-2c-2.8.6-3.4-1.2-3.4-1.2-.4-1.2-1.1-1.5-1.1-1.5-.9-.6.1-.6.1-.6 1 .1 1.6 1 1.6 1 .9 1.6 2.4 1.1 3 .9.1-.7.4-1.1.7-1.4-2.2-.3-4.6-1.1-4.6-5a4 4 0 0 1 1-2.8 3.7 3.7 0 0 1 .1-2.7s.8-.3 2.7 1a9.3 9.3 0 0 1 5 0c1.9-1.3 2.7-1 2.7-1a3.7 3.7 0 0 1 .1 2.7 4 4 0 0 1 1 2.8c0 3.9-2.4 4.7-4.6 5 .4.3.7.9.7 1.9v2.8c0 .3.2.6.7.5A10 10 0 0 0 12 2z"/>',
    star: '<path d="m12 2 3 6.3 6.9 1-5 4.8 1.2 6.9L12 17.8 5.9 21l1.2-6.9-5-4.8 6.9-1z"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>'
  };
  function svg(name) {
    return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + (ICONS[name] || ICONS.home) + '</svg>';
  }
  function buildPalette() {
    if (document.getElementById('cmd-backdrop')) return;
    var bd = document.createElement('div');
    bd.id = 'cmd-backdrop'; bd.className = 'cmd-backdrop';
    bd.innerHTML = '<div class="cmd"><input id="cmd-input" type="text" placeholder="搜索或跳转…" autocomplete="off" /><div class="cmd-list" id="cmd-list"></div></div>';
    document.body.appendChild(bd);
    var input = bd.querySelector('#cmd-input');
    var list = bd.querySelector('#cmd-list');
    var focusIdx = 0;
    function render(q) {
      q = (q || '').toLowerCase();
      var items = COMMANDS.filter(function (c) { return !q || c.title.toLowerCase().indexOf(q) >= 0 || c.hint.toLowerCase().indexOf(q) >= 0; });
      list.innerHTML = items.map(function (c, i) {
        return '<a class="cmd-item ' + c.hue + (i === focusIdx ? ' focus' : '') + '" data-href="' + c.href + '" data-ext="' + (c.ext ? '1' : '0') + '" ' + (c.ext ? 'target="_blank" rel="noopener"' : '') + '>' +
          '<span class="ico">' + svg(c.icon) + '</span><span><b>' + c.title + '</b> <span style="color:var(--ink-3);font-size:12px;margin-left:6px">' + c.hint + '</span></span></a>';
      }).join('') || '<div style="padding:18px;color:var(--ink-3);font-size:13px">没有匹配项</div>';
      var links = list.querySelectorAll('.cmd-item');
      for (var i = 0; i < links.length; i++) {
        links[i].addEventListener('mouseenter', function () { focusIdx = Array.prototype.indexOf.call(links, this); });
      }
    }
    function open() { bd.classList.add('open'); input.value = ''; focusIdx = 0; render(''); input.focus(); }
    function close() { bd.classList.remove('open'); }
    input.addEventListener('input', function () { focusIdx = 0; render(input.value); });
    input.addEventListener('keydown', function (e) {
      var items = list.querySelectorAll('.cmd-item');
      if (e.key === 'ArrowDown') { e.preventDefault(); if (items.length) { focusIdx = (focusIdx + 1) % items.length; render(input.value); } }
      else if (e.key === 'ArrowUp') { e.preventDefault(); if (items.length) { focusIdx = (focusIdx - 1 + items.length) % items.length; render(input.value); } }
      else if (e.key === 'Enter') { e.preventDefault(); if (items[focusIdx]) items[focusIdx].click(); }
      else if (e.key === 'Escape') { close(); }
    });
    bd.addEventListener('click', function (e) {
      if (e.target === bd) { close(); return; }
      var item = e.target.closest('.cmd-item');
      if (item) { window.location.href = item.getAttribute('data-href'); }
    });
    document.addEventListener('keydown', function (e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); bd.classList.contains('open') ? close() : open(); }
      else if (e.key === 'Escape' && bd.classList.contains('open')) close();
    });
    window.cuillaPalette = { open: open, close: close };
  }

  /* ---------- ③ 导航高亮 + 主题按钮/面板入口绑定 ---------- */
  function markActiveNav() {
    var page = (document.body.getAttribute('data-page') || '').toLowerCase();
    var items = document.querySelectorAll('[data-nav]');
    for (var i = 0; i < items.length; i++) {
      if (items[i].getAttribute('data-nav') === page) items[i].classList.add('active');
    }
  }
  function bindThemeButtons() {
    var btns = document.querySelectorAll('[data-theme-choice]');
    for (var i = 0; i < btns.length; i++) btns[i].addEventListener('click', function () { chooseTheme(this.getAttribute('data-theme-choice')); });
    var cyc = document.querySelectorAll('[data-theme-cycle]');
    for (var j = 0; j < cyc.length; j++) cyc[j].addEventListener('click', cycleTheme);
  }
  function bindPaletteButtons() {
    var btns = document.querySelectorAll('[data-palette-open]');
    for (var i = 0; i < btns.length; i++) btns[i].addEventListener('click', function () { if (window.cuillaPalette) window.cuillaPalette.open(); });
  }
  function init() { buildPalette(); markActiveNav(); bindThemeButtons(); bindPaletteButtons(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
