# 📝 학생들이 사용할 AI 프롬프트 가이드 (prompt_guide.md)

학생들이 AI 도구(제미나이, 챗GPT, 클로드 등)에 입력하여 **동일한 완성도와 성능을 가진 하나의 단일 HTML 파일 형태로 앱을 구현할 수 있도록 돕는 프롬프트 가이드**입니다.

---

## 🚀 복사용 최종 프롬프트 (한글 버전)

```text
웹캠을 활용해 실시간으로 손 모양을 인식하고, 기(에너지)를 모아 대폭발을 일으키는 단일 HTML 웹앱을 개발해줘. HTML, CSS(Tailwind CSS CDN 활용), JavaScript를 하나의 HTML 파일로 합쳐서 작성해줘.

아래 상세 기능과 최적화 요구사항을 반드시 포함해서 구현해줘:

1. 제스처 메커니즘 (충전 및 폭발)
   - 주먹을 꽉 쥘 때 (✊): 손바닥(주먹) 중심에 고전압 번개 뭉치(Lightning Cluster)가 소용돌이치며 압축되고 충전(에너지 레벨 상승)되도록 해줘. 시간이 갈수록 번개 구체 크기가 20px에서 100px로 커지게 해줘.
   - 손바닥을 펼칠 때 (🖐️): 충전된 에너지를 사방(360도 전 방향)으로 방출하며 초강력 초신성 대폭발(Supernova Explosion) 애니메이션을 발사해줘.

2. 비주얼 및 이펙트 요구사항 (강한 폭발 느낌)
   - 충전 (주먹): 번개가 주먹 안쪽에 가로막힌 느낌을 주도록 물리 가림(Fist Occlusion) 효과를 구현해줘. 중앙의 하얀 전기 핵은 아주 작게 숨기고, 지그재그 번개 줄기들이 주먹 경계선(Knuckles) 바깥쪽과 손가락 틈새로만 삐져나오도록(Peeking) 짧고 불투명도를 낮춰서(0.45) 그려줘.
   - 폭발 (보자기): 주먹을 펴는 순간 화면 흔들림(Camera Shake)을 강하게 주고, 10방향 이상으로 뻗어 나가는 지그재그 번개 줄기(Thick Lightning Filaments)와 다채로운 색상(핫핑크, 사이언, 일렉트릭 옐로우)의 회전 팽창하는 성운 가스 구름(Nebula Gas Clouds)을 크게 그려줘.

3. 렉 및 프리징 현상 해결을 위한 성능 최적화 (가장 중요)
   - CDN 주소: 최신 미디어파이프 Tasks-Vision 라이브러리를 사용해줘.
     https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14
   - 모델 경로: 아래 float16 경량화 Hand Landmarker 태스크 모델을 사용해줘.
     https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task
   - 기기 멈춤 방지: WebGL 충돌 및 프리징을 원천 차단하기 위해 모델 옵션에 `delegate: "CPU"`를 명시해줘.
   - 비디오 재생 보장: hidden 스타일(display:none)은 브라우저 프레임 디코딩을 멈추게 하므로, <video> 태그는 style="position: absolute; opacity: 0.001; width: 1px; height: 1px;" 형태로 배치해줘.
   - 비동기 대기열 해소: requestAnimationFrame 루프 안에서 비디오 프레임이 갱신되는 순간(video.currentTime !== lastVideoTime)에만 handLandmarker.detectForVideo(video, timestamp)를 동기식으로 호출하고, 전체 렌더링 루프를 try-catch로 감싸서 절대 화면이 멈추지 않게 방어해줘.

4. 오디오 및 부가 기능
   - Web Audio API를 활용해 충전 시 피치가 올라가는 Hum 사운드를 내고, 폭발 시 강력한 일렉트릭 방전 폭발음을 재생해줘.
   - 화면에 캠 미러링(Mirror) 기능과 UI 대시보드(충전률 %바, 프레임 지연율 표시)를 Tailwind CSS의 유리공예(Glassmorphism) 스타일로 세련되게 디자인해줘.
```

---

## 📝 수업 진행용 단계별 프롬프트 가이드 (교육용)

수업 시간에 학생들이 단계적으로 구조를 파악하며 완성하게 유도하는 시퀀스입니다.

### [1단계] UI 레이아웃 및 카메라 화면 표시 프롬프트
> "웹캠 영상을 실시간으로 캔버스에 그리는 HTML 웹앱을 만들어줘. 화면 스타일은 Tailwind CSS를 써서 사이버네틱하고 세련된 다크 테마 대시보드로 꾸며줘. 화면 가운데에 캔버스를 놓고, 그 위에 글라스모피즘 스타일의 투명한 컨트롤 센터와 충전량 표시바를 얹어줘. 카메라는 브라우저의 navigator.mediaDevices.getUserMedia를 써서 640x480 해상도로 연동해줘."

### [2단계] MediaPipe 최신 모듈 연동 및 손 인식 프롬프트
> "1단계 코드에 미디어파이프 Tasks-Vision (v0.10.14) HandLandmarker를 추가해줘. 학생들이 로컬 파일(file://)로 바로 실행해도 차단되지 않도록 인라인 script type="module"을 사용해 라이브러리를 불러오고, AI 처리가 밀려 화면이 멈추는 일이 없도록 `video.currentTime !== lastVideoTime` 검사와 `delegate: "CPU"` 설정을 넣어서 동기식 프레임 인식을 구현해줘."

### [3단계] 충전(주먹) 및 폭발(보자기) 제스처 판단 프롬프트
> "2단계 코드에 제스처 인식을 추가해줘. 손가락 끝(Tips)과 첫째 마디(Pips)의 Y 좌표 차이를 계산해서, 펼친 손가락이 1개 이하이면 '주먹(✊)', 3개 이상이면 '보자기(🖐️)'로 인식하게 해줘. 주먹을 쥘 때 에너지 레벨이 서서히 올라가고(충전), 보자기를 펼치는 순간 에너지가 일시에 방출되는 상태 기계를 구현해줘."

### [4단계] 초강력 번개 및 성운 폭발 그래픽 추가 프롬프트
> "3단계 코드에 충전/폭발 특수 효과를 그려줘. 
> 1) 충전 시: 동그란 원형 구체 대신, 주먹 틈새와 경계 바깥으로 지글지글 peeking 되어 새어 나오는 neon-blue, neon-red 컬러의 지그재그 번개 뭉치를 그려줘. 주먹 내부에 에너지가 숨은 것처럼 중앙 핵은 감춰줘.
> 2) 폭발 시: 손을 펼치는 순간 화면을 크게 흔들고(Camera Shake), 사방으로 터지는 번개 줄기와 함께 bomb2.jpg처럼 파스텔 핑크/보라 및 사이언/황록색 성운 가스 구름이 회전하며 확산되는 초신성 폭발 효과를 적용해줘."
