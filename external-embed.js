/*
 * 外部サイトの埋め込みを「クリックで読み込む」方式にする。
 *
 * 作品ページを開いた時点では外部サイトへ一切リクエストしないため、
 * 相手サーバーが遅い／応答しない場合でも自分のページの表示は妨げられない。
 *
 * 使い方（HTML側）:
 *   <div class="external-embed"
 *        data-src="https://example.com/article"
 *        data-host="example.com"
 *        data-ja="〇〇による紹介記事"
 *        data-en="Feature article on 〇〇"></div>
 */
(function () {
  'use strict';

  var TEXT = {
    ja: {
      load:    'ページ内で読み込む',
      loading: '読み込み中…'
    },
    en: {
      load:    'Load in page',
      loading: 'Loading…'
    }
  };

  function lang() {
    var l;
    try { l = localStorage.getItem('lang'); } catch (e) { l = null; }
    return (l === 'en') ? 'en' : 'ja';
  }

  function t(key) { return TEXT[lang()][key]; }

  /* 相手サイトのDNS解決とTLSハンドシェイクを先に済ませておく（1回だけ） */
  function preconnect(box, src) {
    if (box.dataset.preconnected) return;
    box.dataset.preconnected = '1';
    try {
      var origin = new URL(src, location.href).origin;
      ['preconnect', 'dns-prefetch'].forEach(function (rel) {
        var link = document.createElement('link');
        link.rel = rel;
        link.href = origin;
        link.crossOrigin = '';
        document.head.appendChild(link);
      });
    } catch (e) { /* URLが不正なら何もしない */ }
  }

  function buildCard(box) {
    var src = box.dataset.src;
    var label = (lang() === 'en' ? box.dataset.en : box.dataset.ja) || '';

    box.textContent = '';

    var card = document.createElement('div');
    card.className = 'external-embed__card';

    if (label) {
      var p = document.createElement('p');
      p.className = 'external-embed__label';
      p.textContent = label;
      card.appendChild(p);
    }

    var host = document.createElement('p');
    host.className = 'external-embed__host';
    try { host.textContent = box.dataset.host || new URL(src, location.href).hostname; }
    catch (e) { host.textContent = box.dataset.host || ''; }
    card.appendChild(host);

    var actions = document.createElement('div');
    actions.className = 'external-embed__actions';

    var button = document.createElement('button');
    button.type = 'button';
    button.className = 'external-embed__load';
    button.textContent = t('load');
    button.addEventListener('click', function () { showFrame(box); });
    actions.appendChild(button);
    card.appendChild(actions);
    box.appendChild(card);
  }

  function showFrame(box) {
    var src = box.dataset.src;
    box.textContent = '';

    var frame = document.createElement('iframe');
    frame.className = 'external-embed__frame';
    frame.src = src;
    frame.title = box.dataset.host || 'external site';
    frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-popups allow-forms');
    frame.setAttribute('referrerpolicy', 'no-referrer');
    frame.setAttribute('loading', 'eager');

    var status = document.createElement('p');
    status.className = 'external-embed__status';
    status.textContent = t('loading');

    box.appendChild(status);
    box.appendChild(frame);

    frame.addEventListener('load', function () {
      status.remove();
    });
  }

  function init() {
    var boxes = document.querySelectorAll('.external-embed');
    Array.prototype.forEach.call(boxes, function (box) {
      if (!box.dataset.src) return;
      buildCard(box);
      /* ポインタが近づいた時点で接続だけ先に張っておく */
      box.addEventListener('pointerenter', function () { preconnect(box, box.dataset.src); });
    });

    /* 言語切替に追従（まだ読み込んでいないカードのみ文言を差し替える） */
    var toggles = document.querySelectorAll('.language-toggle span');
    Array.prototype.forEach.call(toggles, function (span) {
      span.addEventListener('click', function () {
        Array.prototype.forEach.call(
          document.querySelectorAll('.external-embed'),
          function (box) {
            if (box.dataset.src && box.querySelector('.external-embed__card')) buildCard(box);
          }
        );
      });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
