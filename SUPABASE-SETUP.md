# Supabase 방명록 연결 가이드

이 프로젝트의 방명록은 GitHub Pages에서 실행되는 브라우저가 Supabase Data API와 Realtime에 직접 연결합니다. 별도 웹 서버, Edge Function, 로그인 서비스는 필요하지 않습니다. 기존 놀이 화면과 `?page=...` 이동 구조를 유지했습니다.

## 준비된 기능

- 화면 우상단 `방명록` 버튼과 예제 메뉴의 방명록 항목
- `?page=guestbook` 페이지: 이름 30자, 내용 500자 입력
- Supabase 저장 성공 직후 퍼즐 조각 추가 및 끼워지는 애니메이션
- 전시장 사진 배경, 종이·나무 질감과 두께·그림자가 있는 퍼즐 조각, 조각을 눌러 전체 글 읽기
- 새 글이 빈자리에 끼워지며 기존 조각의 위치 유지. 한 벽에 32개씩 전시하고 벽 이동 버튼으로 추가 조각 열람
- 모바일은 전시장 안에서 좌우로 움직여 둘러보기. 상단 `나의 조각 남기기`로 작성 칸 이동
- 다른 방문자가 작성한 글도 Supabase Realtime으로 수신
- 최신순 24개 조회와 `이전 방명록 더 보기`
- 저장 응답과 실시간 알림의 중복 제거, 실패 시 입력 유지, 같은 내용 재시도 시 동일 ID 사용
- 연결/조회/저장 상태 안내, 모바일 레이아웃, 키보드 입력, 동작 줄이기 설정 지원

전시장 이미지와 소재는 `src/assets/guestbook/`에 포함되어 있고 Vite가 GitHub Pages 경로에 맞춰 처리합니다. 디자인 변경에 별도 SQL 실행이나 Supabase 설정 변경은 필요하지 않습니다. 기존 글은 그대로 불러옵니다. 정적 이미지는 공간과 재질에만 쓰며 방명록 내용은 실제 데이터로 표시합니다.

실제 Supabase 프로젝트에 접근할 인증 정보가 없어 원격 테이블 생성과 연결 정보 입력, 배포는 아직 수행하지 않았습니다. 아래 설정 후 사용할 수 있습니다. 연결 전에는 준비 중 안내를 표시하고 작성을 비활성화합니다. 예시 방명록을 실제 데이터처럼 표시하지 않습니다.

## 1. Supabase에 테이블과 권한 생성

1. Supabase Dashboard에서 **이미 생성한 프로젝트**를 엽니다.
2. 왼쪽 **SQL Editor**에서 새 쿼리를 만듭니다.
3. 저장소의 [`supabase/guestbook.sql`](./supabase/guestbook.sql) 전체를 복사해 붙여넣습니다.
4. **Run**을 눌러 실행합니다.
5. **Table Editor**에서 `public.guestbook_entries`가 생성되었는지 확인합니다.

| 열 | 자료형 | 용도 |
| --- | --- | --- |
| `id` | `uuid` | 글 식별 및 같은 요청 재시도 시 중복 방지 |
| `name` | `text` | 이름, 1~30자 |
| `message` | `text` | 내용, 1~500자 |
| `created_at` | `timestamptz` | DB가 기록하는 작성 시각 |

SQL에는 RLS 활성화, 공개 조회/작성 정책, 열별 작성 권한, 최신순 인덱스, Realtime publication 등록이 모두 포함됩니다. 일반 방문자는 글을 읽고 추가할 수 있으며 수정·삭제하거나 작성 시각을 지정할 권한은 없습니다. 공백만 있는 이름/내용과 길이 초과도 DB에서 차단합니다.

같은 SQL을 다시 실행해도 글을 지우지 않습니다. 다만 `guestbook_entries`라는 테이블을 이미 다른 구조로 만들어 놓았다면 자동으로 그 구조를 변경하지 않으므로 먼저 열 구성을 확인하세요. 다른 프로젝트 테이블은 변경하지 않습니다.

