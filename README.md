# BookToMD

책 스캔 PDF를 읽기 편한 마크다운(.md)으로 변환하는 **PWA 지원 모바일 최적화 단일 페이지 웹 앱**입니다. 100% 클라이언트 사이드에서 동작하며 백엔드가 없습니다.

## 주요 기능

- **PDF 입력 및 페이지 관리**: 드래그 앤 드롭 업로드, `pdfjs-dist` 썸네일 렌더링, 페이지 범위 지정(`1-5`, `10, 12`), 전체 선택/해제
- **스캔 PDF 전처리**: 2쪽 펼침 스캔 좌/우 분할(분할선 비율 미세 조정), 고대비/그림자 완화 필터
- **Mistral 전용 OCR 텍스트 추출**: 브라우저에서 `POST /v1/ocr`(`mistral-ocr-latest`)을 페이지당 한 번 호출(API 키는 localStorage에만 저장). Vision Chat Completions 호출이나 자동 폴백 없이 선택한 페이지를 순서대로 변환해 하나의 `.md`로 병합하며 진행률 바·일시정지·취소·실패 페이지만 재시도 제공. 머리글·바닥글 제외와 이미지·블록 응답 최소화를 요청하며 OCR 요청은 45초 하드 타임아웃 적용
- **모바일 읽기 최적화 뷰어**: Raw/Preview 탭, 글자 크기·줄간격·다크/세피아/라이트 모드, 원클릭 클립보드 복사, `.md` 다운로드(기본 파일명 `업로드한PDF이름.md`)
- **PWA**: 홈 화면에 추가 시 standalone 전체화면 실행, 정적 자산 오프라인 캐싱(Mistral API는 NetworkOnly)

## 기술 스택

React + Vite + TypeScript + Tailwind CSS + lucide-react + pdfjs-dist + react-markdown + remark-gfm + vite-plugin-pwa

## 시작하기

```bash
npm install
npm run dev        # 개발 서버
npm run build      # 타입체크 + 프로덕션 빌드 (dist/)
npm run preview    # 빌드 결과 로컬 프리뷰
npm run generate:icons  # PWA placeholder 아이콘 재생성
```

사용하려면 [Mistral Console](https://console.mistral.ai/api-keys)에서 발급한 Mistral API 키가 필요합니다. 앱 상단의 **API 키** 버튼에서 입력하며, 키는 브라우저 localStorage에만 저장되고 Mistral API 인증에만 사용됩니다. 추출 엔진은 **Mistral OCR 4.1(`mistral-ocr-latest`)**로 고정되어 있습니다. OCR은 페이지 단위로 과금될 수 있으며, 연결 테스트는 키 유효성만 확인하므로 OCR 권한과 잔액은 실제 변환에서 확인해야 합니다.

전용 OCR은 기존 Vision 시스템 프롬프트를 받지 않으므로 문장 이어붙이기·판독 불가 표기·노이즈 제거 및 구조 보존 결과가 다를 수 있습니다. 이 형식 차이와 페이지 과금 가능성을 변환 전에 확인해 주세요.

## 배포

`vite.config.ts`의 `base: './'` 설정과 `?url` 방식의 pdf.js worker import 덕분에 빌드 결과(`dist/`)를 별도 설정 없이 GitHub Pages(프로젝트 사이트), Netlify 등 정적 호스팅에 바로 올릴 수 있습니다.

## 오류 안내

API 키 누락, 암호화된 PDF, 손상된 PDF, 대용량 파일/많은 페이지 메모리 경고, 네트워크 오류, Mistral OCR API 오류(키 무효·권한·크레딧·사용량 한도·서버 오류) 등에 대한 사용자 친화적 메시지를 앱 내에서 제공합니다. OCR 응답이 45초 안에 오지 않으면 요청을 종료하고 실패한 페이지만 재시도할 수 있으며, API 키 연결 테스트는 10초 후 타임아웃됩니다. 진행률은 처리한 페이지 기준이며, 완료 문구와 함께 표시하는 성공 수는 실제 성공한 페이지 기준입니다.
