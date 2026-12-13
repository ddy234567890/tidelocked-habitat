# 인스타 자동 게시 서버 (Cloudflare Worker)

엔딩 화면에서 **"인스타 공동 계정에 내 결과 올리기"** 에 체크하고 **올리기**를 누르면,
게임이 결과 카드 이미지를 이 서버로 보내고, 서버가 공동 계정(@nowhere.left.to.go_7777)에 게시해요.

인스타 열쇠(토큰)는 **이 서버에만** 있어요. 게임 코드(GitHub에 공개됨)에는 열쇠가 없어요.

## 처음 한 번만 하는 설치

1. https://dash.cloudflare.com 에 가입해요 (무료, 카드 필요 없음).
2. 이 폴더에서 로그인해요. 브라우저가 열리면 **허용**을 눌러요.
   ```
   npx wrangler login
   ```
3. 이미지를 잠깐 보관할 저장소(KV)를 만들어요. 나온 `id` 를 `wrangler.toml` 의 `KV_ID_HERE` 자리에 넣어요.
   ```
   npx wrangler kv namespace create CARDS
   ```
4. 인스타 계정 번호와 열쇠를 넣어요. 명령을 치면 값을 물어보는데, **직접 붙여 넣어요** (화면에 안 보여요).
   ```
   npx wrangler secret put IG_USER_ID
   npx wrangler secret put IG_TOKEN
   ```
   - 열쇠는 Meta 개발자 앱 「Tidelocked Share」 → 이용 사례 → Instagram API → 「API setup with Unified login」에서 만들어요.
   - 계정 번호는 비즈니스 설정 → Instagram 계정에 나오는 숫자예요.
5. 올려요. 마지막에 나오는 주소(`https://tidelocked-insta.….workers.dev`)를 복사해요.
   ```
   npx wrangler deploy
   ```
6. 그 주소를 `public/insta/config.json` 의 `endpoint` 에 넣고 저장소에 올려요.
   ```json
   { "endpoint": "https://tidelocked-insta.….workers.dev", "account": "nowhere.left.to.go_7777" }
   ```
   `endpoint` 가 비어 있으면 엔딩 화면에 체크박스가 나오지 않아요.

## 운영

- 게시 글은 서버가 정해진 틀로 만들어요: `결말 N · 이름` / `「제목」` / `행성 이주 기록` / 안내 한 줄.
- 하루 최대 `DAILY_CAP`(기본 40)개까지만 올려요. 인스타가 계정당 하루 게시 수를 제한해요.
- 카드 이미지는 이틀 뒤 저절로 지워져요 (인스타에 올라간 게시물은 그대로).
- 이상한 게시물은 인스타 앱에서 직접 지워요.
- 받는 곳은 `wrangler.toml` 의 `ALLOWED_ORIGINS` 에 적힌 사이트뿐이에요. 게임 주소가 바뀌면 여기도 고쳐요.

## 한계

- 사이트 확인(Origin)은 브라우저 밖에서는 흉내 낼 수 있어요. 누군가 마음먹고 이상한 이미지를 보내면 막지 못해요. 하루 개수 제한으로 피해를 줄여요.
