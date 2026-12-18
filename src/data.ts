// Đọc Google Sheet qua link export CSV công khai (sheet phải share "Anyone with the link → Viewer").
// Logic tính máy/lệnh copy từ tbs-control: lib/data/get-machines.ts, machines.ts, sheet.ts.
//   machines: id | name | short | area | group | sort
//   orders:   id | machine_id | day | seq | start | end   (start/end: "2026-10-28T06:00" giờ VN)
//   workers:  machine_id | role | name

const SHEET_ID = '14fmaUjsQLVRc7rn1Fvpq14vq1GXL-4aNj2_pw5qweFw';
const GID = { machines: '839318669', orders: '1899741470', workers: '1291936315' };

export type Area = 'cut' | 'press';
export type Order = { id: number; code: string; start: string; end: string };
export type WorkerRole = 'operators' | 'counters';
export type Machine = {
    id: string;
    name: string;
    short: string;
    area: Area;
    group: string;
    current: Order | null;
    queue: Order[];
    operators: string[];
    counters: string[];
};
export type Status = 'run' | 'idle' | 'stop';

export const AREAS = {
    cut: { title: 'Trải-Cắt, Bullmer' },
    press: { title: 'Chặt thủy lực' },
} as const;

export const CUT_GROUPS = ['Trải', 'Bullmer'];

export const machinesByArea = (list: Machine[], area: Area) => list.filter((m) => m.area === area);

/** run: đang Hoạt động và còn lệnh chờ · idle: đang Hoạt động lệnh cuối · stop: không có lệnh */
export const statusOf = (m: Machine): Status => (!m.current ? 'stop' : m.queue.length ? 'run' : 'idle');

export function stat(list: Machine[]) {
    const stop = list.filter((m) => statusOf(m) === 'stop').length;
    const queued = list.reduce((n, m) => n + m.queue.length, 0);
    return { total: list.length, active: list.length - stop, queued };
}

/** "2026-10-28T06:00" -> "06:00" */
export const formatTime = (s: string) => s.slice(11, 16);

const VN = 7 * 3_600_000;
/** ms -> "2026-10-28T06:00" giờ VN (VN không có DST nên cộng cứng +7) */
const toVn = (ms: number) => new Date(ms + VN).toISOString().slice(0, 16);
/** "2026-10-28T06:00" giờ VN -> ms */
const fromVn = (s: string) => Date.parse(`${s}+07:00`);
const orderCode = (seq: number) => `L${String(seq).padStart(2, '0')}`;

/** CSV RFC 4180: ô có dấu phẩy/xuống dòng nằm trong "", "" là dấu " thật */
export function parseCsv(text: string): string[][] {
    const rows: string[][] = [];
    let row: string[] = [];
    let cell = '';
    let quoted = false;
    for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (quoted) {
            if (ch === '"' && text[i + 1] === '"') (cell += '"'), i++;
            else if (ch === '"') quoted = false;
            else cell += ch;
        } else if (ch === '"') quoted = true;
        else if (ch === ',') row.push(cell), (cell = '');
        else if (ch === '\n' || ch === '\r') {
            if (ch === '\r' && text[i + 1] === '\n') i++;
            row.push(cell), rows.push(row), (row = []), (cell = '');
        } else cell += ch;
    }
    if (cell || row.length) row.push(cell), rows.push(row);
    return rows;
}

