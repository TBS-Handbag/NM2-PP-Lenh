import type { Config } from 'tailwindcss';
import animate from 'tailwindcss-animate';

// token là hex nên pha alpha bằng color-mix để class kiểu bg-main/10 vẫn Hoạt động
// class không có /alpha (opacityValue là var(--tw-*) hoặc rỗng) ra thẳng var(): Chrome < 111 (Win7) không hiểu color-mix, mất hết màu
// shortcut: class có /alpha (bg-zone/5...) vẫn dùng color-mix nên trên Chrome cũ thành trong suốt; đổi token sang kênh rgb nếu cần
// Tailwind nhận function màu nhưng type Config không khai, nên ép kiểu
const c = (v: string) =>
    (({ opacityValue }: { opacityValue?: string }) =>
        opacityValue === undefined || opacityValue.startsWith('var(')
            ? `var(${v})`
            : `color-mix(in srgb, var(${v}) calc(${opacityValue} * 100%), transparent)`) as unknown as string;

export default {
    darkMode: ['class'],
    content: [
        './index.html',
        './src/**/*.{ts,tsx}',
    ],
    theme: {
        extend: {
            fontFamily: {
                sans: ['var(--font-roboto)', 'system-ui', 'sans-serif'],
            },
            colors: {
                main: {
                    DEFAULT: c('--main'),
                    soft: c('--main-soft'),
                    tint: c('--main-tint'),
                    muted: c('--main-muted'),
                },
                onMainSub: c('--on-main-sub'),
                surface: c('--surface'),
                mainText: c('--main-text'),
                subText: c('--sub-text'),
                labelText: c('--label-text'),
                iconMuted: c('--icon-muted'),
                ink: c('--ink'),
                line: {
                    DEFAULT: c('--line'),
                    soft: c('--line-soft'),
                    strong: c('--line-strong'),
                },
                run: {
                    DEFAULT: c('--run'),
                    bg: c('--run-bg'),
                    fg: c('--run-fg'),
                    light: c('--run-light'),
                    cell: c('--run-cell'),
                    line: c('--run-line'),
                    band: c('--run-band'),
                },
                idle: {
                    DEFAULT: c('--idle'),
                    bg: c('--idle-bg'),
                    fg: c('--idle-fg'),
                    cell: c('--idle-cell'),
                    line: c('--idle-line'),
                    on: c('--idle-on'),
                },
                stop: {
                    DEFAULT: c('--stop'),
                    bg: c('--stop-bg'),
                    fg: c('--stop-fg'),
                    cell: c('--stop-cell'),
                    line: c('--stop-line'),
                    on: c('--stop-on'),
                },
                zone: {
                    DEFAULT: c('--zone'),
                    bg: c('--zone-bg'),
                    on: c('--zone-on'),
                },
                sub0: c('--sub0'),
                sub1: c('--sub1'),
                sub2: c('--sub2'),
                sub3: c('--sub3'),
                // biểu đồ /dashboard; tên khác `chart` của shadcn
                dash: {
                    1: c('--dash-1'),
                    2: c('--dash-2'),
                    3: c('--dash-3'),
                    4: c('--dash-4'),
                    total: c('--dash-total'),
                    accent: c('--dash-accent'),
                },
                background: c('--background'),
                foreground: c('--foreground'),
                card: {
                    DEFAULT: c('--card'),
                    foreground: c('--card-foreground'),
                },
                popover: {
                    DEFAULT: c('--popover'),
                    foreground: c('--popover-foreground'),
                },
                primary: {
                    DEFAULT: c('--primary'),
                    foreground: c('--primary-foreground'),
                },
                secondary: {
                    DEFAULT: c('--secondary'),
                    foreground: c('--secondary-foreground'),
                },
                muted: {
                    DEFAULT: c('--muted'),
                    foreground: c('--muted-foreground'),
                },
                accent: {
                    DEFAULT: c('--accent'),
                    foreground: c('--accent-foreground'),
                },
                destructive: {
                    DEFAULT: c('--destructive'),
                    foreground: c('--destructive-foreground'),
                },
                border: c('--border'),
                input: c('--input'),
                ring: c('--ring'),
                chart: {
                    '1': c('--chart-1'),
                    '2': c('--chart-2'),
                    '3': c('--chart-3'),
                    '4': c('--chart-4'),
                    '5': c('--chart-5'),
                },
            },
            // giống animate-ping nhưng lan ít hơn, để vệt lan không tràn khỏi dải tên máy trên TV
            keyframes: {
                alert: { '75%, 100%': { transform: 'scale(1.35, 1.6)', opacity: '0' } },
            },
            animation: {
                alert: 'alert 0.8s cubic-bezier(0, 0, 0.2, 1) infinite',
            },
            borderRadius: {
                lg: 'var(--radius)',
                md: 'calc(var(--radius) - 2px)',
                sm: 'calc(var(--radius) - 4px)',
            },
        },
    },
    plugins: [animate],
} satisfies Config;
