import { useEffect, useState } from 'react';
import { LuLoaderCircle } from 'react-icons/lu';
import { AreaPanel } from './components/area-panel';
import { BullmerStats } from './components/bullmer-stats';
import { MachineTile } from './components/machine-tile';
import { TvClock } from './components/tv-clock';
import { type Bullmer, CUT_GROUPS, type Machine, getBullmer, getMachines, machinesByArea, stat } from './data';

const REFRESH_MS = 120_000;
const RETRY_MS = 10_000;

// TV mở tab nhiều ngày chỉ fetch data, không tải lại JS: thấy index.html trỏ bundle khác thì reload
const BUNDLE = document.querySelector('script[type="module"][src]')?.getAttribute('src');
async function reloadIfNewBuild() {
    const res = await fetch('./', { cache: 'no-store' });
    if (!res.ok || !BUNDLE) return;
    const src = (await res.text()).match(/<script[^>]+type="module"[^>]+src="([^"]+)"/)?.[1];
    // nhớ src đã reload tới: cache trả index cũ sau reload thì không reload lặp
    if (!src || src === BUNDLE || sessionStorage.getItem('reloadedTo') === src) return;
    // chỉ reload khi bundle mới tải được, tránh reload ra trang trắng lúc Pages đang deploy dở
    if (!(await fetch(src, { method: 'HEAD', cache: 'no-store' })).ok) return;
    sessionStorage.setItem('reloadedTo', src);
    location.reload();
}

