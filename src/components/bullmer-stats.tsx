import { LuArrowDown, LuArrowUp } from 'react-icons/lu';
import type { Bullmer, BullmerDay, BullmerMonth, Machine } from '../data';
import { cn } from '../utils';

const pct = (v: number | null) => (v === null ? '–' : `${Math.round(v * 100)}%`);
/** "2026-11-30" -> "30/11" */
const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
// quy ước xưởng: dưới 85% đỏ, từ 85% vàng; so trên số % đã làm tròn để màu khớp số hiển thị
const tone = (v: number | null) => (v === null ? null : Math.round(v * 100) < 85 ? 'low' : 'ok');
// class viết đủ chữ để Tailwind quét được; màu gốc ở --eff-* trong index.css
const TEXT = { low: 'text-[var(--eff-low)]', ok: 'text-[var(--eff-ok)]' };
const FILL = { low: 'bg-[var(--eff-low)]', ok: 'bg-[var(--eff-ok)]' };

/** chênh lệch tháng này − tháng trước (điểm %), tính trên số đã làm tròn để khớp 2 số đang hiển thị */
function Delta({ cur, prev }: { cur: BullmerMonth; prev: BullmerMonth }) {
    if (cur.eff === null || prev.eff === null) return null;
    const d = Math.round(cur.eff * 100) - Math.round(prev.eff * 100);
    const Icon = d > 0 ? LuArrowUp : LuArrowDown;
    return (
        <div className="flex flex-col items-center">
            <span
                aria-label={d === 0 ? 'Bằng tháng trước' : `${d > 0 ? 'Tăng' : 'Giảm'} ${Math.abs(d)} điểm % so với tháng trước`}
                className={cn(
                    'flex items-center font-extrabold text-3xl tabular-nums leading-none',
                    d === 0 ? 'text-labelText' : d > 0 ? 'text-run-light' : 'text-stop',
                )}
            >
                {d === 0 ? '=' : <Icon className="size-7" strokeWidth={3} />}
                {d !== 0 && Math.abs(d)}
            </span>
            <span className="font-semibold text-labelText text-base leading-5">so T{Number(prev.month.slice(5))}</span>
        </div>
    );
}

/** tổng 1 tháng: nhãn "T12" trên số, màu % theo cùng ngưỡng cho cả 2 tháng; muted = tháng trước (canh phải);
 *  until = ngày cuối có data, để quên dán file máy thì người xem thấy số đã cũ */
function MonthTotal({ m, size, muted, until }: { m: BullmerMonth; size: string; muted?: boolean; until?: string }) {
    const t = tone(m.eff);
    return (
        <div className={cn('flex flex-col', muted && 'items-end')}>
            <span className="font-semibold text-labelText text-base leading-5 whitespace-nowrap">
                T{Number(m.month.slice(5))}
                {until && <span className="font-normal text-subText text-sm"> · tới {dm(until)}</span>}
            </span>
            <span
                className={cn(
                    'font-extrabold tabular-nums leading-none',
                    size,
                    t ? TEXT[t] : 'text-labelText',
                )}
            >
                {pct(m.eff)}
            </span>
        </div>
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

/** Hiệu quả = cắt / làm việc như file máy */
export function BullmerStats({ data, machines }: { data: Bullmer[] | 'updating' | null; machines: Machine[] }) {
    if (data !== 'updating' && !data?.length)
        return (
            <p className="bg-white/5 p-3 rounded-xl text-subText text-lg">
                Chưa có số máy Bullmer. Kiểm tra tab TINH TOAN của Sheet (tên tab, cột ngày dd/mm/yyyy, quyền share).
            </p>
        );
    // 5 ngày gần nhất chung cho 2 máy, mới nhất đứng sát cột tổng tháng
    const list = data === 'updating' ? [] : data;
    const days = [...new Set(list.flatMap((b) => [...b.days.keys()]))].sort().slice(-5).reverse();
    const name = (id: string) => machines.find((m) => m.id === id)?.name ?? id;
    return (
        // nền xanh cyan (màu Bullmer của dashboard) + viền để tách khỏi phần lệnh chạy, vì đây là số thống kê
        <section
            aria-labelledby="tv-bullmer-stats"
            className="flex flex-col flex-1 gap-2 bg-dash-3/10 p-2 border-2 border-dash-3/50 rounded-2xl min-h-0"
        >
            <h3
                id="tv-bullmer-stats"
                className="bg-dash-3/20 pl-2 rounded-md font-bold text-lg uppercase tracking-widest shrink-0"
            >
                Hiệu suất hoạt động máy Bullmer
            </h3>
            {data === 'updating' && (
                <p className="flex flex-1 justify-center items-center bg-white/5 rounded-xl font-bold text-labelText text-4xl">
                    Đang cập nhật số liệu…
                </p>
            )}
            {list.map((b) => (
                <div key={b.id} className="flex flex-1 gap-3 bg-white/5 p-2 rounded-xl min-w-0 min-h-0">
                    <div className="flex flex-col justify-between gap-1 w-64 shrink-0">
                        <h4 className="bg-run-band px-2 py-0.5 rounded-md font-extrabold text-run-fg text-xl">
                            {name(b.id)}
                        </h4>
                        {/* tháng này to bên trái, tháng trước nhỏ bên phải, chênh lệch ở giữa vì đó là số sếp cần đọc */}
                        <div className="flex justify-between items-end gap-2">
                            <MonthTotal m={b.months[0]} size="text-5xl" until={[...b.days.keys()].pop()} />
                            <Delta cur={b.months[0]} prev={b.months[1]} />
                            <MonthTotal m={b.months[1]} size="text-4xl" muted />
                        </div>
                    </div>
                    <div className="flex-1 gap-2 grid grid-cols-5 min-w-0">
                        {days.map((d) => (
                            <DayBar key={d} day={d} d={b.days.get(d)} />
                        ))}
                    </div>
                </div>
            ))}
        </section>
    );
}
