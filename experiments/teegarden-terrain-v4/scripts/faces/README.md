# 대원 얼굴 모델 만들기 (Microsoft Rocketbox → .glb)

`src/assets/face/crew/*.glb` 는 이 폴더의 두 스크립트로 만들었어요 (2026-12-05).

1. GitHub `microsoft/Microsoft-Rocketbox` 의 `Assets/Avatars/Adults/<이름>/` 에서 받기 (로그인 필요 없음, MIT)
   - `Export/<이름>_facial.fbx` (ARKit 표정이 들어 있는 판)
   - `Textures/*_head_color.tga`, `*_body_color.tga`, `*_opacity_color.tga`(머리카락·속눈썹, 없는 아바타도 있음)
   - 받은 파일은 빈 폴더에 따로 둔다.
2. 텍스처 줄이기 (Pillow 필요): `python -I tex.py <받은 폴더> <작업 폴더>` → head.jpg 1024, body.jpg 512, opacity.png 512
3. 변환: `node rb2glb.mjs <이 실험 폴더> <fbx> <작업 폴더> src/assets/face/crew/<이름> <이름>`
   - 눈 아래 3.6 E(두 눈 사이 거리) 위쪽의 머리·목·머리카락만 남긴다.
   - 표정은 `AK_xx_` 이름(ARKit 52개)과 콧구멍 벌림(`HB_14`)만 남기고 ARKit 이름(browDownLeft …)으로 바꾼다. 나머지(시각 음소·FACS·Vive)는 버린다.
   - 원점 = 두 눈 가운데, 코끝 z = 0, 단위 m. 정면 +Z, 위 +Y.
   - 같은 이름의 `.landmarks.json`(눈 = 눈 감기 표정, 입꼬리 = 미소 표정, 턱 = 입 벌림 표정에서 계산)과 `.credit.json` 을 같이 만든다.
4. 새 얼굴은 `src/crewFaces.js` 의 ORDER 에 넣고, 저장소 `ASSETS.md` 에 한 줄 적는다. `face-lab.html` 에서 표정을 확인한다.
