/** @type {import('tailwindcss').Config} */

// 강조색: 버건디. 눌러야 할 것, 지금 선택된 것, 작은 제목에만 쓴다.
const burgundy = {
  50: '#fbf2f4',
  100: '#f5e1e6',
  200: '#e8bdc8',
  300: '#d792a4',
  400: '#bd5f78',
  500: '#a13a57',
  600: '#8a2746',
  700: '#7a1f3b',
  800: '#621730',
  900: '#4a1024',
}

// 바탕색: 차분한 파랑. 표 강조, 그래프 막대, 안내 상자에 쓴다.
const steel = {
  50: '#f0f4f9',
  100: '#dde6f1',
  200: '#bccde3',
  300: '#92add0',
  400: '#6589b9',
  500: '#446ba1',
  600: '#315486',
  700: '#26446f',
  800: '#1b3257',
  900: '#12233f',
}

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: '#0f2240',
        brand: steel[600],
        canvas: '#f3f5f8',
        chrome: '#e9edf3',
        ink: '#18243a',
        line: '#d4dbe6',
        signal: burgundy[700],
        burgundy,
        steel,
        // 예전에 청록으로 적어 둔 곳이 모두 버건디로 따라오게 한다.
        cyan: burgundy,
        // 링크와 정보 배지는 차분한 파랑으로 맞춘다.
        blue: steel,
      },
      fontFamily: {
        sans: ['"Pretendard Variable"', 'Pretendard', 'system-ui', 'sans-serif'],
        // 제목과 숫자도 본문과 같은 고딕으로 통일한다 (명조는 업무 화면에 무거웠다)
        serif: ['"Pretendard Variable"', 'Pretendard', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