async function readTab(tab: keyof typeof GID) {
    const url = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/export?format=csv&gid=${GID[tab]}`;
    // timeout để request treo không kẹt cờ inflight ở App, chặn mọi lần refresh sau
    const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`Không đọc được tab "${tab}" (${res.status})`);
    // sheet bị tắt share công khai thì Google trả trang login HTML với status 200
    if (!res.headers.get('content-type')?.includes('text/csv'))
        throw new Error(`Tab "${tab}" không trả CSV, kiểm tra quyền share của sheet`);
    // bỏ dòng tiêu đề và dòng trống
    return parseCsv(await res.text())
        .slice(1)
        .filter((r) => r[0]);
}

/** Máy kèm lệnh chưa kết thúc (lệnh nối liền nên lệnh đầu là đang chạy, trừ khi nó chưa tới giờ). */
export async function getMachines(): Promise<Machine[]> {
    const [mRows, oRows, wRows] = await Promise.all([readTab('machines'), readTab('orders'), readTab('workers')]);
    const orders = oRows
        .map((r) => ({ id: Number(r[0]), machine: r[1], seq: Number(r[3]), start: fromVn(r[4]), end: fromVn(r[5]) }))
        .sort((a, b) => a.start - b.start);
    const workers = wRows.map((r) => ({ machine: r[0], role: r[1] as WorkerRole, name: r[2] }));
    const now = Date.now();
    const today = fromVn(`${toVn(now).slice(0, 10)}T00:00`);

    return mRows
        .map((r) => ({ id: r[0], name: r[1], short: r[2], area: r[3] as Area, group: r[4], sort: Number(r[5]) }))
        .sort((a, b) => a.sort - b.sort)
        .map(({ id, name, short, area, group }) => {
            const all = orders.filter((o) => o.machine === id && o.end > today);
            // giữ đúng cách tính của bản gốc (slice theo số lệnh đã kết thúc)
            const pending = all.slice(all.filter((o) => o.end <= now).length);
            const list = pending.map((o) => ({ id: o.id, code: orderCode(o.seq), start: toVn(o.start), end: toVn(o.end) }));
            const running = pending.length > 0 && pending[0].start <= now;
            const names = (role: WorkerRole) => workers.filter((w) => w.machine === id && w.role === role).map((w) => w.name);
            return {
                id,
                name,
                short,
                area,
                group,
                current: running ? list[0] : null,
                queue: running ? list.slice(1) : list,
                operators: names('operators'),
                counters: names('counters'),
            };
        });
}

// ---- Bullmer: file máy dán vào tab trùng id máy (bullmer-1, bullmer-2); app không đọc tab đó mà đọc TINH TOAN ----
export const BULLMER_IDS = ['bullmer-1', 'bullmer-2'];
// tab TINH TOAN: 2 khối cạnh nhau, khối trái = BULLMER_IDS[0], khối phải = BULLMER_IDS[1]
// mỗi khối: Ngày (01/12/2026) | Làm việc (phút) | Cắt (phút) | % ; dòng 1 là tổng, bỏ qua (không có ngày)
export const BULLMER_DAY_TAB = 'TINH TOAN';
const DAY_BLOCKS = [1, 6]; // cột ngày của từng khối (B, G); làm việc/cắt nằm ngay sau
// ô L2 của TINH TOAN: gõ gì vào (vd x) = đang tính lại số, TV hiện "Đang cập nhật" thay vì số; xoá ô = hiện lại
const UPDATING_COL = 11;
// tab bullmer-thang: tổng các tháng đã qua, mỗi máy mỗi tháng 1 dòng, chép từ tổng tháng ở tab TINH TOAN
// cột: A Máy (bullmer-1) | B Tháng (2026-11, định dạng văn bản thuần) | C Thời gian làm việc | D Thời gian cắt
export const BULLMER_MONTH_TAB = 'bullmer-thang';

export type BullmerDay = { eff: number | null };
export type BullmerMonth = { month: string; eff: number | null };
/** days: ngày "2026-11-30" -> số trong ngày, tăng dần; months: [tháng này từ file máy, tháng trước từ bullmer-thang] */
export type Bullmer = { id: string; months: BullmerMonth[]; days: Map<string, BullmerDay> };

/** "1,234.5" | "53,2" | "53.2" -> số */
const num = (s = '') => Number(s.includes('.') ? s.replace(/,/g, '') : s.replace(',', '.'));
/** ô số của sheet locale VN: "15.226" | "11.477,2" (chấm = phân cách nghìn) -> số; còn lại như num.
 *  shortcut: "1.226" cũng hiểu là 1226, được vì tổng phút cả tháng luôn hàng nghìn và máy chỉ ghi 1 số lẻ */
const vnNum = (s = '') => (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(s.trim()) ? Number(s.trim().replace(/\./g, '').replace(',', '.')) : num(s.trim()));

/** dòng đã chuẩn hoá từ TINH TOAN -> { day, work, cut }; dòng tiêu đề/trống/rác trả null */
export function parseDayRow(r: string[]) {
    const day = /^(\d{4}-\d{2}-\d{2})$/.exec(r[1]?.trim() ?? '')?.[1];
    const [work, cut] = [vnNum(r[2]), vnNum(r[3])];
    return day && r[2]?.trim() && r[3]?.trim() && Number.isFinite(work) && Number.isFinite(cut) ? { day, work, cut } : null;
}

/** tab theo tên qua gviz (khỏi cần gid). Tab chưa tạo thì gviz trả tab đầu -> không dòng nào hợp lệ -> rỗng */
async function readNamedTab(name: string) {
    const url = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/gviz/tq?tqx=out:csv&headers=0&sheet=${encodeURIComponent(name)}`;
    const res = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`Không đọc được tab "${name}" (${res.status})`);
    return parseCsv(await res.text());
}

