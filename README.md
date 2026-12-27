# BookToMD

책 스캔 PDF를 읽기 편한 마크다운(.md)으로 변환하는 **PWA 지원 모바일 최적화 단일 페이지 웹 앱**입니다. 100% 클라이언트 사이드에서 동작하며 백엔드가 없습니다.

## 주요 기능

- **PDF 입력 및 페이지 관리**: 드래그 앤 드롭 업로드, `pdfjs-dist` 썸네일 렌더링, 페이지 범위 지정(`1-5`, `10, 12`), 전체 선택/해제
- **스캔 PDF 전처리**: 2쪽 펼침 스캔 좌/우 분할(분할선 비율 미세 조정), 고대비/그림자 완화 필터
- **Mistral Vision 텍스트 추출**: 브라우저에서 Mistral Chat Completions API를 직접 호출(API 키는 localStorage에만 저장), 선택한 페이지를 순서대로 변환해 하나의 `.md`로 병합, 진행률 바·일시정지·취소·실패 페이지만 재시도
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

사용하려면 [Mistral Console](https://console.mistral.ai/api-keys)에서 발급한 Mistral API 키가 필요합니다. 앱 상단의 **API 키** 버튼에서 입력하며, 키는 브라우저 localStorage에만 저장되고 Mistral API 인증에만 사용됩니다. 기본 모델은 **Mistral 5 Flash(`mistral-5-0-flash`)**이며, 설정에서 다른 Vision 모델을 선택할 수 있습니다.

## 배포

`vite.config.ts`의 `base: './'` 설정과 `?url` 방식의 pdf.js worker import 덕분에 빌드 결과(`dist/`)를 별도 설정 없이 GitHub Pages(프로젝트 사이트), Netlify 등 정적 호스팅에 바로 올릴 수 있습니다.

## 오류 안내

API 키 누락, 암호화된 PDF, 손상된 PDF, 대용량 파일/많은 페이지 메모리 경고, 네트워크 오류, Mistral API 오류(키 무효·권한·크레딧·사용량 한도·서버 오류) 등에 대한 사용자 친화적 메시지를 앱 내에서 제공합니다.
