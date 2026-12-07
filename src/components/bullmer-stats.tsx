import { LuCheck } from 'react-icons/lu';
import type { Bullmer, BullmerDay, Machine } from '../data';
import { cn } from '../utils';

const pct = (v: number | null) => (v === null ? '–' : `${Math.round(v * 100)}%`);
/** "2026-11-30" -> "30/11" */
const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
/** khoảng ngày của số tổng: keys của days đã sort tăng dần */
const range = (b: Bullmer) => {
    const k = [...b.days.keys()];
    return k.length > 1 ? `${dm(k[0])} – ${dm(k[k.length - 1])}` : dm(k[0]);
};
// quy ước xưởng: dưới 85% đỏ, từ 85% vàng; so trên số % đã làm tròn để màu khớp số hiển thị
const tone = (v: number | null) => (v === null ? null : Math.round(v * 100) < 85 ? 'low' : 'ok');
// class viết đủ chữ để Tailwind quét được; màu gốc ở --eff-* trong index.css
const TEXT = { low: 'text-[var(--eff-low)]', ok: 'text-[var(--eff-ok)]' };
const FILL = { low: 'bg-[var(--eff-low)]', ok: 'bg-[var(--eff-ok)]' };

/** file máy − dòng sổ: khớp thì dấu tích mờ, lệch thì chip đỏ */
function Diff({ d, className }: { d: BullmerDay; className?: string }) {
    const diff = d.files - d.orders;
    return diff === 0 ? (
        <LuCheck aria-label="Sổ khớp máy" className={cn('size-5 text-subText', className)} />
    ) : (
        <span
            aria-label={`Máy ${diff > 0 ? 'nhiều' : 'ít'} hơn sổ ${Math.abs(diff)} lệnh`}
            className={cn('bg-stop px-2 rounded-full font-bold text-stop-on text-base tabular-nums', className)}
        >
            {diff > 0 ? '+' : '−'}
            {Math.abs(diff)}
        </span>
    );
}

function DayBar({ day, d }: { day: string; d?: BullmerDay }) {
    const t = tone(d?.eff ?? null);
    return (
        <div className="flex flex-col items-center gap-1 min-w-0 min-h-0">
            <span className={cn('font-extrabold text-2xl tabular-nums leading-none', t ? 'text-white' : 'text-subText')}>
                {pct(d?.eff ?? null)}
            </span>
            {/* cột cao theo % hiệu quả, nền mờ là mốc 100% */}
            <div className="relative flex-1 bg-white/5 rounded-md w-2/5 min-h-6 overflow-hidden">
                {d?.eff != null && t && (
                    <div
                        className={cn('right-0 bottom-0 left-0 absolute rounded-md', FILL[t])}
                        style={{ height: `${Math.min(100, d.eff * 100)}%` }}
                    />
                )}
            </div>
            <span className="font-semibold text-labelText text-base tabular-nums leading-6">{dm(day)}</span>
        </div>
    );
}

/** Hiệu quả = cắt / làm việc như file máy; chip đỏ = số file máy trừ số dòng sổ TBS-Control */
export function BullmerStats({ data, machines }: { data: Bullmer[] | null; machines: Machine[] }) {
    if (!data?.length)
        return (
            <p className="bg-white/5 p-3 rounded-xl text-subText text-lg">
                Chưa có số máy Bullmer. Dán file xuất từ máy vào tab bullmer-1 và bullmer-2 của Sheet.
            </p>
        );
    // 5 ngày gần nhất chung cho 2 máy, mới nhất đứng sát cột Tổng
    const days = [...new Set(data.flatMap((b) => [...b.days.keys()]))].sort().slice(-5).reverse();
    const name = (id: string) => machines.find((m) => m.id === id)?.name ?? id;
    // 2 máy cùng khoảng thì ghi 1 lần, khác thì ghi theo từng máy
    const ranges =
        new Set(data.map(range)).size === 1
            ? range(data[0])
            : data.map((b) => `${name(b.id)}: ${range(b)}`).join(' · ');
    return (
        // nền xanh cyan (màu Bullmer của dashboard) + viền để tách khỏi phần lệnh chạy, vì đây là số thống kê
        <section
            aria-labelledby="tv-bullmer-stats"
            className="flex flex-col flex-1 gap-2 bg-dash-3/10 p-2 border-2 border-dash-3/50 rounded-2xl min-h-0"
        >
            <h3
                id="tv-bullmer-stats"
                className="flex items-baseline gap-3 bg-dash-3/20 pl-2 rounded-md font-bold text-lg shrink-0"
            >
                <span className="uppercase tracking-widest">Hiệu quả Bullmer</span>
                {/* số tổng tính cả khoảng ngày trong file máy, ghi rõ để người xem không tưởng là hôm nay */}
                <span className="font-semibold text-labelText text-base tabular-nums">Tổng {ranges}</span>
            </h3>
            {data.map((b) => {
                const t = tone(b.total.eff);
                return (
                    <div key={b.id} className="flex flex-1 gap-3 bg-white/5 p-2 rounded-xl min-w-0 min-h-0">
                        <div className="flex flex-col justify-between gap-1 w-44 shrink-0">
                            <h4 className="bg-run-band px-2 py-0.5 rounded-md font-extrabold text-run-fg text-xl">
                                {name(b.id)}
                            </h4>
                            <p
                                className={cn(
                                    'font-extrabold text-5xl tabular-nums leading-none',
                                    t ? TEXT[t] : 'text-subText',
                                )}
                            >
                                {pct(b.total.eff)}
                            </p>
                            <div className="flex items-center gap-1.5 font-semibold text-labelText text-base tabular-nums whitespace-nowrap">
                                <span>
                                    {b.total.files}/{b.total.orders} lệnh
                                </span>
                                <Diff d={b.total} />
                            </div>
                        </div>
                        <div className="flex-1 gap-2 grid grid-cols-5 min-w-0">
                            {days.map((d) => (
                                <DayBar key={d} day={d} d={b.days.get(d)} />
                            ))}
                        </div>
                    </div>
                );
            })}
        </section>
    );
}
