# 한 장의 밤

붉은 안전등 아래 트레이를 마우스나 손가락으로 잡고 좌우로 흔들어 비 오는 밤거리를 인화합니다. 트레이에 키보드 포커스를 둔 뒤 방향키로 기울이거나 스페이스바로 한 번씩 흔들 수 있습니다. 손을 놓으면 남은 물결이 잦아들고, 새 인화지 버튼으로 다시 시작할 수 있습니다.

암실 작업대와 거리 사진은 ImageGen으로 만들었습니다. `src/bath.ts`에서 트레이 벽에 반사되는 수면의 높이를 계산합니다. 현상액의 국소적인 흐름과 원본 사진의 밝기에 따라 각 부분이 서로 다른 속도로 짙어집니다. 암실의 기본 서체는 로컬에서 제공하는 Pretendard Variable 1.3.9이며 라이선스는 `public/assets/type/Pretendard-OFL.txt`에 있습니다. 엽서 메모의 손글씨는 Nanum Pen Script를 한글 11,172자와 기본 문장부호로 줄인 서브셋입니다. OFL의 예약 서체명 조항에 따라 `Darkroom Pen`이라는 이름으로 제공하며, 라이선스는 `public/assets/type/NanumPenScript-OFL.txt`에 있습니다.

인화가 끝나면 스크롤에 따라 인화지가 트레이에서 건조 줄의 집게로 이동합니다. 건조대 아래에는 암실 체험 예약 신청 화면이 있습니다. 서버가 없는 정적 페이지라 신청 내용은 전송하거나 저장하지 않고, 접수 안내만 보여 줍니다.

휠 스크롤과 사진 걸기 버튼의 이동은 Lenis(MIT)를 사용합니다. 터치는 브라우저의 기본 관성을 사용하며 모션 줄이기 설정도 지원합니다. [Lenis 공식 프로젝트](https://github.com/darkroomengineering/lenis)

## 실행

```sh
npm install
npm run dev
```

## 빌드와 배포

```sh
npm run build
npm run preview
```

`npm run build`는 `dist/`에 정적 파일을 만듭니다. 서버가 필요 없으므로 `dist/`를 정적 호스팅에 그대로 올리면 됩니다. `npm run preview`로 빌드 결과를 `http://127.0.0.1:4173`에서 미리 볼 수 있습니다.
