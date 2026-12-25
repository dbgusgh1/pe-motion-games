# 몸으로 하는 체육 게임

카메라 동작인식으로 하는 체육 수업용 웹 게임 4종 (태블릿·휴대폰 브라우저에서 실행)

- `number-circuit-relay/` 숫자 서킷 릴레이
- `class-pet/` 우리 반 펫 키우기
- `mole-shuffle/` 두더지 수비 셔플
- `boss-raid/` 우리 반 보스 레이드 (모둠 대표 1~2명 동작인식 + 반 전체 같은 동작, 테스트: `boss-raid/?sim=1&auto`)
- `qr-shot-test/` 폰 카메라 QR 사격 테스트판 (인쇄용 번호표: `qr-shot-test/qr-targets-A4.pdf`)
- `water-battle/` 물총 대작전 3:3 (앉아서 폰·태블릿으로 하는 실시간 팀 대전, 방 코드로 입장)
- `water-battle-3d/` 물총 대작전 3:3 3D판 (뿌리개 캐릭터가 3D로 나와요, 시험용)
- `elemental-sandbox/` Elemental Sandbox 얼음·번개 스킬 효과 놀이터 (원작 [achrefelouafi/LinearAbiltyCastingThreeJS](https://github.com/achrefelouafi/LinearAbiltyCastingThreeJS), MIT, `elemental-sandbox/LICENSE`)

영상은 저장하거나 전송하지 않고 기기 안에서만 처리합니다.

동작인식: [MediaPipe Pose Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker) (Apache License 2.0, `mediapipe/LICENSE`). 학교망에서 외부 CDN이 막혀도 돌아가도록 `mediapipe/` 폴더에 같이 넣었고, 없으면 인터넷 CDN에서 받습니다.

QR 인식: [jsQR](https://github.com/cozmo/jsQR) (Apache License 2.0), QR 생성: [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) (MIT). 둘 다 `qr-shot-test/index.html` 안에 들어 있습니다.

실시간 연결: [PeerJS](https://github.com/peers/peerjs) (MIT). `water-battle/index.html`, `water-battle-3d/index.html` 안에 들어 있습니다.

3D: [three.js](https://threejs.org) r128 (MIT, GLTFLoader·SkeletonUtils 포함). `water-battle-3d/index.html` 안에 들어 있습니다.
