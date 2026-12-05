// 상담을 거는 휴대폰용 링크. 고객용 앱은 별도의 autoreels-help 주소를 사용한다.
(() => {
  const android = /Android/i.test(navigator.userAgent);
  const ios = /iPad|iPhone|iPod/i.test(navigator.userAgent)
    || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const installUrl = android ? 'https://github.com/rustdesk/rustdesk/releases/latest'
    : 'https://apps.apple.com/app/rustdesk-remote-desktop/id1581225015';

  const guide = document.querySelector('[data-support-mobile-guide]');
  if (guide && (android || ios)) {
    guide.querySelector('a').href = installUrl;
    guide.hidden = false;
  }

  window.arSupportConnectUrl = (peer, server) => {
    const params = new URLSearchParams({ key: server.key, 'request-approval': 'true' });
    const target = 'connection/new/' + peer + '@' + server.host + '?' + params;
    if (android) {
      return 'intent://' + target + '#Intent;scheme=rustdesk;package=com.carriez.flutter_hbb;S.browser_fallback_url='
        + encodeURIComponent(installUrl) + ';end';
    }
    return 'rustdesk://' + target;
  };
})();
