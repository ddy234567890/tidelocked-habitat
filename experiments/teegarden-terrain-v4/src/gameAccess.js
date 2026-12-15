// 휴대폰·태블릿은 데스크톱 모드나 외장 마우스 사용 중에도 터치 신호가 남는다.
export function canPlay(device = navigator, matches = q => matchMedia(q).matches) {
  const hints = device.userAgentData;
  const identity = [device.userAgent, device.platform, hints?.platform].join(' ');
  if (/Android|iPhone|iPad|iPod|iOS|Mobile|Tablet|Windows Phone|IEMobile|Opera Mini|SamsungBrowser|Silk|Kindle|KAKAOTALK|Instagram|FBAN|FBAV|NAVER|Line\//i.test(identity)) return false;
  if (hints?.mobile) return false;
  // 2026-12-16: 터치스크린이 달린 노트북(윈도우 · 크롬북)도 PC 다. 전에는 터치 신호만 있으면 막아서 이런 노트북에서 게임이 열리지 않았다
  const system = hints?.platform || device.platform || '', names = [device.userAgent, system].join(' ');
  if (/^Win/i.test(system) && /Windows NT/i.test(device.userAgent)) return true;
  const touch = device.maxTouchPoints > 0 || matches('(any-pointer:coarse)');
  if (!touch) return matches('(any-pointer:fine)') && matches('(any-hover:hover)');
  // 맥은 터치가 없으니 터치가 잡히는 '맥'은 아이패드다. 리눅스로 보이는 터치 기기는 데스크톱 모드 안드로이드일 수 있어 x86 컴퓨터만 받는다
  if (/Macintosh|Mac ?OS/i.test(names)) return false;
  const pc = /CrOS|Chrome OS/i.test(names) || (/x86_64|i686|amd64/i.test(device.platform ?? '') && !/arm|aarch/i.test(names));
  return pc && matches('(pointer:fine)') && matches('(hover:hover)');
}