기존 프로젝트에서 Data API를 꺼두었다면 Data API 설정에서 활성화하고 `public` 스키마가 API에 노출되도록 설정하세요. `supabase_realtime` publication에 `guestbook_entries`를 추가하는 작업은 SQL이 처리하므로 별도의 Realtime 토글 설정은 보통 필요하지 않습니다.

## 2. 프로젝트 URL과 공개 키 확인

프로젝트의 **Connect** 화면 또는 **Settings → Data API**에서 **Project URL**을 확인합니다. 형식은 `https://프로젝트ID.supabase.co`입니다. DB 연결 문자열이나 Dashboard 주소를 사용하지 마세요.

**주소는 `.supabase.co`까지 입력합니다.** Data API의 REST 주소를 복사해 끝에 `/rest/v1/`이 붙어 있으면 그 부분을 지우세요. SDK가 서비스 경로를 추가하므로 그대로 사용하면 `/rest/v1/rest/v1/...` 또는 `/rest/v1/realtime/v1/...`로 요청하여 404/실시간 연결 실패가 발생합니다. 코드에도 이 REST 경로를 자동으로 제거하는 처리를 추가했습니다.

**Settings → API Keys**에서 **Publishable key**(`sb_publishable_...`)를 복사합니다. 구형 프로젝트의 `anon` JWT 키도 지원합니다. `sb_secret_...`, `service_role`, DB 비밀번호, 개인 access token은 웹사이트에 입력하지 마세요.

공개 키는 배포된 JavaScript에서 확인할 수 있는 값입니다. GitHub의 Secret으로 보관해도 프런트엔드 빌드에 주입하면 브라우저에 공개됩니다. 접근 제어는 1단계에서 적용한 DB 권한과 RLS로 처리합니다.

이 방명록에는 Supabase Auth 로그인이 필요하지 않습니다. **Anonymous Sign-Ins를 켤 필요도 없습니다.** 로그인하지 않은 Data API 요청에 적용되는 `anon` DB 역할을 사용합니다.

## 3. GitHub Pages 배포용 변수 입력

현재 저장소: `youngsun-onearth/hanbyeol`.

1. GitHub 저장소에서 **Settings → Secrets and variables → Actions**로 이동합니다.
2. **Variables** 탭을 선택합니다.
3. **New repository variable**을 눌러 다음 두 값을 각각 만듭니다.

| Name | Value |
| --- | --- |
| `VITE_SUPABASE_URL` | 2단계의 Project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | 2단계의 Publishable key |

값에 따옴표를 포함하지 마세요. 이 저장소의 워크플로는 `${{ vars.VITE_SUPABASE_URL }}`와 `${{ vars.VITE_SUPABASE_PUBLISHABLE_KEY }}`를 사용하도록 변경했습니다. **Secrets 탭에만 등록하면 이 설정으로는 값을 읽지 못합니다.**

기존 `.github/workflows/deploy-pages.yml`에서 빌드 시 두 변수를 주입합니다. URL 하위 경로용 `--base` 설정도 유지했으며, `?page=guestbook` 방식이라 GitHub Pages에 별도 리다이렉트/라우팅 서버가 필요하지 않습니다.

## 4. 변경 파일 반영 및 재배포

1. 이 작업의 변경 파일을 저장소에 커밋합니다. 기존 작업 파일도 함께 배포할 경우 `src/main.ts`에서 불러오는 페이지 파일이 모두 저장소에 있는지 확인하세요.
2. GitHub Pages가 배포하는 **기본 브랜치**로 push합니다.
3. GitHub **Actions → Deploy to GitHub Pages**에서 완료를 확인합니다. 이미 코드가 반영되어 있다면 **Run workflow**로 기본 브랜치를 선택해 재실행할 수 있습니다.
4. 저장소 **Settings → Pages**의 실제 사이트 주소를 엽니다.
5. 우상단 **방명록**을 클릭합니다. 주소는 기존 사이트 주소 뒤에 `?page=guestbook`이 붙는 형태입니다.

