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

  /*
   * これを過ぎても読み込みが終わらなければ案内を出す。
   * 注意: 相手サイトが到達不能な場合、Chrome は十数秒後に自前のエラーページを
   * frame 内に描画し、それも load イベントを発火させる。エラーページは不透明
   * オリジンなので「本当に読み込めた」のか「エラーページが出た」のかを
   * JavaScript から区別する手段がない。そのため、先にタイムアウトが成立したら
   * その後の load では案内を消さない（settled フラグ）。
   */
  var TIMEOUT_MS = 15000;

  var TEXT = {
    ja: {
      load:    'ページ内で読み込む',
      open:    '別タブで開く ↗',
      loading: '読み込み中…（相手サイトの応答を待っています）',
      error:   '読み込みに時間がかかっています。表示されない場合は別タブでご覧ください。',
      retry:   '再試行'
    },
    en: {
      load:    'Load in page',
      open:    'Open in a new tab ↗',
      loading: 'Loading… (waiting for the external site)',
      error:   'This is taking a while. If nothing appears, please open it in a new tab.',
      retry:   'Retry'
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

    actions.appendChild(openLink(src));
    card.appendChild(actions);
    box.appendChild(card);
  }

  function openLink(src) {
    var a = document.createElement('a');
    a.className = 'external-embed__open';
    a.href = src;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = t('open');
    return a;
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

    /* 案内は frame の上に置く。読み込めない場合、650px の空白の下に
       メッセージがあると気づけないため。 */
    box.appendChild(status);
    box.appendChild(frame);

    var settled = false;

    var timer = setTimeout(function () {
      settled = true;
      status.className = 'external-embed__status external-embed__status--error';
      status.textContent = '';

      var msg = document.createElement('span');
      msg.textContent = t('error') + ' ';
      status.appendChild(msg);
      status.appendChild(openLink(src));

      var retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'external-embed__load';
      retry.style.marginLeft = '10px';
      retry.textContent = t('retry');
      retry.addEventListener('click', function () { showFrame(box); });
      status.appendChild(retry);
    }, TIMEOUT_MS);

    frame.addEventListener('load', function () {
      /* タイムアウト後に届いた load は、エラーページの可能性があるので信用しない */
      if (settled) return;
      clearTimeout(timer);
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
