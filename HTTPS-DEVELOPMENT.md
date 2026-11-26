# 로컬 네트워크 HTTPS 개발

이 PC에서 `npm run dev`를 실행하세요. 개발 서버는 자동으로 실행해 두지 않았습니다.
Vite가 `host: 0.0.0.0`에서 HTTPS로 열리고 터미널에 Local/Network URL을 표시합니다.

- 이 PC: `https://localhost:5173/?page=mamma`
- 같은 Wi-Fi의 다른 PC: `https://172.30.1.29:5173/?page=mamma`
- 개발 포트는 5173으로 고정했습니다. 포트가 사용 중이면 Vite가 명확한 오류로 종료합니다.
  예전 HTTP 서버가 남아 있으면 해당 터미널에서 Ctrl+C로 종료한 후 다시 실행하세요.
  다른 포트를 명시하려면 `npm run dev -- --port 5174`로 실행하고 표시된 Network URL을 공유하세요.
- 기존 다른 페이지, 목욕탕 멀티플레이, 압축 플러그인 및 watch 설정은 유지했습니다.
  목욕탕 클라이언트는 HTTPS에서 자동으로 `wss://`를 사용합니다.
- PowerShell 실행 정책이 `npm.ps1`을 차단하면 `npm.cmd run dev`를 사용하세요.

## 인증서와 IP 변경

mkcert v1.4.4 공식 Windows 바이너리를 `%LOCALAPPDATA%/mkcert/mkcert.exe`에 설치했습니다.
`localhost`, `127.0.0.1`, `::1`, `172.30.1.29` 인증서를 생성했고 이 PC의 로컬 CA를 신뢰 등록했습니다.
인증서 만료일은 2029-02-12입니다.

서버 인증서 `.certs/dev-cert.pem`, 서버 비밀키 `.certs/dev-key.pem`,
다른 PC에 전달할 공개 루트 인증서 `.certs/rootCA.crt`는 모두 `public` 밖에 있습니다.
`.certs/`와 비밀키 확장자는 Git에서 제외하고 Vite의 파일 제공도 차단했습니다.
CA 비밀키 `rootCA-key.pem`은 mkcert의 사용자별 CA 디렉터리에만 둡니다.
비밀키는 다른 PC에 보내지 마세요.

Wi-Fi 변경 등으로 로컬 IP가 바뀌거나 인증서가 만료되면 다음을 실행하세요.

```sh
npm run https:setup
npm run dev
```

`https:setup`은 mkcert로 현재 사설 IPv4 주소들을 포함한 인증서를 다시 생성합니다.
`predev`는 페이지 import 경로와 인증서의 유효기간·현재 IP·키 일치를 검사합니다.
mkcert가 다른 위치에 있으면 `MKCERT_BIN` 환경변수로 실행 파일 경로를 지정할 수 있습니다.
빌드와 기존 HTTP preview에는 로컬 인증서를 강제하지 않습니다.

## 접속 PC의 인증서 경고·카메라 차단

`ERR_SSL_PROTOCOL_ERROR`는 루트 인증서 경고와 다릅니다. 예전 HTTP 서버의 포트에
HTTPS로 접속하면 발생합니다. 실행 중인 이 프로젝트 서버를 Ctrl+C로 종료하고
`npm run dev`로 다시 실행한 뒤 터미널에 **https://** Network 주소가 표시되는지 확인하세요.
인증서 경고를 무시하거나 HTTP로 바꾸는 방식으로 해결하지 마세요.

1. 같은 Wi-Fi에 연결하고 `.certs/rootCA.crt` **공개 인증서만** USB 등으로 전달하세요.
2. Windows에서는 인증서 설치 마법사에서 현재 사용자 → 모든 인증서를 다음 저장소에 저장
   → **신뢰할 수 있는 루트 인증 기관**을 선택하세요. 또는 전달받은 폴더에서
   `certutil -user -addstore Root rootCA.crt`를 실행하세요.
   macOS에서는 키체인 접근으로 가져온 뒤 해당 인증서의 SSL 신뢰를 “항상 신뢰”로 설정하세요.
   Firefox가 자체 저장소를 사용하면 설정 → 개인정보 및 보안 → 인증서 → 인증 기관에서 가져오세요.
3. 브라우저를 완전히 재시작하고 정확한 `https://IP:포트` 주소로 다시 접속하세요.
   경고를 단순히 무시하고 통과하는 방식은 카메라의 보안 컨텍스트를 보장하지 않습니다.
4. 주소창 사이트 설정에서 카메라를 허용하고, OS 개인정보 설정에서도 브라우저의 카메라
   접근을 허용하세요. 인앱 브라우저에서 차단되면 Chrome/Edge/Safari 같은 브라우저로 여세요.
5. 연결 자체가 안 되면 이 PC의 Windows 방화벽에서 Node.js의 **개인 네트워크** 접근을
   허용하고, 공유기의 게스트 Wi-Fi/클라이언트 격리가 켜져 있는지 확인하세요.

공식 참고: [mkcert](https://github.com/FiloSottile/mkcert),
[Vite server.https / server.host](https://vite.dev/config/server-options).

검증 시 개발 서버를 직접 실행하지 않았습니다. 설정 해석, TLS 인증서·키·CA 검증,
물리 및 기존 기능 회귀 테스트, 프로덕션 빌드로 확인했습니다.