/** rows: [id, ngày yyyy-mm-dd, làm việc, cắt] của máy id */
export function bullmerStat(id: string, rows: string[][], history: string[][]): Bullmer | null {
    const files = rows.map(parseDayRow).filter((r) => r !== null);
    if (!files.length) return null;
    const days = new Map<string, { work: number; cut: number }>();
    for (const f of files) {
        const d = days.get(f.day) ?? { work: 0, cut: 0 };
        days.set(f.day, { work: d.work + f.work, cut: d.cut + f.cut });
    }
    const keys = [...days.keys()].sort();
    const eff = (cut: number, work: number) => (work > 0 && cut >= 0 ? cut / work : null);
    // tháng này: file máy xuất từ ngày 1 tới nay, lọc theo tháng của ngày mới nhất cho chắc
    const [y, m] = keys[keys.length - 1].split('-').map(Number);
    const cur = `${y}-${String(m).padStart(2, '0')}`;
    const fs = files.filter((f) => f.day.startsWith(cur));
    const sum = (k: 'work' | 'cut') => fs.reduce((n, f) => n + f[k], 0);
    // tháng trước: dòng bullmer-thang, trùng tháng thì lấy dòng dưới cùng (nhập lại = thêm dòng mới);
    // chưa nhập, thiếu ô làm việc/cắt hoặc gõ sai định dạng tháng thì eff null -> hiện "–"
    const prev = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`;
    const h = [...history].reverse().find((r) => r[0]?.trim() === id && r[1]?.trim() === prev && r[2]?.trim() && r[3]?.trim());
    const months = [
        { month: cur, eff: eff(sum('cut'), sum('work')) },
        { month: prev, eff: h ? eff(vnNum(h[3]), vnNum(h[2])) : null },
    ];
    return {
        id,
        months,
        days: new Map(
            keys.map((k) => {
                const d = days.get(k)!;
                return [k, { eff: eff(d.cut, d.work) }];
            }),
        ),
    };
}

/** Lỗi đọc tab Bullmer không được làm sập bảng TV: App bắt lỗi và để null */
export async function getBullmer(): Promise<Bullmer[] | 'updating'> {
    const [history, rows] = await Promise.all([
        // tab tháng cũ chỉ là phụ: đọc lỗi thì tháng trước hiện "–", không kéo sập số tháng này
        readNamedTab(BULLMER_MONTH_TAB).catch(() => []),
        readNamedTab(BULLMER_DAY_TAB),
    ]);
    if (rows[1]?.[UPDATING_COL]?.trim()) return 'updating';
    return BULLMER_IDS.map((id, i) => {
        const c = DAY_BLOCKS[i];
        const mine = rows.map((r) => {
            const d = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(r[c]?.trim() ?? '');
            return [id, d ? `${d[3]}-${d[2]}-${d[1]}` : '', r[c + 1] ?? '', r[c + 2] ?? ''];
        });
        return bullmerStat(id, mine, history);
    }).filter(
        (b) => b !== null,
    );
}
