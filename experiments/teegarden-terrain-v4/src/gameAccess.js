// 휴대폰·태블릿은 데스크톱 모드나 외장 마우스 사용 중에도 터치 신호가 남는다.
export function canPlay(device = navigator, matches = q => matchMedia(q).matches) {
  const hints = device.userAgentData;
  const identity = [device.userAgent, device.platform, hints?.platform].join(' ');
  if (/Android|iPhone|iPad|iPod|iOS|Mobile|Tablet|Windows Phone|IEMobile|Opera Mini|SamsungBrowser|Silk|Kindle|KAKAOTALK|Instagram|FBAN|FBAV|NAVER|Line\//i.test(identity)) return false;
  if (hints?.mobile || device.maxTouchPoints > 0 || matches('(any-pointer:coarse)')) return false;
  return matches('(pointer:fine)') && matches('(hover:hover)');
}