export function App() {
    const [machines, setMachines] = useState<Machine[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [bullmer, setBullmer] = useState<Bullmer[] | 'updating' | null>(null);

    useEffect(() => {
        let alive = true;
        let loaded = false;
        // chặn interval tick chồng lên request đang chạy, tránh đẻ thêm chuỗi retry
        let inflight = false;
        let retry: ReturnType<typeof setTimeout> | undefined;
        const load = () => {
            if (inflight) return;
            inflight = true;
            clearTimeout(retry);
            // chỉ dò build mới khi đã có dữ liệu, khỏi tốn request ở vòng retry 10s
            if (loaded) reloadIfNewBuild().catch(() => {});
            // số Bullmer đi riêng: lỗi thì giữ số cũ, không làm sập bảng
            getBullmer()
                .then((b) => alive && setBullmer(b))
                .catch(() => {});
            getMachines()
                .then((m) => {
                    if (!alive) return;
                    loaded = true;
                    setMachines(m);
                    setError(null);
                })
                // lỗi mạng tạm thời: giữ dữ liệu cũ trên TV, chỉ hiện lỗi khi chưa có gì
                .catch((e: Error) => {
                    if (!alive) return;
                    setError(e.message);
                    // chưa có dữ liệu thì thử lại nhanh, khỏi đứng màn lỗi tới lượt interval
                    if (!loaded) retry = setTimeout(load, RETRY_MS);
                })
                .finally(() => (inflight = false));
        };
        load();
        const t = setInterval(load, REFRESH_MS);
        return () => {
            alive = false;
            clearInterval(t);
            clearTimeout(retry);
        };
    }, []);

    if (!machines)
        return (
            // cùng nền tối .tv-screen với bảng để không nháy trắng lúc tải
            <main className="fixed inset-0 flex flex-col justify-center items-center gap-6 bg-surface text-mainText tv-screen">
                {error ? (
                    <div role="alert" className="flex flex-col items-center gap-3">
                        <p className="font-bold text-stop-fg text-2xl">{error}</p>
                        <p className="text-xl">Tự thử lại sau {RETRY_MS / 1000} giây…</p>
                    </div>
                ) : (
                    <div role="status" className="flex flex-col items-center gap-6">
                        <LuLoaderCircle aria-hidden="true" className="size-24 text-run-light motion-safe:animate-spin" />
                        <span className="sr-only">Đang tải dữ liệu</span>
                    </div>
                )}
            </main>
        );
    return <TvBoard machines={machines} bullmer={bullmer} error={error} />;
}

function TvBoard({ machines, bullmer, error }: { machines: Machine[]; bullmer: Bullmer[] | 'updating' | null; error: string | null }) {
    const total = stat(machines);
    const cut = machinesByArea(machines, 'cut');
    const press = machinesByArea(machines, 'press');
    // mọi nhóm cắt dùng chung số cột = nhóm đông máy nhất, để card các nhóm rộng bằng nhau
    const cutCols = Math.max(1, ...CUT_GROUPS.map((g) => cut.filter((m) => m.group === g).length));
    // shortcut: 12 máy đầu (4×3) + khung 6 máy cuối (4×2) theo mock 18 máy, thêm máy thì đổi số hàng/cột
    const [pressMain, pressZone] = [press.slice(0, 12), press.slice(12)];

    return (
        // font gốc scale theo viewport (index.css .tv-screen)
        <main className="z-50 fixed inset-0 flex flex-col gap-4 bg-surface p-4 overflow-hidden text-mainText tv-screen">
            <header className="flex items-center gap-6 bg-card px-6 py-4 border-2 border-white/10 rounded-2xl text-white shrink-0">
                <h1 className="font-extrabold text-3xl">Bảng ĐH & PP lệnh CUT 1</h1>
                <span className="flex items-center gap-2 bg-line-strong px-4 py-1.5 rounded-full font-bold text-mainText text-lg">
                    <span aria-hidden="true" className="bg-run-light rounded-full size-2.5" />
                    {total.active}/{total.total} Máy đang hoạt động
                </span>
                {/* refresh lỗi: vẫn giữ dữ liệu cũ nhưng báo để không ai tin nhầm là đang cập nhật */}
                {error && (
                    <span role="alert" className="bg-stop px-4 py-1.5 rounded-full font-bold text-lg text-stop-on">
                        Mất kết nối, dữ liệu có thể chưa cập nhật
                    </span>
                )}
                <div className="ml-auto">
                    <TvClock />
                </div>
            </header>

            {/* 3:4 theo số cột (3 cắt, 4 chặt) để card 2 panel rộng xấp xỉ nhau */}
            <div className="flex-1 gap-4 grid grid-cols-7 min-h-0">
                <AreaPanel area="cut" list={cut} className="col-span-3">
                    {/* mỗi nhóm 1 hàng, card cao theo nội dung */}
                    <div className="flex flex-col flex-1 gap-3 min-h-0">
                        {CUT_GROUPS.map((g) => {
                            const list = cut.filter((m) => m.group === g);
                            return (
                                <div key={g} className="flex flex-col gap-1.5 min-h-0">
                                    <h3 className="bg-white/10 pl-2 rounded-md font-bold text-lg uppercase tracking-widest shrink-0">
                                        {g}
                                    </h3>
                                    <div
                                        className="gap-3 grid min-h-0"
                                        style={{ gridTemplateColumns: `repeat(${cutCols}, minmax(0, 1fr))` }}
                                    >
                                        {list.map((m) => (
                                            <MachineTile key={m.id} m={m} />
                                        ))}
                                    </div>
                                </div>
                            );
                        })}
                        <BullmerStats data={bullmer} machines={cut} />
                    </div>
                </AreaPanel>

                <AreaPanel area="press" list={press} className="col-span-4">
                    {/* 3:2 theo số hàng để ô 2 khung cao bằng nhau; padding/viền khung tăng cường được cộng ngoài phần chia */}
                    <div className="flex-[3_1_0] gap-2.5 grid grid-cols-4 grid-rows-3 min-h-0">
                        {pressMain.map((m) => (
                            <MachineTile key={m.id} m={m} compact />
                        ))}
                    </div>
                    {pressZone.length > 0 && (
                        <section className="flex flex-col flex-[2_1_0] gap-2 bg-zone/5 p-2.5 border-2 border-zone rounded-2xl min-h-0">
                            <div className="flex-1 gap-2.5 grid grid-cols-4 grid-rows-2 min-h-0">
                                {pressZone.map((m) => (
                                    <MachineTile key={m.id} m={m} compact />
                                ))}
                            </div>
                        </section>
                    )}
                </AreaPanel>
            </div>
        </main>
    );
}