Vite 환경변수는 빌드할 때 포함됩니다. GitHub 변수만 수정한 경우에도 **워크플로를 다시 실행**해야 반영됩니다. GitHub Pages에서 소스 `.ts` 파일을 그대로 제공하는 방식이 아니라 기존 Actions가 만든 `dist`를 배포합니다.

## 5. 로컬에서 먼저 연결하려면 (선택)

프로젝트 루트에서 `.env.example`을 `.env.local`로 복사한 뒤 값을 바꿉니다.

```dotenv
VITE_SUPABASE_URL=https://실제프로젝트ID.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_실제공개키
```

```powershell
npm install
npm run dev
```

터미널에 표시되는 로컬 주소에 `?page=guestbook`을 붙여 접속합니다. `.env.local` 변경 후 개발 서버를 재시작하세요. 이 파일은 Git에서 제외되며 GitHub Pages 배포용 값은 3단계에 별도로 입력해야 합니다. 기존 개발 서버의 HTTPS 설정은 그대로 사용합니다.

## 6. 연결 후 직접 확인할 순서

1. 방명록에서 이름과 내용을 입력하고 **작성하기**를 누릅니다.
2. 같은 페이지에 퍼즐 조각이 하나 생기고 내용 입력란이 비워지는지 확인합니다. 조각을 누르면 전체 글을 읽을 수 있습니다.
3. Supabase Table Editor에 해당 행이 있는지 확인합니다.
4. 페이지를 새로고침해도 글이 남는지 확인합니다.
5. 브라우저 창을 두 개 열고 한쪽에서 글을 작성합니다. 다른 창에도 새로고침 없이 한 장이 추가되는지 확인합니다.
6. 모바일 화면에서 작성란과 퍼즐 조각을 확인합니다. 24개 이상이면 이전 방명록 버튼도 확인할 수 있습니다.

이 절차는 설정 완료 후 사용자가 확인할 항목입니다. 이번 작업에서 실제 DB나 브라우저로 실행한 검증 결과가 아닙니다. 요청하신 작업 지침에 따라 전체 빌드·브라우저·통합 QA는 `최종 QA 진행해줘` 요청 시 수행합니다. 대기 항목은 `VALIDATION_TODO.md`에 기록했습니다.

## 문제 해결

| 화면/증상 | 확인할 항목 |
| --- | --- |
| 404와 WebSocket 실패가 함께 발생하며 주소에 `/rest/v1/realtime/v1/`이 보임 | GitHub Actions Variables의 `VITE_SUPABASE_URL`에서 `/rest/v1/`을 제거하고 워크플로 재실행 |
| 연결을 준비 중이라는 안내, 작성 버튼 비활성 | GitHub Variables 두 값, 이름 철자, 변수 입력 후 재배포 여부 |
| 조회/저장 실패 | 프로젝트 정상 동작 여부, URL과 키가 같은 프로젝트인지, SQL 실행 여부, Data API/public 노출 여부 |
| 조회는 되지만 저장 실패 | INSERT 정책과 열별 권한이 SQL대로 적용되었는지 |
| 내 글은 보이지만 다른 창에 자동 표시되지 않음 | `supabase_realtime` publication에 테이블이 있는지, WebSocket 연결이 차단되지 않았는지 |
| 실시간 연결이 끊김 | SDK가 재연결을 시도하며 연결 성공 시 최신 목록을 다시 조회합니다. 새로고침 버튼으로도 조회할 수 있습니다. |
| 로컬에서만 연결됨 | `.env.local`은 배포에 포함되지 않습니다. GitHub Variables를 입력하고 재배포하세요. |

관리자가 글을 삭제하려면 Supabase Table Editor를 사용하면 됩니다. 방문자에게는 삭제 권한과 버튼을 제공하지 않습니다. 공개 방명록이므로 누구나 API로 글을 추가할 수 있습니다. 현재 구현에는 CAPTCHA, 사용자별 서버 측 작성 횟수 제한, 승인 대기 기능이 포함되어 있지 않습니다.

공식 참고 문서: [API 키](https://supabase.com/docs/guides/getting-started/api-keys), [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [Realtime Postgres Changes](https://supabase.com/docs/guides/realtime/postgres-changes).
