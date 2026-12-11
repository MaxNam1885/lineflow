/** @type {import('tailwindcss').Config} */

// 포인트색: 차분한 청록. 대표 버튼, 지금 선택된 것, 링크에만 쓴다.
// 600(#087F5B)이 주요 버튼 색이고 흰 글자와의 대비가 5:1 이상이다.
const teal = {
  50: '#eef8f4',
  100: '#d8f0e6',
  200: '#b0dfcd',
  300: '#7ec8ae',
  400: '#46ab8a',
  500: '#1f9270',
  600: '#087f5b',
  700: '#06694b',
  800: '#07543d',
  900: '#064434',
}

// 무채색: 초록 기운이 살짝 도는 회색. 글자, 경계선, 옅은 바탕에 쓴다.
// 400 이상은 흰 바탕에서 읽을 만한 대비(4.5:1 안팎 이상)가 나오게 잡았다.
const sage = {
  50: '#f6f8f7',
  100: '#eef2f0',
  200: '#dde5e1',
  300: '#c2cdc8',
  400: '#6a7b75',
  500: '#54645f',
  600: '#414f4b',
  700: '#303c39',
  800: '#222d2a',
  900: '#172421',
}

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#f6f8f7', // 전체 배경
        chrome: '#f0f4f2', // 표 머리글 같은 옅은 띠
        ink: '#172421', // 본문 글자
        line: '#dde5e1', // 경계선
        navy: '#172421', // 예전 이름. 가장 짙은 글자색으로 쓴다.
        signal: teal[700], // 링크·선택 표시
        brand: teal[600],
        teal,
        sage,
        // 화면 곳곳의 회색(slate)과 정보색(blue·cyan)이 같은 체계를 따르게 한다.
        slate: sage,
        blue: teal,
        cyan: teal,
      },
      fontFamily: {
        sans: ['"Pretendard Variable"', 'Pretendard', 'system-ui', 'sans-serif'],
        serif: ['"Pretendard Variable"', 'Pretendard', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
